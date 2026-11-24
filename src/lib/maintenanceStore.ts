import type { Task, Vendor, Waiting } from '../data/types'
import { isISODate } from './dates'
import { bookingPatch, isBooked, NO_BOOKING, UNBOOKED, type BookingChange } from './booking'
import { checkWaiting, NOT_WAITING } from './waiting'
import { checkServiceDetails, defaultServiceWho, NO_SERVICE_DETAILS, type ServiceDetails } from './serviceDetails'
import {
  maintenanceGroups, maintenanceHistoryOnly, maintenanceRecordId, maintenanceSchedule, maintenanceSeed, maintenanceSuccessor, maintenanceWhoChoice, needsDefaultAnchor,
  postponedDue, VENDOR_LINKS, type MaintenancePatch, type PostponeBy,
} from './maintenance'

/** All writes must throw on provider errors. The app adapter adds optimistic state and error feedback. */
export type MaintenanceStore = {
  get: (id: string) => Promise<Task | null>
  list: () => Promise<Task[]>
  create: (task: Task) => Promise<Task>
  update: (id: string, patch: Partial<Task>, expected?: TaskExpectation) => Promise<Task>
  remove: (id: string, expected?: TaskExpectation) => Promise<void>
}
export type TaskExpectation = { done?: boolean; updatedAt?: string }
const version = (task: Task): TaskExpectation => ({ done: task.done, ...(task.updatedAt ? { updatedAt: task.updatedAt } : {}) })

async function required(store: MaintenanceStore, id: string) {
  const task = await store.get(id)
  if (!task?.maintenanceId) throw new Error('This maintenance item is no longer available.')
  return task
}

/** A conditional create conflict is success only when it is the same maintenance family. Never overwrite it. */
async function createOnce(store: MaintenanceStore, task: Task) {
  const existing = await store.get(task.id)
  if (existing) {
    if (existing.maintenanceId !== task.maintenanceId) throw new Error('Maintenance record identity conflict.')
    return existing
  }
  try { return await store.create(task) } catch (error) {
    const winner = await store.get(task.id)
    if (winner && winner.maintenanceId === task.maintenanceId) return winner
    throw error
  }
}

export async function importMaintenance(store: MaintenanceStore, today: string) {
  for (const task of maintenanceSeed(today)) await createOnce(store, task)
  // Rows imported before default Anchors existed are adopted as they were; give them theirs now.
  await fillDefaultAnchors(store, today)
}

/**
 * Gives seasonal Jobs that were never scheduled their default Anchor and first due date. Idempotent and safe to run from
 * the app and the nightly cleanup at once: each write is version-checked, so an edit made since the read wins, and one
 * failed row doesn't stop the rest.
 */
export async function fillDefaultAnchors(store: MaintenanceStore, today: string) {
  const result = { scheduled: 0, failed: 0 }
  for (const task of (await store.list()).filter(needsDefaultAnchor)) {
    try {
      const { due, repeat, repeatFrom } = maintenanceSchedule(task, { due: null }, today)
      await store.update(task.id, { due, repeat, repeatFrom }, version(task))
      result.scheduled++
    } catch {
      const latest = await store.get(task.id).catch(() => task)
      if (latest && needsDefaultAnchor(latest)) result.failed++
    }
  }
  return result
}

const untouched = (task: Task) => !task.done && task.createdAt === task.updatedAt

export async function syncMaintenanceArchive(store: MaintenanceStore, rootId: string) {
  const family = (await store.list()).filter(t => t.maintenanceId === rootId && !t.done)
  for (const task of family) {
    for (let attempt = 0; ; attempt++) {
      if (attempt === 5) throw new Error('Archive state changed repeatedly. Retry this action.')
      const current = await store.get(task.id)
      if (!current || current.done) break
      const root = await required(store, rootId)
      if (!!current.maintenanceArchived === !!root.maintenanceArchived) break
      try {
        await store.update(current.id, { maintenanceArchived: !!root.maintenanceArchived }, version(current))
      } catch (error) {
        const latest = await store.get(current.id)
        if (latest?.updatedAt === current.updatedAt) throw error
      }
      // A newer root write may have landed while this projection was in flight.
      // Re-read both records, including after a successful conditional write.
    }
  }
}

export async function archiveMaintenance(store: MaintenanceStore, id: string, archived: boolean) {
  const task = await required(store, id)
  await store.update(task.maintenanceId!, { maintenanceArchived: archived })
  await syncMaintenanceArchive(store, task.maintenanceId!)
}

