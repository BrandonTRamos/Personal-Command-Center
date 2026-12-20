import type { Task, Vendor, Waiting } from '../../../src/data/types'
import {
  MAINTENANCE_WHO,
  maintenanceDueWithin,
  maintenanceGroups,
  maintenanceInterval,
  maintenanceSchedule,
  maintenanceStatus,
  maintenanceTags,
  maintenanceWhoChoice,
  postponedDue,
  usualVendorOf,
  POSTPONE_MAX_DAYS,
  type MaintenanceGroup,
  type PostponeBy,
} from '../../../src/lib/maintenance'
import { firstOnOrAfter } from '../../../src/lib/repeat'
import {
  archiveMaintenance,
  bookMaintenance,
  completeMaintenance,
  ensureMaintenanceNext,
  postponeMaintenance,
  recordMaintenanceService,
  saveMaintenance,
  undoMaintenance,
  type MaintenanceStore,
} from '../../../src/lib/maintenanceStore'
import { checkServiceDetails, type ServiceDetails } from '../../../src/lib/serviceDetails'
import { bookingVendorOf, isBooked, isToBook, type BookingChange } from '../../../src/lib/booking'
import { cleanWaitingOn, isWaiting, WAITING_ON_MAX } from '../../../src/lib/waiting'
import { cleanTime } from '../../../src/lib/taskTime'

export class HouseError extends Error {}
type Input = Record<string, unknown>
const frequencies = ['Monthly', 'Every 3 months', 'Yearly', 'Every few years', 'Spring', 'Fall']
const string = (value: unknown, name: string, required = false, max = 5000) => {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || (required && !value.trim()) || value.length > max)
    throw new HouseError(`${name} must be ${required ? 'a nonempty string' : 'a string'} of at most ${max} characters`)
  return value.trim()
}
const date = (value: unknown, name: string): string | null => {
  if (value == null || value === '') return null
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) !== value
  )
    throw new HouseError(`${name} must be a valid YYYY-MM-DD date`)
  return value
}
const interval = (value: unknown) => {
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 999)
    throw new HouseError('interval must be a whole number from 1 to 999')
  return value
}
const checkedTags = (value: unknown): string[] => {
  if (!Array.isArray(value) || !value.every((tag) => typeof tag === 'string'))
    throw new HouseError('tags must be an array of strings')
  return value
}
const who = (value: unknown) => {
  const choice = typeof value === 'string' ? maintenanceWhoChoice(value) : null
  if (!choice) throw new HouseError(`who must be ${MAINTENANCE_WHO.join(' or ')}`)
  return choice
}
/** Refuses any argument not in `keys` (shared by the House and Home profile tools). */
export const validateKeys = (args: Input, keys: string[]) => {
  for (const key of Object.keys(args)) if (!keys.includes(key)) throw new HouseError(`Unknown field: ${key}`)
}
const checkedSchedule = (task: Task, patch: Parameters<typeof maintenanceSchedule>[1], today: string) => {
  try {
    return maintenanceSchedule(task, patch, today)
  } catch (error) {
    throw new HouseError((error as Error).message)
  }
}
export async function listHouse(store: MaintenanceStore) {
  return maintenanceGroups(await store.list())
}
const vendorView = (vendor: Vendor | undefined) =>
  vendor ? { id: vendor.id, name: vendor.name, phone: vendor.phone ?? null } : null
/** The Job's usual Vendor as agents see it (null when none, or when that Vendor was removed). */
const usualVendor = (group: MaintenanceGroup, vendors: Vendor[]) => vendorView(usualVendorOf(group, vendors))
/**
 * The open Occurrence's booking as agents see it, null with none (completed entries never count). `booker` "user" or
 * "agent"; `vendor` the booked Vendor (null when none or removed); `appointment` `{ date, time }` once Booked;
 * `changedBy` the agent that last changed it, or "user" when the user did in the app.
 */
function bookingView(task: Task | undefined, vendors: Vendor[]) {
  if (!task || !(isBooked(task) || isToBook(task))) return null
  return {
    state: task.bookingState!,
    booker: task.booker === 'agent' ? 'agent' : 'user',
    vendor: vendorView(bookingVendorOf(task, vendors)),
    appointment: isBooked(task) ? { date: task.due ?? null, time: task.dueTime ?? null } : null,
    changedBy: task.bookingBy || 'user',
    changedAt: task.bookingAt ?? null,
  }
}
/** The open Occurrence's Waiting on details (`on` who, `since` when it started, `followUp` the day to chase), null when not waiting. */
const waitingView = (task: Task | undefined) =>
  task && isWaiting(task)
    ? { on: task.waitingOn ?? null, since: task.waitingSince!, followUp: task.followUp ?? null }
    : null
