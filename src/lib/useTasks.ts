import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mockBookings, mockTasks } from '../data/mock'
import type { NewTask, Task, TaskPatch, Vendor, Waiting } from '../data/types'
import { backendConfigured, client } from './backend'
import { useOptimisticList } from './useOptimistic'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { useSavedCopy } from './useSavedCopy'
import { PAGE_SIZE } from './pageSize'
import { startOfDay, toISODate } from './dates'
import { firstOnOrAfter, type RepeatFrom } from './repeat'
import { orderUpdates } from './reorder'
import { afterDelete, matchCategory, nextOf, occurrenceAfter, skipNext, taskCategories } from './tasks'
import { timeFields } from './taskTime'
import { waitingFields } from './waiting'
import { movedFields } from './booking'
import { applyBookings, maintenanceActions, type MaintenanceActions, type MaintenanceStore } from './maintenanceStore'
import { maintenanceDataStore, type TaskPersistence } from './maintenanceDataStore'
import { taskRecord, taskUpdateFields } from './taskRecord'
import { reportSaveError } from './saveErrors'
import { maintenanceMutation } from './maintenanceMutation'
import { completedTaskFilter, inLiveWindow, liveTaskFilter, recentCutoff, taskFeed, type FeedMessage } from './taskFeed'
import type { GraphQLQuery } from 'aws-amplify/api'

// A maintenance command may save its completion before a later successor write fails.
const reportMaintenanceError = (what: string, error: unknown) => reportSaveError(what, error, false)

export type TaskApi = {
  tasks: Task[]
  maintenance: MaintenanceActions
  /**
   * Completing a repeating task also creates its next occurrence; unchecking it removes that again if untouched.
   * With a backend the task-repeat function does that, so it works from any device or app version.
   */
  toggle: (id: string) => void
  /** Shows the task at once; `saved` resolves to false (and the task goes away again) if it couldn't be saved. */
  add: (task: NewTask) => { id: string; saved: Promise<boolean> }
  update: (id: string, patch: TaskPatch) => void
  remove: (id: string) => void
  removeMany: (ids: string[]) => void
  /** Move a task to another due date (`YYYY-MM-DD`). */
  reschedule: (id: string, due: string) => void
  /** Move a repeating task to its next occurrence without completing it. */
  skip: (id: string) => void
  /** Put a task in waiting (or change who / when to follow up), or back to open with null. */
  setWaiting: (id: string, waiting: Waiting | null) => void
  /** A list the user dragged into a new order (task ids, top to bottom); saves each task's new place. */
  reorder: (ids: string[]) => void
  /**
   * `tasks` holds open tasks, ones completed in the last RECENT_DONE_DAYS days and all maintenance rows. The Completed
   * tab calls `loadCompleted` to add every older completed task; `allCompleted` is true once they're in.
   */
  allCompleted: boolean
  loadCompleted: () => void
}

const noop = () => {}

/** Tasks saved on the device for a quick start: the live window only, not older completed tasks. */
const savedWindow = (t: Task) => inLiveWindow(t, recentCutoff(new Date()))

/** A Task row from the data API as the app holds it. */
const fromRecord = (raw: unknown): Task => {
  const t = taskRecord(raw)
  return { ...t, priority: t.priority ?? 'normal' }
}

const today = () => toISODate(startOfDay(new Date()))

/** A repeating task needs a date: its first occurrence from today (or today, when counted from completion). */
function dueFor(due: string | null, repeat: string | null | undefined, from: RepeatFrom | undefined): string | null {
  if (due || !repeat) return due
  return from === 'done' ? today() : (firstOnOrAfter(repeat, today()) ?? today())
}

/** A new task as it shows before the server has it. `existing` lends its spelling to a category typed in another case. */
function newTask(id: string, task: NewTask, existing: Task[]): Task {
  const now = new Date().toISOString()
  return {
    id,
    done: false,
    priority: 'normal',
    createdAt: now,
    updatedAt: now,
    ...task,
    category: matchCategory(task.category, taskCategories(existing)),
    ...shownTime(dueFor(task.due, task.repeat, task.repeatFrom), task.dueTime, task),
  }
}