/** Safe to run concurrently from the app, the stream, or a user retry. */
export async function ensureMaintenanceNext(store: MaintenanceStore, id: string) {
  let task = await required(store, id)
  if (!task.done || maintenanceHistoryOnly(task)) return
  const completedOn = task.doneAt ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  try {
    const root = await required(store, task.maintenanceId!)
    const next = await createOnce(store, { ...maintenanceSuccessor(task, completedOn), maintenanceArchived: !!root.maintenanceArchived })
    task = await required(store, id)
    if (!task.done) {
      await settleMaintenanceUndo(store, id, completedOn)
      return
    }
    if (task.nextId !== next.id || task.maintenanceError)
      await store.update(id, { nextId: next.id, maintenanceError: undefined })
    if (!(await required(store, id)).done) await settleMaintenanceUndo(store, id, completedOn)
    await syncMaintenanceArchive(store, task.maintenanceId!)
  } catch (error) {
    try { await store.update(id, { maintenanceError: 'Completion recorded. Next occurrence needs a retry.' }) } catch { /* A failed write is still surfaced by the caller. */ }
    throw error
  }
}

function validateCompletion(date: string, today: string) {
  if (!isISODate(date))
    throw new Error('Enter a valid completion date.')
  if (date > today) throw new Error('Completion cannot be in the future.')
}

/**
 * What a completion can carry: Service details (a field left out stays as it is; who did it left out takes the default,
 * `defaultServiceWho`) and the Vendor list, for Vendor names and that default.
 */
export type CompletionOptions = { details?: ServiceDetails; vendors?: Vendor[] }

export async function completeMaintenance(store: MaintenanceStore, id: string, date: string, today: string, { details = {}, vendors = [] }: CompletionOptions = {}) {
  validateCompletion(date, today)
  const task = await required(store, id)
  const root = await required(store, task.maintenanceId!)
  if (root.maintenanceArchived) throw new Error('Restore this item before recording work.')
  if (!task.done) {
    // Checked before anything is written, so a bad cost refuses the completion rather than half-saving it.
    const service = checkServiceDetails({ ...details, who: details.who === undefined ? defaultServiceWho(task, vendors) : details.who }, vendors)
    try { await store.update(id, { done: true, doneAt: date, maintenanceError: undefined, ...service }, version(task)) }
    catch (error) { if (!(await required(store, id)).done) throw error }
  }
  await ensureMaintenanceNext(store, id)
}

/** Rechecks after the reopen write to reconcile a successor edited concurrently with Undo. */
export async function settleMaintenanceUndo(store: MaintenanceStore, id: string, previousDoneAt?: string) {
  const parent = await required(store, id)
  if (maintenanceHistoryOnly(parent)) return
  if (parent.done) { await ensureMaintenanceNext(store, id); return }
  const next = await store.get(maintenanceSuccessor(parent, previousDoneAt ?? '').id)
  if (next && !untouched(next)) {
    await store.update(id, { done: true, doneAt: previousDoneAt, maintenanceError: 'Undo was not applied: the next occurrence has changed.' }, version(parent))
    throw new Error('The next occurrence has changed. Its earlier completion was kept.')
  }
  if (next) {
    try { await store.remove(next.id, version(next)) } catch (error) {
      const latest = await required(store, id)
      if (latest.done) await ensureMaintenanceNext(store, id)
      else await store.update(id, { done: true, doneAt: previousDoneAt, maintenanceError: 'Undo was not applied: the next occurrence has changed.' }, version(parent))
      throw error
    }
  }
  try {
    await store.update(id, { nextId: undefined, maintenanceError: undefined }, version(parent))
  } catch (error) {
    // A new completion can adopt the successor just before our conditional delete.
    // Repair it after deletion instead of clearing its bookkeeping or completion.
    if ((await required(store, id)).done) { await ensureMaintenanceNext(store, id); return }
    throw error
  }
  if ((await required(store, id)).done) await ensureMaintenanceNext(store, id)
}

export async function undoMaintenance(store: MaintenanceStore, id: string) {
  const task = await required(store, id)
  if (maintenanceHistoryOnly(task)) throw new Error('Historical last-done entries cannot be undone. Edit the current item instead.')
  if (!task.done) return
  const next = await store.get(maintenanceSuccessor(task, task.doneAt ?? '').id)
  if (next && !untouched(next)) throw new Error('The next occurrence has changed. Its earlier completion was kept.')
  // Remove only the version actually inspected. The server condition protects another device's intervening edit.
  try {
    if (next) await store.remove(next.id, version(next))
    await store.update(id, { done: false, doneAt: undefined }, version(task))
  } catch (error) {
    await ensureMaintenanceNext(store, id)
    throw new Error('The maintenance item changed. Its earlier completion was kept.', { cause: error })
  }
  await settleMaintenanceUndo(store, id, task.doneAt)
}