/**
 * A Service history entry as agents see it: the completed row plus `service`, its Service details. `doneBy` is the name
 * stored at the time ("user" = Brandon did it, the default), `vendorId` the Vendor picked then (it may since be removed).
 * The row's booking and waiting fields are left out: they were the open Occurrence's (kept for Undo), not live.
 */
const historyEntry = ({
  bookingState: _state,
  booker: _booker,
  bookingVendorId: _vendor,
  bookingBy: _by,
  bookingAt: _at,
  waitingSince: _since,
  waitingOn: _on,
  followUp: _followUp,
  ...task
}: Task) => ({
  ...task,
  service: {
    doneBy: task.serviceBy || 'user',
    vendorId: task.serviceVendorId ?? null,
    cost: task.serviceCost ?? null,
    visitNotes: task.serviceNotes ?? null,
  },
})
/** A job as agents see it: the family plus its status, days until due or overdue, its usual Vendor, booking, Waiting on details and each history entry's Service details. */
const houseJob = (group: MaintenanceGroup, today: string, vendors: Vendor[]) => ({
  ...group,
  history: group.history.map(historyEntry),
  ...maintenanceStatus(group, today),
  usualVendor: usualVendor(group, vendors),
  booking: bookingView(group.current, vendors),
  waiting: waitingView(group.current),
})

/** The Service details arguments `house_action` complete and `record_house_service` take. */
export const SERVICE_FIELDS = ['done_by', 'vendor_id', 'cost', 'visit_notes']
/**
 * Agent arguments as a Service details change, checked with the app's rules: `vendor_id` (a Vendor from get_home_profile;
 * its name is stored) or `done_by` (a name; null = Brandon did it), `cost` (dollars; null clears) and `visit_notes`
 * (null or "" clears). A field left out stays as it is (on completion: who did it takes the app's default).
 */