/** Due date plus its time and reminder as a Task holds them (undefined rather than null for "none"). */
function shownTime(due: string | null, dueTime: string | null | undefined, reminder: Parameters<typeof timeFields>[2]) {
  const t = timeFields(due, dueTime, reminder)
  return {
    due,
    dueTime: t.dueTime ?? undefined,
    remindBefore: t.remindBefore ?? undefined,
    remindAt: t.remindAt ?? undefined,
  }
}

/** Waiting fields as a Task holds them (undefined rather than null for "none"). */
function shownWaiting(t: Task, waiting: Waiting | null) {
  const w = waitingFields(waiting, t, new Date().toISOString())
  return {
    waitingSince: w.waitingSince ?? undefined,
    waitingOn: w.waitingOn ?? undefined,
    followUp: w.followUp ?? undefined,
  }
}

/** A task moved to another day goes to the bottom of that day's list (its dragged place was for the old one). */
const movedDay = (t: Task, due: string | null) => (t.due ?? null) !== due

/** The task with the detail sheet's changes. */
const patched = (t: Task, patch: TaskPatch, existing: Task[]): Task => ({
  ...t,
  title: patch.title,
  ...shownTime(dueFor(patch.due, patch.repeat, patch.repeatFrom), patch.dueTime, patch),
  sortOrder: movedDay(t, dueFor(patch.due, patch.repeat, patch.repeatFrom)) ? undefined : t.sortOrder,
  description: patch.description || undefined,
  notes: patch.notes || undefined,
  priority: patch.priority,
  category: matchCategory(patch.category, taskCategories(existing.filter((x) => x.id !== t.id))),
  repeat: patch.repeat ?? undefined,
  repeatFrom: patch.repeat ? patch.repeatFrom : undefined,
  ...shownWaiting(t, patch.waiting),
  updatedAt: new Date().toISOString(),
})

/** Demo mode: the occurrence a completed task created, if it hasn't been changed since. */
const untouchedNext = (tasks: Task[], id: string) =>
  tasks.find((t) => t.repeatOf === id && !t.done && (!t.updatedAt || t.updatedAt === t.createdAt))

/** The current Vendor list as a stable getter, so maintenance actions use the latest list without being rebuilt. */
function useVendorList(list: Vendor[]) {
  const ref = useRef(list)
  useEffect(() => { ref.current = list }, [list])
  return useCallback(() => ref.current, [])
}