export async function saveMaintenance(store: MaintenanceStore, id: string, patch: MaintenancePatch, today: string) {
  const task = await required(store, id)
  if (task.done) throw new Error('Completed entries are retained history. Edit the current occurrence instead.')
  if (!(patch.title.trim())) throw new Error('Enter a title.')
  if (patch.who !== undefined && !maintenanceWhoChoice(patch.who)) throw new Error('Choose DIY or Pro.')
  const root = task.id === task.maintenanceId ? task : await required(store, task.maintenanceId!)
  if (root.maintenanceArchived) throw new Error('Restore this item before editing.')
  const schedule = maintenanceSchedule(task, patch, today)
  const who = patch.who ?? task.maintenanceWho
  // A Booked occurrence's date is the appointment: moving it here clears the booking and its time.
  const unbooked = isBooked(task) && schedule.due !== task.due ? UNBOOKED : {}
  // Never overwrite a completion or an edit saved since this form's read.
  await store.update(id, {
    title: patch.title.trim(), description: patch.description.trim(), notes: patch.notes.trim(),
    ...schedule, ...unbooked, maintenanceWho: who, maintenanceError: undefined,
    ...(patch.usualVendorId === undefined ? {} : { usualVendorId: patch.usualVendorId ?? undefined }),
  }, version(task))
  if (patch.lastDone) {
    await createOnce(store, {
      ...task, maintenanceWho: who, id: maintenanceRecordId('history', task.maintenanceId!, patch.lastDone),
      done: true, doneAt: patch.lastDone, nextId: undefined, repeatOf: undefined,
      createdAt: undefined, updatedAt: undefined, maintenanceError: undefined,
      // A record of that past visit only: the open occurrence's booking, waiting and Service details aren't its.
      ...NO_SERVICE_DETAILS, ...NO_BOOKING, ...NOT_WAITING,
    })
  }
}

/**
 * Adds or changes Service details on a completed Occurrence (any, including an initial last-done entry or one on an
 * archived Job), at any time. Only those fields change, only the ones given; the entry's date, title and instructions
 * stay fixed and the open Occurrence is never touched. Version-checked, so a change saved since the read wins.
 */
export async function recordMaintenanceService(store: MaintenanceStore, id: string, details: ServiceDetails, vendors: Vendor[]) {
  const task = await required(store, id)
  if (!task.done) throw new Error('Only completed entries have service details. Mark the job done first.')
  const fields = checkServiceDetails(details, vendors)
  if (!Object.keys(fields).length) return task
  return store.update(id, fields, version(task))
}

/**
 * Sets (or with null clears) a Job's usual Vendor on its open Occurrence; `id` is the Job's or any of its Occurrences'.
 * Version-checked, and refused on an archived Job. Returns the open Occurrence's id. The caller checks the Vendor exists.
 */
export async function setUsualVendor(store: MaintenanceStore, id: string, vendorId: string | null) {
  const task = await required(store, id)
  const [group] = maintenanceGroups((await store.list()).filter(t => t.maintenanceId === task.maintenanceId))
  if (group.archived) throw new Error('Restore this item before editing.')
  if (!group.current) throw new Error('This job is waiting for its next occurrence. Retry it first.')
  await store.update(group.current.id, { usualVendorId: vendorId ?? undefined }, version(group.current))
  return group.current.id
}

/**
 * Who is booking: `by` = the agent's name (left out for Brandon in the app); `vendors` to check the Vendor; `now` for when.
 * `waiting` (To book only): also put the Job in Waiting on (`checkWaiting`), or back to open with null, in the same write.
 */
export type BookingOptions = { by?: string; vendors?: Vendor[]; now?: Date; waiting?: Waiting | null }

/**
 * Marks a Job's open Occurrence To book or Booked, or clears its booking (`bookingPatch` in booking.ts); `id` is the Job's
 * or any of its Occurrences'. Booked sets the due date and time to the appointment. Refused on an archived Job.
 * Version-checked, so an edit or completion saved since the read wins. Returns the updated open Occurrence.
 */
export async function bookMaintenance(store: MaintenanceStore, id: string, change: BookingChange, today: string, { by, vendors = [], now = new Date(), waiting }: BookingOptions = {}) {
  if (waiting !== undefined && change.state !== 'to_book') throw new Error('Waiting on someone goes with To book only.')
  const task = await required(store, id)
  const [group] = maintenanceGroups((await store.list()).filter(t => t.maintenanceId === task.maintenanceId))
  if (group.archived) throw new Error('Restore this item before booking it.')
  if (!group.current) throw new Error('This job is waiting for its next occurrence. Retry it first.')
  const patch = bookingPatch(group.current, change, { today, now, by, vendors })
  return store.update(group.current.id, waiting === undefined ? patch : { ...patch, ...checkWaiting(waiting, group.current, now) }, version(group.current))
}

