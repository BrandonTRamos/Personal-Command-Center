import type { Task, Vendor, Waiting } from '../data/types'
import { isISODate } from './dates'
import { bookingPatch, isBooked, NO_BOOKING, UNBOOKED, type BookingChange } from './booking'
import { checkWaiting, NOT_WAITING } from './waiting'
import { checkServiceDetails, defaultServiceWho, NO_SERVICE_DETAILS, type ServiceDetails } from './serviceDetails'
import {
  maintenanceGroups,
  maintenanceHistoryOnly,
  maintenanceRecordId,
  maintenanceSchedule,
  maintenanceSuccessor,
  maintenanceTags,
  maintenanceWhoChoice,
  postponedDue,
  VENDOR_LINKS,
  type MaintenancePatch,
  type PostponeBy,
} from './maintenance'

export type MaintenanceStore = {
  get: (id: string) => Promise<Task | null>
  list: () => Promise<Task[]>
  create: (task: Task) => Promise<Task>
  update: (id: string, patch: Partial<Task>, expected?: TaskExpectation) => Promise<Task>
  remove: (id: string, expected?: TaskExpectation) => Promise<void>
}
export type TaskExpectation = { done?: boolean; updatedAt?: string }
const version = (task: Task): TaskExpectation => ({
  done: task.done,
  ...(task.updatedAt ? { updatedAt: task.updatedAt } : {}),
})
const untouched = (task: Task) => !task.done && task.createdAt === task.updatedAt

async function required(store: MaintenanceStore, id: string) {
  const task = await store.get(id)
  if (!task?.maintenanceId) throw new Error('This maintenance item is no longer available.')
  return task
}

async function openJob(store: MaintenanceStore, id: string, archivedMessage: string) {
  const task = await required(store, id)
  const [group] = maintenanceGroups((await store.list()).filter((t) => t.maintenanceId === task.maintenanceId))
  if (group.archived) throw new Error(archivedMessage)
  if (!group.current) throw new Error('This job is waiting for its next occurrence. Retry it first.')
  return group.current
}

// Conditional create conflict succeeds only when it belongs to the same maintenance family.
async function createOnce(store: MaintenanceStore, task: Task) {
  const existing = await store.get(task.id)
  if (existing) {
    if (existing.maintenanceId !== task.maintenanceId) throw new Error('Maintenance record identity conflict.')
    return existing
  }
  try {
    return await store.create(task)
  } catch (error) {
    const winner = await store.get(task.id)
    if (winner && winner.maintenanceId === task.maintenanceId) return winner
    throw error
  }
}

export async function importMaintenance(store: MaintenanceStore, today: string) {
  const { maintenanceSeed } = await import('./maintenanceSeed')
  for (const task of maintenanceSeed(today)) await createOnce(store, task)
}

export async function syncMaintenanceArchive(store: MaintenanceStore, rootId: string) {
  const family = (await store.list()).filter((t) => t.maintenanceId === rootId && !t.done)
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
        if ((await store.get(current.id))?.updatedAt === current.updatedAt) throw error
      }
      // Re-read both records even after a successful write in case root changed in flight.
    }
  }
}

export async function archiveMaintenance(store: MaintenanceStore, id: string, archived: boolean) {
  const task = await required(store, id)
  await store.update(task.maintenanceId!, { maintenanceArchived: archived })
  await syncMaintenanceArchive(store, task.maintenanceId!)
}

export async function ensureMaintenanceNext(store: MaintenanceStore, id: string) {
  let task = await required(store, id)
  if (!task.done || maintenanceHistoryOnly(task)) return
  const completedOn =
    task.doneAt ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  try {
    const root = await required(store, task.maintenanceId!)
    const next = await createOnce(store, {
      ...maintenanceSuccessor(task, completedOn),
      maintenanceArchived: !!root.maintenanceArchived,
    })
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
    try {
      await store.update(id, { maintenanceError: 'Completion recorded. Next occurrence needs a retry.' })
    } catch {}
    throw error
  }
}