function useLocalTasks(vendorList: Vendor[] = []): TaskApi {
  const vendors = useVendorList(vendorList)
  const [tasks, setTasks] = useState<Task[]>(() => mockTasks(new Date()))
  const taskRef = useRef(tasks)
  useEffect(() => { taskRef.current = tasks }, [tasks])
  const store = useMemo<MaintenanceStore>(() => {
    const commit = (rows: Task[]) => { taskRef.current = rows; setTasks(rows) }
    return {
      get: async id => taskRef.current.find(t => t.id === id) ?? null,
      list: async () => [...taskRef.current],
      create: async task => {
        if (taskRef.current.some(t => t.id === task.id)) throw new Error('Already exists')
        const timestamp = new Date().toISOString()
        const created = { ...task, createdAt: timestamp, updatedAt: timestamp }
        commit([...taskRef.current, created])
        return created
      },
      update: async (id, patch, expected) => {
        const task = taskRef.current.find(t => t.id === id)
        if (!task) throw new Error('Item not found')
        if (expected && Object.entries(expected).some(([key, value]) => task[key as keyof Task] !== value)) throw new Error('The maintenance item changed. Try again.')
        const timestamp = new Date(Math.max(Date.now(), Date.parse(task.updatedAt ?? '') + 1 || 0)).toISOString()
        const updated = { ...task, ...patch, updatedAt: timestamp }
        commit(taskRef.current.map(t => t.id === id ? updated : t))
        return updated
      },
      remove: async (id, expected) => {
        const task = taskRef.current.find(t => t.id === id)
        if (task && expected && Object.entries(expected).some(([key, value]) => task[key as keyof Task] !== value)) throw new Error('The maintenance item changed. Try again.')
        commit(taskRef.current.filter(t => t.id !== id))
      },
    }
  }, [])
  const maintenance = useMemo<MaintenanceActions>(() => ({
    // Demo mode shows a Job To book and one Booked once the checklist is in (only on rows not yet booked or done).
    import: async () => {
      const ok = await maintenanceActions(store, today, reportMaintenanceError).import()
      if (ok) await applyBookings(store, mockBookings(new Date()), today(), vendors())
      return ok
    },
    fillAnchors: () => maintenanceActions(store, today, reportMaintenanceError).fillAnchors(),
    save: (id, patch) => maintenanceActions(store, today, reportMaintenanceError).save(id, patch),
    complete: (id, date, details) => maintenanceActions(store, today, reportMaintenanceError, vendors).complete(id, date, details),
    recordService: (id, details) => maintenanceActions(store, today, reportMaintenanceError, vendors).recordService(id, details),
    undo: id => maintenanceActions(store, today, reportMaintenanceError).undo(id),
    archive: (id, archived) => maintenanceActions(store, today, reportMaintenanceError).archive(id, archived),
    retry: id => maintenanceActions(store, today, reportMaintenanceError).retry(id),
    postpone: (id, by) => maintenanceActions(store, today, reportMaintenanceError).postpone(id, by),
    book: (id, change) => maintenanceActions(store, today, reportMaintenanceError, vendors).book(id, change),
    wait: (id, waiting) => maintenanceActions(store, today, reportMaintenanceError).wait(id, waiting),
    removeVendor: (vendorId, deleteVendor) => maintenanceActions(store, today, reportMaintenanceError).removeVendor(vendorId, deleteVendor),
  }), [store, vendors])

  const toggle = useCallback((id: string) => {
    const item = taskRef.current.find(t => t.id === id)
    if (item?.maintenanceId) { void (item.done ? maintenance.undo(id) : maintenance.complete(id)); return }
    setTasks((prev) => {
      const task = prev.find((t) => t.id === id)
      if (!task) return prev
      if (task.done) {
        const spawned = untouchedNext(prev, id)
        return prev
          .filter((t) => t.id !== spawned?.id)
          .map((t) => (t.id === id ? { ...t, done: false, doneAt: undefined } : t))
      }
      const next = nextOf(task, today(), { keepMissedDailyDates: true })
      const now = new Date().toISOString()
      const done = prev.map((t) => (t.id === id ? { ...t, done: true, doneAt: today() } : t))
      if (!next) return done
      const fields = occurrenceAfter(task, next)
      return [...done, { ...fields, id: crypto.randomUUID(), createdAt: now, updatedAt: now }]
    })
  }, [maintenance])

  const add = useCallback((task: NewTask) => {
    const id = crypto.randomUUID()
    setTasks((prev) => [...prev, newTask(id, task, prev)])
    return { id, saved: Promise.resolve(true) }
  }, [])

  const update = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? patched(t, patch, prev) : t)))
  }, [])

  const remove = useCallback((id: string) => {
    if (taskRef.current.find(t => t.id === id)?.maintenanceId) { void maintenance.archive(id, true); return }
    setTasks((prev) => {
      // An open repeating task becomes its next occurrence instead (afterDelete), as in the live app.
      const task = prev.find((t) => t.id === id)
      const moved = task && afterDelete(task, today())
      return moved ? prev.map((t) => (t.id === id ? moved : t)) : prev.filter((t) => t.id !== id)
    })
  }, [maintenance])

  const removeMany = useCallback((ids: string[]) => {
    const gone = new Set(ids)
    setTasks((prev) => prev.filter((t) => t.maintenanceId || !gone.has(t.id)))
  }, [])

  const reschedule = useCallback((id: string, due: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...movedFields(t, due) } : t)))
  }, [])

  const skip = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        const next = t.id === id ? skipNext(t, today()) : null
        return next ? { ...t, due: next.due, repeat: next.repeat } : t
      }),
    )
  }, [])

  const setWaiting = useCallback((id: string, waiting: Waiting | null) => {
    // A Job's row goes through the House waiting action (refuses Booked, archived and retry-pending Jobs).
    if (taskRef.current.find(t => t.id === id)?.maintenanceId) { void maintenance.wait(id, waiting); return }
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...shownWaiting(t, waiting) } : t)))
  }, [maintenance])

  const reorder = useCallback((ids: string[]) => {
    const place = new Map(ids.map((id, i) => [id, i]))
    setTasks((prev) => prev.map((t) => (place.has(t.id) ? { ...t, sortOrder: place.get(t.id) } : t)))
  }, [])

  return {
    tasks, maintenance, toggle, add, update, remove, removeMany, reschedule, skip, setWaiting, reorder,
    allCompleted: true, loadCompleted: noop,
  }
}