/** A booking to apply to a Job (demo mode's sample bookings); `by` the agent making it, left out for Brandon. */
export type JobBooking = { jobId: string; change: BookingChange; by?: string }
/**
 * Books each listed Job whose row is there, not done and not already booked; one that can't be booked (archived, a
 * past date) is skipped without stopping the rest.
 */
export async function applyBookings(store: MaintenanceStore, bookings: JobBooking[], today: string, vendors: Vendor[], now = new Date()) {
  for (const { jobId, change, by } of bookings) {
    const task = await store.get(jobId)
    if (task && !task.done && !task.bookingState) await bookMaintenance(store, jobId, change, today, { by, vendors, now }).catch(() => {})
  }
}

/** When the waiting starts (`now`); for tests and agents. */
export type WaitingOptions = { now?: Date }

/**
 * Puts a Job's open Occurrence in Waiting on (who, optional follow-up day), changes it, or with null puts it back to
 * open; `id` is the Job's or any of its Occurrences'. The same rules as any waiting task (`waitingFields`): staying in
 * waiting keeps its start. Refused on an archived Job, one waiting on a retry, and a Booked one (its appointment is
 * already arranged; Booked ends the waiting). Version-checked. Returns the updated open Occurrence.
 */
export async function setMaintenanceWaiting(store: MaintenanceStore, id: string, waiting: Waiting | null, { now = new Date() }: WaitingOptions = {}) {
  const task = await required(store, id)
  const [group] = maintenanceGroups((await store.list()).filter(t => t.maintenanceId === task.maintenanceId))
  if (group.archived) throw new Error('Restore this item before editing.')
  if (!group.current) throw new Error('This job is waiting for its next occurrence. Retry it first.')
  if (waiting && isBooked(group.current)) throw new Error('This job is booked. Clear the booking before waiting on someone.')
  return store.update(group.current.id, checkWaiting(waiting, group.current, now), version(group.current))
}

/**
 * Clears every open Occurrence's links to a Vendor that is gone (usual Vendor and booking Vendor; a booking keeps its
 * state). Completed Occurrences keep theirs, so history never changes. Each write is version-checked: an edit saved since the
 * read is re-read and the link still cleared. One failed row doesn't stop the rest.
 */
export async function clearVendorLinks(store: MaintenanceStore, vendorId: string) {
  const linked = (task: Task) => VENDOR_LINKS.filter(field => task[field] === vendorId)
  const open = (task: Task | null): task is Task => !!task?.maintenanceId && !task.done && linked(task).length > 0
  const result = { cleared: 0, failed: 0 }
  for (const listed of (await store.list()).filter(open)) {
    let task: Task | null = listed
    try {
      for (let attempt = 0; open(task); attempt++) {
        if (attempt === 5) throw new Error('This job changed repeatedly.')
        try {
          await store.update(task.id, Object.fromEntries(linked(task).map(field => [field, undefined])), version(task))
          result.cleared++
          break
        } catch (error) {
          const latest: Task | null = await store.get(task.id)
          if (latest?.updatedAt === task.updatedAt) throw error
          task = latest
        }
      }
    } catch { result.failed++ }
  }
  return result
}

/**
 * Removes a Vendor, then clears it from its Jobs (`clearVendorLinks`). `deleteVendor` throws on failure, or returns
 * false when it has already reported one (the app's optimistic write): then nothing is cleared and the result is null.
 */
export async function removeVendor(store: MaintenanceStore, vendorId: string, deleteVendor: (id: string) => Promise<boolean | void>) {
  if ((await deleteVendor(vendorId)) === false) return null
  return clearVendorLinks(store, vendorId)
}