function serviceDetails(input: Input, vendors: Vendor[]): ServiceDetails {
  const details: ServiceDetails = {}
  if (input.vendor_id !== undefined && input.done_by !== undefined)
    throw new HouseError('Give either vendor_id or done_by, not both.')
  if (input.vendor_id !== undefined) {
    if (typeof input.vendor_id !== 'string' || !input.vendor_id)
      throw new HouseError('vendor_id must be a Vendor id from get_home_profile')
    if (!vendors.some((v) => v.id === input.vendor_id))
      throw new HouseError(
        `No Vendor with id ${input.vendor_id}. Read get_home_profile for the ids, or pass done_by with a name.`,
      )
    details.who = { vendorId: input.vendor_id }
  }
  if (input.done_by !== undefined) {
    if (input.done_by !== null && (typeof input.done_by !== 'string' || !input.done_by.trim()))
      throw new HouseError('done_by must be the name of who did it, or null if the user did it themselves')
    details.who = input.done_by === null ? null : { name: input.done_by }
  }
  if (input.cost !== undefined) {
    if (input.cost !== null && typeof input.cost !== 'number')
      throw new HouseError('cost must be a number of dollars (like 85.5), or null to clear it')
    details.cost = input.cost
  }
  if (input.visit_notes !== undefined) {
    if (input.visit_notes !== null && typeof input.visit_notes !== 'string')
      throw new HouseError('visit_notes must be a string, or null to clear them')
    details.notes = input.visit_notes
  }
  try {
    checkServiceDetails(details, vendors)
  } catch (error) {
    throw new HouseError((error as Error).message)
  }
  return details
}
const withinDays = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 365)
    throw new HouseError('within_days must be a whole number from 0 to 365')
  return value
}
export async function readHouse(store: MaintenanceStore, input: Input, today: string, vendors: Vendor[]) {
  validateKeys(input, ['within_days'])
  const groups = await listHouse(store)
  const shown =
    input.within_days === undefined ? groups : maintenanceDueWithin(groups, today, withinDays(input.within_days))
  return { jobs: shown.map((group) => houseJob(group, today, vendors)) }
}
export async function createHouse(store: MaintenanceStore, input: Input, today: string, source: string) {
  validateKeys(input, [
    'title',
    'area',
    'who',
    'frequency',
    'description',
    'notes',
    'due',
    'interval',
    'anchor',
    'last_done',
    'tags',
  ])
  const title = string(input.title, 'title', true, 200)
  const area = string(input.area, 'area', true, 200)
  const maintenanceWho = string(input.who, 'who', true, 200)
  const frequency = string(input.frequency, 'frequency', true, 100)
  if (!frequencies.includes(frequency)) throw new HouseError(`frequency must be one of: ${frequencies.join(', ')}`)
  const id = crypto.randomUUID()
  const base: Task = {
    id,
    maintenanceId: id,
    title,
    maintenanceArea: area,
    maintenanceWho: maintenanceWho,
    maintenanceFrequency: frequency,
    description: string(input.description, 'description'),
    notes: string(input.notes, 'notes'),
    maintenanceArchived: false,
    done: false,
    due: null,
    category: 'Home',
    priority: 'normal',
    source,
  }
  const schedule = checkedSchedule(
    base,
    {
      due: date(input.due, 'due'),
      lastDone: date(input.last_done, 'last_done'),
      ...(input.interval === undefined ? {} : { interval: interval(input.interval) }),
      anchor: date(input.anchor, 'anchor'),
    },
    today,
  )
  const task = await store.create({
    ...base,
    ...schedule,
    ...(input.tags === undefined ? {} : { maintenanceTags: maintenanceTags(checkedTags(input.tags)) }),
  })
  if (input.last_done) {
    try {
      await saveMaintenance(
        store,
        task.id,
        {
          title,
          description: base.description!,
          notes: base.notes!,
          due: schedule.due,
          lastDone: date(input.last_done, 'last_done'),
          ...(input.interval === undefined ? {} : { interval: interval(input.interval) }),
          anchor: date(input.anchor, 'anchor'),
        },
        today,
      )
    } catch {
      throw new HouseError(
        `House job ${task.id} was created, but recording last_done failed. Read get_house before retrying.`,
      )
    }
  }
  return task
}
export async function updateHouse(store: MaintenanceStore, id: string, input: Input, today: string, vendors: Vendor[]) {
  validateKeys(input, ['title', 'description', 'notes', 'due', 'interval', 'anchor', 'last_done', 'who', 'tags'])
  const groups = await listHouse(store)
  const group = groups.find((g) => g.id === id || g.current?.id === id)
  if (!group?.current) throw new HouseError('Current maintenance item not found.')
  if (group.archived) throw new HouseError('Restore this item before editing.')
  const task = group.current
  if (input.last_done && group.history.length)
    throw new HouseError(
      'Last done can only be recorded when there is no service history. Use complete to record work.',
    )
  const seasonal = ['Spring', 'Fall'].includes(task.maintenanceFrequency ?? '')
  const patch = {
    title: input.title === undefined ? task.title : string(input.title, 'title', true, 200),
    description: input.description === undefined ? (task.description ?? '') : string(input.description, 'description'),
    notes: input.notes === undefined ? (task.notes ?? '') : string(input.notes, 'notes'),
    due: input.due === undefined ? task.due : date(input.due, 'due'),
    lastDone: date(input.last_done, 'last_done'),
    interval:
      input.interval === undefined
        ? seasonal
          ? undefined
          : (maintenanceInterval(task) ?? null)
        : interval(input.interval),
    anchor:
      input.anchor === undefined
        ? seasonal && task.repeat
          ? firstOnOrAfter(task.repeat, today)
          : null
        : date(input.anchor, 'anchor'),
    ...(input.who === undefined ? {} : { who: who(input.who) }),
    ...(input.tags === undefined ? {} : { tags: checkedTags(input.tags) }),
  }
  checkedSchedule(task, patch, today)
  await saveMaintenance(store, task.id, patch, today)
  return houseJob(
    (await listHouse(store)).find((g) => g.id === group.id)!,
    today,
    vendors,
  )
}
/** `service`: Service details arguments (`SERVICE_FIELDS`), only for complete. */
export async function houseAction(
  store: MaintenanceStore,
  id: string,
  action: string,
  completedOn: string | undefined,
  today: string,
  vendors: Vendor[],
  service: Input = {},
) {
  validateKeys(service, SERVICE_FIELDS)
  if (action !== 'complete' && Object.keys(service).length)
    throw new HouseError(
      `${Object.keys(service).join(', ')} ${Object.keys(service).length === 1 ? 'is' : 'are'} only valid for complete. Use record_house_service to change a completed entry's Service details.`,
    )
  const group = (await listHouse(store)).find(
    (g) => g.id === id || g.current?.id === id || g.history.some((t) => t.id === id),
  )
  if (!group) throw new HouseError('Maintenance item not found.')
  if (action === 'archive' || action === 'restore') await archiveMaintenance(store, group.id, action === 'archive')
  else if (action === 'complete') {
    if (!group.current || group.current.id !== id)
      throw new HouseError(
        'Provide the current occurrence ID from get_house. If scheduling is pending, retry it first.',
      )
    if (group.archived) throw new HouseError('Restore this item before recording work.')
    const completed = date(completedOn ?? today, 'completed_on')!
    if (completed > today) throw new HouseError('Completion cannot be in the future.')
    await completeMaintenance(store, group.current.id, completed, today, {
      details: serviceDetails(service, vendors),
      vendors,
    })
  } else if (action === 'undo') {
    const history = group.history.find((t) => t.id === id)
    if (!history) throw new HouseError('Provide the completed occurrence ID to undo.')
    try {
      await undoMaintenance(store, id)
    } catch (error) {
      throw new HouseError((error as Error).message)
    }
  } else if (action === 'retry') {
    const history = group.history.find((t) => t.id === id) ?? (group.pending ? group.history[0] : undefined)
    if (!history) throw new HouseError('Provide the completed occurrence ID to retry.')
    await ensureMaintenanceNext(store, history.id)
  } else throw new HouseError('action must be complete, undo, archive, restore, or retry')
  return houseJob(
    (await listHouse(store)).find((g) => g.id === group.id)!,
    today,
    vendors,
  )
}
/** `record_house_service`: sets any of the Service details on a completed entry (any, archived Jobs and last-done entries included). */
export async function recordHouseService(
  store: MaintenanceStore,
  id: string,
  input: Input,
  today: string,
  vendors: Vendor[],
) {
  validateKeys(input, SERVICE_FIELDS)
  const group = (await listHouse(store)).find((g) => g.current?.id === id || g.history.some((t) => t.id === id))
  if (!group)
    throw new HouseError(`No completed House entry with id ${id}. Use an id from a job's history in get_house.`)
  if (group.current?.id === id)
    throw new HouseError(
      `${id} is the job's open occurrence. Service details go on completed entries: complete it with house_action, passing them there.`,
    )
  if (!Object.keys(input).length) throw new HouseError(`Give at least one of ${SERVICE_FIELDS.join(', ')}.`)
  const details = serviceDetails(input, vendors)
  try {
    await recordMaintenanceService(store, id, details, vendors)
  } catch {
    throw new HouseError(
      'Saving the Service details failed: the entry may have changed. Read get_house before retrying.',
    )
  }
  const job = houseJob(
    (await listHouse(store)).find((g) => g.id === group.id)!,
    today,
    vendors,
  )
  return { job, entry: job.history.find((t) => t.id === id)! }
}
export async function postponeHouse(
  store: MaintenanceStore,
  id: string,
  input: Input,
  today: string,
  vendors: Vendor[],
) {
  validateKeys(input, ['days', 'date'])
  if ((input.days == null) === (input.date == null)) throw new HouseError('Provide either days or date, not both.')
  if (
    input.days != null &&
    (typeof input.days !== 'number' ||
      !Number.isInteger(input.days) ||
      input.days < 1 ||
      input.days > POSTPONE_MAX_DAYS)
  )
    throw new HouseError(`days must be a whole number from 1 to ${POSTPONE_MAX_DAYS}`)
  const by: PostponeBy = input.date == null ? { days: input.days as number } : { date: date(input.date, 'date')! }
  const group = (await listHouse(store)).find((g) => g.id === id || g.current?.id === id)
  if (!group?.current)
    throw new HouseError('Current maintenance item not found. If scheduling is pending, retry it first.')
  if (group.archived) throw new HouseError('This job is archived. Use house_action restore before postponing it.')
  if (!group.current.due)
    throw new HouseError('This job has no due date to postpone. Set one with update_house (due) instead.')
  try {
    postponedDue(group.current, by)
  } catch (error) {
    throw new HouseError((error as Error).message)
  }
  let result
  try {
    result = await postponeMaintenance(store, group.current.id, by)
  } catch {
    throw new HouseError('Postponing failed: the job may have changed. Read get_house before retrying.')
  }
  return {
    job: houseJob(
      (await listHouse(store)).find((g) => g.id === group.id)!,
      today,
      vendors,
    ),
    bookingCleared: result.bookingCleared,
  }
}