export type CompletionOptions = { details?: ServiceDetails; vendors?: Vendor[] }

export async function completeMaintenance(
  store: MaintenanceStore,
  id: string,
  date: string,
  today: string,
  { details = {}, vendors = [] }: CompletionOptions = {},
) {
  if (!isISODate(date)) throw new Error('Enter a valid completion date.')
  if (date > today) throw new Error('Completion cannot be in the future.')
  const task = await required(store, id)
  const root = await required(store, task.maintenanceId!)
  if (root.maintenanceArchived) throw new Error('Restore this item before recording work.')
  if (!task.done) {
    // Validate service details before writing so invalid cost fails cleanly.
    const service = checkServiceDetails(
      { ...details, who: details.who === undefined ? defaultServiceWho(task, vendors) : details.who },
      vendors,
    )
    try {
      await store.update(id, { done: true, doneAt: date, maintenanceError: undefined, ...service }, version(task))
    } catch (error) {
      if (!(await required(store, id)).done) throw error
    }
  }
  await ensureMaintenanceNext(store, id)
}

export async function settleMaintenanceUndo(store: MaintenanceStore, id: string, previousDoneAt?: string) {
  const parent = await required(store, id)
  if (maintenanceHistoryOnly(parent)) return
  if (parent.done) {
    await ensureMaintenanceNext(store, id)
    return
  }
  const next = await store.get(maintenanceSuccessor(parent, previousDoneAt ?? '').id)
  if (next && !untouched(next)) {
    await store.update(
      id,
      {
        done: true,
        doneAt: previousDoneAt,
        maintenanceError: 'Undo was not applied: the next occurrence has changed.',
      },
      version(parent),
    )
    throw new Error('The next occurrence has changed. Its earlier completion was kept.')
  }
  if (next) {
    try {
      await store.remove(next.id, version(next))
    } catch (error) {
      if ((await required(store, id)).done) await ensureMaintenanceNext(store, id)
      else
        await store.update(
          id,
          {
            done: true,
            doneAt: previousDoneAt,
            maintenanceError: 'Undo was not applied: the next occurrence has changed.',
          },
          version(parent),
        )
      throw error
    }
  }
  try {
    await store.update(id, { nextId: undefined, maintenanceError: undefined }, version(parent))
  } catch (error) {
    if ((await required(store, id)).done) {
      await ensureMaintenanceNext(store, id)
      return
    }
    throw error
  }
  if ((await required(store, id)).done) await ensureMaintenanceNext(store, id)
}

export async function undoMaintenance(store: MaintenanceStore, id: string) {
  const task = await required(store, id)
  if (maintenanceHistoryOnly(task))
    throw new Error('Historical last-done entries cannot be undone. Edit the current item instead.')
  if (!task.done) return
  const next = await store.get(maintenanceSuccessor(task, task.doneAt ?? '').id)
  if (next && !untouched(next)) throw new Error('The next occurrence has changed. Its earlier completion was kept.')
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
  if (!patch.title.trim()) throw new Error('Enter a title.')
  if (patch.who !== undefined && !maintenanceWhoChoice(patch.who)) throw new Error('Choose DIY or Pro.')
  const root = task.id === task.maintenanceId ? task : await required(store, task.maintenanceId!)
  if (root.maintenanceArchived) throw new Error('Restore this item before editing.')
  const schedule = maintenanceSchedule(task, patch, today)
  const who = patch.who ?? task.maintenanceWho
  const tags = patch.tags === undefined ? {} : { maintenanceTags: maintenanceTags(patch.tags) }
  const unbooked = isBooked(task) && schedule.due !== task.due ? UNBOOKED : {}
  await store.update(
    id,
    {
      title: patch.title.trim(),
      description: patch.description.trim(),
      notes: patch.notes.trim(),
      ...schedule,
      ...unbooked,
      ...tags,
      maintenanceWho: who,
      maintenanceError: undefined,
      ...(patch.usualVendorId === undefined ? {} : { usualVendorId: patch.usualVendorId ?? undefined }),
    },
    version(task),
  )
  if (patch.lastDone) {
    await createOnce(store, {
      ...task,
      ...tags,
      maintenanceWho: who,
      id: maintenanceRecordId('history', task.maintenanceId!, patch.lastDone),
      done: true,
      doneAt: patch.lastDone,
      nextId: undefined,
      repeatOf: undefined,
      createdAt: undefined,
      updatedAt: undefined,
      maintenanceError: undefined,
      ...NO_SERVICE_DETAILS,
      ...NO_BOOKING,
      ...NOT_WAITING,
    })
  }
}