export type MaintenanceActions = {
  import: () => Promise<boolean>
  fillAnchors: () => Promise<boolean>
  save: (id: string, patch: MaintenancePatch) => Promise<boolean>
  /** Who did it left out of `details` takes the default (`defaultServiceWho`), so a swipe on Today records it too. */
  complete: (id: string, date?: string, details?: ServiceDetails) => Promise<boolean>
  /** Adds or changes Service details on a completed entry. */
  recordService: (id: string, details: ServiceDetails) => Promise<boolean>
  undo: (id: string) => Promise<boolean>
  archive: (id: string, archived: boolean) => Promise<boolean>
  retry: (id: string) => Promise<boolean>
  postpone: (id: string, by: PostponeBy) => Promise<boolean>
  /** To book, Booked or clear (Brandon's change, so who last changed it is cleared). */
  book: (id: string, change: BookingChange) => Promise<boolean>
  /** Waiting on someone (who, optional follow-up day), or back to open with null. */
  wait: (id: string, waiting: Waiting | null) => Promise<boolean>
  /** Removes the Vendor with `deleteVendor`, then clears it from its Jobs. */
  removeVendor: (vendorId: string, deleteVendor: (id: string) => Promise<boolean>) => Promise<boolean>
}

/**
 * Waiting from a task row (the desktop stopwatch, the Waiting tab's swipe, Today's Later): a Job's row goes through the
 * House waiting action, as completing and deleting do, so it refuses a Booked, archived or retry-pending Job with its
 * red message and is version-checked. True when it did; an ordinary (or missing) task is left to the caller.
 */
export function waitAsJob(task: Task | undefined, waiting: Waiting | null, actions: Pick<MaintenanceActions, 'wait'>): boolean {
  if (!task?.maintenanceId) return false
  void actions.wait(task.id, waiting)
  return true
}

/** `vendors` gives the current Vendor list, for Service details' Vendor names and who-did-it default. */
export function maintenanceActions(store: MaintenanceStore, today: () => string, onError: (what: string, error: unknown) => void, vendors: () => Vendor[] = () => []): MaintenanceActions {
  const run = async (what: string, action: () => Promise<void>) => {
    try { await action(); return true } catch (error) { onError(what, error); return false }
  }
  return {
    import: () => run('import the maintenance checklist', () => importMaintenance(store, today())),
    fillAnchors: () => run('schedule seasonal jobs', async () => {
      const { failed } = await fillDefaultAnchors(store, today())
      if (failed) throw new Error(`${failed} seasonal ${failed === 1 ? 'job' : 'jobs'} could not be scheduled.`)
    }),
    save: (id, patch) => run('save maintenance', () => saveMaintenance(store, id, patch, today())),
    complete: (id, date, details) => run('record maintenance', () => completeMaintenance(store, id, date ?? today(), today(), { details, vendors: vendors() })),
    recordService: (id, details) => run('save the service details', async () => { await recordMaintenanceService(store, id, details, vendors()) }),
    undo: id => run('undo maintenance', () => undoMaintenance(store, id)),
    archive: (id, archived) => run(archived ? 'archive maintenance' : 'restore maintenance', () => archiveMaintenance(store, id, archived)),
    retry: id => run('schedule the next occurrence', () => ensureMaintenanceNext(store, id)),
    postpone: (id, by) => run('postpone maintenance', async () => { await postponeMaintenance(store, id, by) }),
    book: (id, change) => run(change.state === 'clear' ? 'clear the booking' : 'save the booking', async () => { await bookMaintenance(store, id, change, today(), { vendors: vendors() }) }),
    wait: (id, waiting) => run(waiting ? 'save the waiting' : 'move it back to open', async () => { await setMaintenanceWaiting(store, id, waiting) }),
    removeVendor: (vendorId, deleteVendor) => run('clear the vendor from its jobs', async () => {
      const result = await removeVendor(store, vendorId, deleteVendor)
      // The Vendor is gone either way; a job still holding its id shows no usual vendor.
      if (result?.failed) throw new Error(`${result.failed} ${result.failed === 1 ? 'job still names' : 'jobs still name'} it`)
    }),
  }
}

export type PostponeResult = { due: string; bookingCleared: boolean }

/**
 * Moves the open occurrence's due date later. The Anchor and repeat rule are untouched, so the next occurrence is worked out as before.
 * A Booked occurrence's booking and due time are cleared in the same write, and reported in `bookingCleared`, so the app and agents get the same rule.
 */
export async function postponeMaintenance(store: MaintenanceStore, id: string, by: PostponeBy): Promise<PostponeResult> {
  const task = await required(store, id)
  const root = await required(store, task.maintenanceId!)
  if (root.maintenanceArchived) throw new Error('Restore this item before postponing it.')
  const due = postponedDue(task, by)
  // Version-checked: a completion or edit saved since this read is never overwritten. Moving to another day clears its place in the list.
  // On a Booked occurrence the date was the appointment, so the booking and its time go with it.
  const bookingCleared = isBooked(task)
  await store.update(id, { due, sortOrder: undefined, ...(bookingCleared ? UNBOOKED : {}) }, version(task))
  return { due, bookingCleared }
}