/** `book_house` arguments per state. */
const BOOKING_FIELDS: Record<BookingChange['state'], string[]> = {
  to_book: ['state', 'booker', 'vendor_id', 'waiting_on', 'follow_up'],
  booked: ['state', 'date', 'time', 'booker', 'vendor_id'],
  clear: ['state'],
}
/** Agent arguments as a booking change; `booker` "user" or "agent", `vendor_id` null = no Vendor. */
function bookingChange(input: Input): BookingChange {
  const state = input.state as BookingChange['state']
  if (!Object.hasOwn(BOOKING_FIELDS, state as string)) throw new HouseError('state must be to_book, booked or clear')
  for (const key of Object.keys(input))
    if (!BOOKING_FIELDS[state].includes(key))
      throw new HouseError(
        BOOKING_FIELDS.to_book.includes(key) || BOOKING_FIELDS.booked.includes(key)
          ? `${key} is not valid with state ${state}`
          : `Unknown field: ${key}`,
      )
  if (state === 'clear') return { state }
  if (input.booker !== undefined && input.booker !== 'user' && input.booker !== 'agent')
    throw new HouseError('booker must be "user" or "agent"')
  if (
    input.vendor_id !== undefined &&
    input.vendor_id !== null &&
    (typeof input.vendor_id !== 'string' || !input.vendor_id)
  )
    throw new HouseError('vendor_id must be a Vendor id from get_home_profile, or null for none')
  const common = {
    ...(input.booker === undefined
      ? {}
      : { booker: input.booker === 'agent' ? ('agent' as const) : ('brandon' as const) }),
    ...(input.vendor_id === undefined ? {} : { vendorId: input.vendor_id as string | null }),
  }
  if (state === 'to_book') return { state, ...common }
  if (input.date == null) throw new HouseError('booked needs date: the appointment day, YYYY-MM-DD')
  if (input.time == null)
    throw new HouseError("booked needs time: the appointment time, HH:MM (24-hour, the user's timezone)")
  const day = date(input.date, 'date')!
  if (typeof input.time !== 'string' || !cleanTime(input.time))
    throw new HouseError('time must be HH:MM (24-hour), e.g. 09:00')
  return { state, date: day, time: input.time, ...common }
}
/**
 * `book_house` To book's Waiting on: `waiting_on` a name (with an optional `follow_up` day), null = back to open, left
 * out = unchanged. A follow-up day needs someone to wait on.
 */