export async function recordMaintenanceService(
  store: MaintenanceStore,
  id: string,
  details: ServiceDetails,
  vendors: Vendor[],
) {
  const task = await required(store, id)
  if (!task.done) throw new Error('Only completed entries have service details. Mark the job done first.')
  const fields = checkServiceDetails(details, vendors)
  return Object.keys(fields).length ? store.update(id, fields, version(task)) : task
}

export async function setUsualVendor(store: MaintenanceStore, id: string, vendorId: string | null) {
  const current = await openJob(store, id, 'Restore this item before editing.')
  await store.update(current.id, { usualVendorId: vendorId ?? undefined }, version(current))
  return current.id
}

export type BookingOptions = { by?: string; vendors?: Vendor[]; now?: Date; waiting?: Waiting | null }

export async function bookMaintenance(
  store: MaintenanceStore,
  id: string,
  change: BookingChange,
  today: string,
  { by, vendors = [], now = new Date(), waiting }: BookingOptions = {},
) {
  if (waiting !== undefined && change.state !== 'to_book') throw new Error('Waiting on someone goes with To book only.')
  const current = await openJob(store, id, 'Restore this item before booking it.')
  const patch = bookingPatch(current, change, { today, now, by, vendors })
  return store.update(
    current.id,
    waiting === undefined ? patch : { ...patch, ...checkWaiting(waiting, current, now) },
    version(current),
  )
}

export type JobBooking = { jobId: string; change: BookingChange; by?: string }
export async function applyBookings(
  store: MaintenanceStore,
  bookings: JobBooking[],
  today: string,
  vendors: Vendor[],
  now = new Date(),
) {
  for (const { jobId, change, by } of bookings) {
    const task = await store.get(jobId)
    if (task && !task.done && !task.bookingState)
      await bookMaintenance(store, jobId, change, today, { by, vendors, now }).catch(() => {})
  }
}

export type WaitingOptions = { now?: Date }
export async function setMaintenanceWaiting(
  store: MaintenanceStore,
  id: string,
  waiting: Waiting | null,
  { now = new Date() }: WaitingOptions = {},
) {
  const current = await openJob(store, id, 'Restore this item before editing.')
  if (waiting && isBooked(current)) throw new Error('This job is booked. Clear the booking before waiting on someone.')
  return store.update(current.id, checkWaiting(waiting, current, now), version(current))
}

export async function clearVendorLinks(store: MaintenanceStore, vendorId: string) {
  const linked = (task: Task) => VENDOR_LINKS.filter((field) => task[field] === vendorId)
  const open = (task: Task | null): task is Task => !!task?.maintenanceId && !task.done && linked(task).length > 0
  const result = { cleared: 0, failed: 0 }
  for (const listed of (await store.list()).filter(open)) {
    let task: Task | null = listed
    try {
      for (let attempt = 0; open(task); attempt++) {
        if (attempt === 5) throw new Error('This job changed repeatedly.')
        try {
          await store.update(
            task.id,
            Object.fromEntries(linked(task).map((field) => [field, undefined])),
            version(task),
          )
          result.cleared++
          break
        } catch (error) {
          const latest: Task | null = await store.get(task.id)
          if (latest?.updatedAt === task.updatedAt) throw error
          task = latest
        }
      }
    } catch {
      result.failed++
    }
  }
  return result
}