// Changes show at once (useOptimisticList) rather than when the live query echoes them a few seconds later.
// A cold start shows the tasks saved on this device until the live query has the complete list (useSavedCopy).
function useBackendTasks(vendorList: Vendor[] = []): TaskApi {
  const vendors = useVendorList(vendorList)
  const { saved, accept } = useSavedCopy<Task>('tasks', undefined, savedWindow)
  const { items: tasks, receive, write } = useOptimisticList<Task>(() => saved ?? [])
  const provider = useMemo<TaskPersistence>(() => ({
    get: id => client!.models.Task.get({ id }),
    list: nextToken => client!.models.Task.list({ limit: PAGE_SIZE, nextToken }),
    create: task => {
      const { createdAt, updatedAt, ...fields } = task
      void createdAt; void updatedAt
      return client!.models.Task.create(fields)
    },
    update: (id, patch, expected) => expected
      ? maintenanceMutation((query, variables) => client!.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables }), 'update', id, patch, expected)
      : client!.models.Task.update({ ...taskUpdateFields(patch), id }),
    remove: (id, expected) => expected
      ? maintenanceMutation((query, variables) => client!.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables }), 'delete', id, {}, expected)
      : client!.models.Task.delete({ id }),
  }), [])
  const store = useMemo(() => maintenanceDataStore(provider, () => tasks, write), [provider, tasks, write])
  // The default-Anchor fill-in writes in the background: no instant row and no red message per row (a row
  // changed elsewhere first just counts as not needing it); the live list shows the dates as they land.
  const quietStore = useMemo(() => maintenanceDataStore(provider), [provider])
  const maintenance = useMemo(() => ({
    ...maintenanceActions(store, today, reportMaintenanceError, vendors),
    fillAnchors: maintenanceActions(quietStore, today, reportMaintenanceError).fillAnchors,
  }), [store, quietStore, vendors])
  const resumed = useResumeCount()

  // The live list: open tasks, recent completions and maintenance rows (taskFeed.ts), not every task ever completed.
  // Subscriptions are unfiltered so a change to a task outside that window (an old one reopened) still shows.
  const feedRef = useRef<ReturnType<typeof taskFeed<Task>> | null>(null)
  const show = useCallback(() => {
    const feed = feedRef.current
    if (!feed) return
    const list = accept(() => feed.items(), feed.synced)
    if (list) receive(list)
  }, [accept, receive])

  useEffect(() => {
    const feed = taskFeed<Task>()
    feedRef.current = feed
    let closed = false
    const failed = (err: unknown) => {
      splashLoaded('tasks')
      console.error('Task subscription failed', err)
    }
    const listen = (type: FeedMessage<Task>['type']) => ({
      next: (item: unknown) => {
        if (closed || !item) return
        feed.message({ type, item: fromRecord(item) })
        if (feed.synced) show()
      },
      error: failed,
    })
    const subs = [
      client!.models.Task.onCreate().subscribe(listen('create')),
      client!.models.Task.onUpdate().subscribe(listen('update')),
      client!.models.Task.onDelete().subscribe(listen('delete')),
    ]
    void (async () => {
      const filter = liveTaskFilter(recentCutoff(new Date()))
      let nextToken: string | null | undefined
      do {
        const { data, errors, nextToken: next } = await client!.models.Task.list({ filter, limit: PAGE_SIZE, nextToken })
        if (closed) return
        if (errors?.length) return failed(errors)
        nextToken = next
        feed.listed(data.map(fromRecord), !nextToken)
        splashLoaded('tasks')
        show()
      } while (nextToken)
    })().catch((err) => {
      if (!closed) failed(err)
    })
    return () => {
      closed = true
      subs.forEach((s) => s.unsubscribe())
    }
  }, [show, resumed])

  // Older completed tasks: loaded once the Completed tab asks for them, and again after a resume.
  const [wantCompleted, setWantCompleted] = useState(false)
  // The resume they were loaded for: a resume starts a new live list, which loads them again.
  const [loadedFor, setLoadedFor] = useState(-1)
  const allCompleted = loadedFor === resumed
  useEffect(() => {
    const feed = feedRef.current
    if (!wantCompleted || !feed) return
    let closed = false
    void (async () => {
      const found: Task[] = []
      let nextToken: string | null | undefined
      do {
        const { data, errors, nextToken: next } = await client!.models.Task.list({
          filter: completedTaskFilter,
          limit: PAGE_SIZE,
          nextToken,
        })
        if (closed) return
        if (errors?.length) throw new Error(errors[0].message)
        found.push(...data.map(fromRecord))
        nextToken = next
      } while (nextToken)
      feed.older(found)
      setLoadedFor(resumed)
      show()
    })().catch((err) => {
      if (!closed) console.error('Loading completed tasks failed', err)
    })
    return () => {
      closed = true
    }
  }, [wantCompleted, show, resumed])
  const loadCompleted = useCallback(() => setWantCompleted(true), [])

  const toggle = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      if (!task) return
      if (task.maintenanceId) { void (task.done ? maintenance.undo(id) : maintenance.complete(id)); return }
      const done = !task.done
      const doneAt = done ? today() : undefined
      // `null` clears doneAt; undefined would leave the stored value untouched. The next occurrence of a repeating
      // task arrives a moment later from the task-repeat function (amplify/functions/task-repeat).
      void write(id, { ...task, done, doneAt }, `${done ? 'complete' : 'reopen'} “${task.title}”`, () =>
        client!.models.Task.update({ id, done, doneAt: doneAt ?? null }),
      )
    },
    [tasks, write, maintenance],
  )

  const add = useCallback(
    (task: NewTask) => {
      // The id is made here so the task shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const shown = newTask(id, task, tasks)
      const saved = write(id, shown, `add “${task.title}”`, () =>
        client!.models.Task.create({
          id,
          title: task.title,
          due: shown.due,
          dueTime: shown.dueTime ?? null,
          remindBefore: shown.remindBefore ?? null,
          remindAt: shown.remindAt ?? null,
          description: task.description || null,
          priority: task.priority ?? 'normal',
          category: shown.category ?? null,
          repeat: task.repeat || null,
          repeatFrom: task.repeat ? (task.repeatFrom ?? 'due') : null,
          source: task.source || null,
          done: false,
        }),
        { creates: true },
      )
      return { id, saved }
    },
    [tasks, write],
  )

  const update = useCallback(
    (id: string, patch: TaskPatch) => {
      const task = tasks.find((t) => t.id === id)
      if (!task) return
      const shown = patched(task, patch, tasks)
      void write(id, shown, `save “${patch.title}”`, () =>
        client!.models.Task.update({
          id,
          title: patch.title,
          due: shown.due,
          dueTime: shown.dueTime ?? null,
          remindBefore: shown.remindBefore ?? null,
          remindAt: shown.remindAt ?? null,
          description: patch.description || null,
          notes: patch.notes || null,
          priority: patch.priority,
          category: shown.category ?? null,
          sortOrder: shown.sortOrder ?? null,
          repeat: patch.repeat,
          repeatFrom: patch.repeat ? patch.repeatFrom : null,
          waitingSince: shown.waitingSince ?? null,
          waitingOn: shown.waitingOn ?? null,
          followUp: shown.followUp ?? null,
        }),
      )
    },
    [tasks, write],
  )

  const remove = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      if (task?.maintenanceId) { void maintenance.archive(id, true); return }
      // An open repeating task isn't removed: the series carries on, so it becomes its next occurrence in one write.
      const moved = task && afterDelete(task, today())
      if (moved) {
        void write(id, moved, `delete “${task.title}”`, () =>
          client!.models.Task.update({ id, due: moved.due, repeat: moved.repeat, waitingSince: null, waitingOn: null, followUp: null }),
        )
        return
      }
      void write(id, null, `delete “${task?.title ?? 'task'}”`, () => client!.models.Task.delete({ id }))
    },
    [tasks, write, maintenance],
  )

  const removeMany = useCallback((ids: string[]) => ids.filter(id => !tasks.find(t => t.id === id)?.maintenanceId).forEach(remove), [remove, tasks])

  const reschedule = useCallback(
    (id: string, due: string) => {
      const task = tasks.find((t) => t.id === id)
      // A Booked House job loses its booking and time with it (the screens ask first).
      const moved = task && movedFields(task, due)
      if (task && moved)
        void write(id, { ...task, ...moved }, `move “${task.title}”`, () =>
          client!.models.Task.update({ ...taskUpdateFields(moved), id }),
        )
    },
    [tasks, write],
  )

  const skip = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      const next = task && skipNext(task, today())
      if (next)
        void write(id, { ...task, ...next }, `skip “${task.title}”`, () =>
          client!.models.Task.update({ id, due: next.due, repeat: next.repeat }),
        )
    },
    [tasks, write],
  )

  const setWaiting = useCallback(
    (id: string, waiting: Waiting | null) => {
      const task = tasks.find((t) => t.id === id)
      if (!task) return
      // A Job's row goes through the House waiting action, as completing and deleting do: it refuses a Booked,
      // archived or retry-pending Job with its red message, and is version-checked.
      if (task.maintenanceId) { void maintenance.wait(id, waiting); return }
      const shown = { ...task, ...shownWaiting(task, waiting) }
      const what = !waiting
        ? `move “${task.title}” back to open`
        : task.waitingSince
          ? `update “${task.title}”`
          : `move “${task.title}” to Waiting`
      void write(id, shown, what, () =>
        client!.models.Task.update({
          id,
          waitingSince: shown.waitingSince ?? null,
          waitingOn: shown.waitingOn ?? null,
          followUp: shown.followUp ?? null,
        }),
      )
    },
    [tasks, write, maintenance],
  )

  const reorder = useCallback(
    (ids: string[]) => {
      const byId = new Map(tasks.map((t) => [t.id, t]))
      const ordered = ids.flatMap((id) => byId.get(id) ?? [])
      for (const { id, sortOrder } of orderUpdates(ordered)) {
        const task = byId.get(id)!
        void write(id, { ...task, sortOrder }, `move “${task.title}”`, () =>
          client!.models.Task.update({ id, sortOrder }),
        )
      }
    },
    [tasks, write],
  )

  return {
    tasks, maintenance, toggle, add, update, remove, removeMany, reschedule, skip, setWaiting, reorder,
    allCompleted, loadCompleted,
  }
}

/** `vendors` (House's Vendor list) names the Vendor on Service details and gives who did it its default. */
export const useTasks: (vendors?: Vendor[]) => TaskApi = backendConfigured ? useBackendTasks : useLocalTasks