function bookingWaiting(input: Input): Waiting | null | undefined {
  if (input.follow_up != null && typeof input.waiting_on !== 'string')
    throw new HouseError('follow_up needs waiting_on: who the job is waiting on')
  if (input.waiting_on === undefined) return undefined
  if (input.waiting_on === null) return null
  if (
    typeof input.waiting_on !== 'string' ||
    !cleanWaitingOn(input.waiting_on) ||
    input.waiting_on.trim().length > WAITING_ON_MAX
  )
    throw new HouseError(`waiting_on must be a name of at most ${WAITING_ON_MAX} characters, or null to stop waiting`)
  return { on: input.waiting_on, followUp: date(input.follow_up, 'follow_up') }
}
/**
 * `book_house`: To book (Booker, Vendor, optional waiting on someone with a follow-up day, all in one write), Booked
 * (appointment date and time, optional Vendor and Booker) or clear, on the Job's open Occurrence, with the app's rules
 * (`bookingPatch`). A Booker left out keeps the current one, else the agent; `agent` is recorded as who last changed it.
 */
export async function bookHouse(
  store: MaintenanceStore,
  id: string,
  input: Input,
  today: string,
  vendors: Vendor[],
  agent: string,
  now = new Date(),
) {
  const change = bookingChange(input)
  const waiting = bookingWaiting(input)
  const group = (await listHouse(store)).find((g) => g.id === id || g.current?.id === id)
  if (!group?.current)
    throw new HouseError(
      'Current maintenance item not found. If scheduling is pending, retry it first with house_action.',
    )
  if (group.archived) throw new HouseError('This job is archived. Use house_action restore before booking it.')
  if (change.state !== 'clear' && change.vendorId && !vendors.some((v) => v.id === change.vendorId))
    throw new HouseError(
      `No Vendor with id ${change.vendorId}. Read get_home_profile for the ids, or add them with save_vendor.`,
    )
  try {
    await bookMaintenance(store, group.current.id, change, today, {
      by: agent,
      vendors,
      now,
      ...(waiting === undefined ? {} : { waiting }),
    })
  } catch (error) {
    throw new HouseError((error as Error).message)
  }
  return houseJob(
    (await listHouse(store)).find((g) => g.id === group.id)!,
    today,
    vendors,
  )
}