export async function removeVendor(
  store: MaintenanceStore,
  vendorId: string,
  deleteVendor: (id: string) => Promise<boolean | void>,
) {
  return (await deleteVendor(vendorId)) === false ? null : clearVendorLinks(store, vendorId)
}

export type MaintenanceActions = {
  import: () => Promise<boolean>
  save: (id: string, patch: MaintenancePatch) => Promise<boolean>
  complete: (id: string, date?: string, details?: ServiceDetails) => Promise<boolean>
  recordService: (id: string, details: ServiceDetails) => Promise<boolean>
  undo: (id: string) => Promise<boolean>
  archive: (id: string, archived: boolean) => Promise<boolean>
  retry: (id: string) => Promise<boolean>
  postpone: (id: string, by: PostponeBy) => Promise<boolean>
  book: (id: string, change: BookingChange) => Promise<boolean>
  wait: (id: string, waiting: Waiting | null) => Promise<boolean>
  removeVendor: (vendorId: string, deleteVendor: (id: string) => Promise<boolean>) => Promise<boolean>
}

export function waitAsJob(
  task: Task | undefined,
  waiting: Waiting | null,
  actions: Pick<MaintenanceActions, 'wait'>,
): boolean {
  if (!task?.maintenanceId) return false
  void actions.wait(task.id, waiting)
  return true
}

export function maintenanceActions(
  store: MaintenanceStore,
  today: () => string,
  onError: (what: string, error: unknown) => void,
  vendors: () => Vendor[] = () => [],
): MaintenanceActions {
  const run = async (what: string, action: () => Promise<unknown>) => {
    try {
      await action()
      return true
    } catch (error) {
      onError(what, error)
      return false
    }
  }
  return {
    import: () => run('import the maintenance checklist', () => importMaintenance(store, today())),
    save: (id, patch) => run('save maintenance', () => saveMaintenance(store, id, patch, today())),
    complete: (id, date, details) =>
      run('record maintenance', () =>
        completeMaintenance(store, id, date ?? today(), today(), { details, vendors: vendors() }),
      ),
    recordService: (id, details) =>
      run('save the service details', () => recordMaintenanceService(store, id, details, vendors())),
    undo: (id) => run('undo maintenance', () => undoMaintenance(store, id)),
    archive: (id, archived) =>
      run(archived ? 'archive maintenance' : 'restore maintenance', () => archiveMaintenance(store, id, archived)),
    retry: (id) => run('schedule the next occurrence', () => ensureMaintenanceNext(store, id)),
    postpone: (id, by) => run('postpone maintenance', () => postponeMaintenance(store, id, by)),
    book: (id, change) =>
      run(change.state === 'clear' ? 'clear the booking' : 'save the booking', () =>
        bookMaintenance(store, id, change, today(), { vendors: vendors() }),
      ),
    wait: (id, waiting) =>
      run(waiting ? 'save the waiting' : 'move it back to open', () => setMaintenanceWaiting(store, id, waiting)),
    removeVendor: (vendorId, deleteVendor) =>
      run('clear the vendor from its jobs', async () => {
        const result = await removeVendor(store, vendorId, deleteVendor)
        if (result?.failed)
          throw new Error(`${result.failed} ${result.failed === 1 ? 'job still names' : 'jobs still name'} it`)
      }),
  }
}

export type PostponeResult = { due: string; bookingCleared: boolean }

export async function postponeMaintenance(
  store: MaintenanceStore,
  id: string,
  by: PostponeBy,
): Promise<PostponeResult> {
  const task = await required(store, id)
  if ((await required(store, task.maintenanceId!)).maintenanceArchived)
    throw new Error('Restore this item before postponing it.')
  const due = postponedDue(task, by),
    bookingCleared = isBooked(task)
  await store.update(id, { due, sortOrder: undefined, ...(bookingCleared ? UNBOOKED : {}) }, version(task))
  return { due, bookingCleared }
}
