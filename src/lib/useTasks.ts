import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { indexById } from './lists'
import { mockBookings, mockTasks } from '../data/mock'
import type { NewTask, Task, TaskPatch, Vendor, Waiting } from '../data/types'
import { backendConfigured, client } from './backend'
import { useOptimisticList } from './useOptimistic'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { useSavedCopy } from './useSavedCopy'
import { listAll, PAGE_SIZE } from './pageSize'
import { startOfDay, toISODate } from './dates'
import { firstOnOrAfter, type RepeatFrom } from './repeat'
import { orderUpdates } from './reorder'
import { afterDelete, matchCategory, nextOf, occurrenceAfter, skipNext, taskCategories } from './tasks'
import { timeFields } from './taskTime'
import { NOT_WAITING, waitingFields } from './waiting'
import { movedFields } from './booking'
import {
  applyBookings,
  maintenanceActions,
  waitAsJob,
  type MaintenanceActions,
  type MaintenanceStore,
} from './maintenanceStore'
import { maintenanceDataStore, type TaskPersistence } from './maintenanceDataStore'
import { taskRecord, taskUpdateFields } from './taskRecord'
import { reportSaveError } from './saveErrors'
import { maintenanceMutation } from './maintenanceMutation'
import { completedTaskFilter, inLiveWindow, liveTaskFilter, recentCutoff, taskFeed, type FeedMessage } from './taskFeed'
import type { GraphQLQuery } from 'aws-amplify/api'
import type { ListWrite } from './useLiveList'

// A maintenance command may save its completion before a later successor write fails.
const reportMaintenanceError = (what: string, error: unknown) => reportSaveError(what, error, false)

export type TaskApi = {
  tasks: Task[]
  maintenance: MaintenanceActions
  toggle: (id: string) => void
  add: (task: NewTask) => { id: string; saved: Promise<boolean> }
  /** Resolves to whether it saved. */
  update: (id: string, patch: TaskPatch) => Promise<boolean>
  remove: (id: string) => void
  removeMany: (ids: string[]) => void
  reschedule: (id: string, due: string) => void
  skip: (id: string) => void
  setWaiting: (id: string, waiting: Waiting | null) => void
  reorder: (ids: string[]) => void
  allCompleted: boolean
  loadCompleted: () => void
}

const noop = () => {}
const savedWindow = (tasks: Task[]) => {
  const cutoff = recentCutoff(new Date())
  return tasks.filter((t) => inLiveWindow(t, cutoff))
}
const fromRecord = (raw: unknown): Task => {
  const task = taskRecord(raw)
  task.priority ??= 'normal'
  return task
}
const today = () => toISODate(startOfDay(new Date()))

function dueFor(due: string | null, repeat: string | null | undefined, from: RepeatFrom | undefined): string | null {
  if (due || !repeat) return due
  return from === 'done' ? today() : (firstOnOrAfter(repeat, today()) ?? today())
}

function shownTime(due: string | null, dueTime: string | null | undefined, reminder: Parameters<typeof timeFields>[2]) {
  const t = timeFields(due, dueTime, reminder)
  return {
    due,
    dueTime: t.dueTime ?? undefined,
    remindBefore: t.remindBefore ?? undefined,
    remindAt: t.remindAt ?? undefined,
  }
}

function shownWaiting(t: Task, waiting: Waiting | null) {
  const w = waitingFields(waiting, t, new Date().toISOString())
  return {
    waitingSince: w.waitingSince ?? undefined,
    waitingOn: w.waitingOn ?? undefined,
    followUp: w.followUp ?? undefined,
  }
}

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

function patched(task: Task, patch: TaskPatch, existing: Task[]): Task {
  const due = dueFor(patch.due, patch.repeat, patch.repeatFrom)
  return {
    ...task,
    title: patch.title,
    ...shownTime(due, patch.dueTime, patch),
    sortOrder: (task.due ?? null) !== due ? undefined : task.sortOrder,
    description: patch.description || undefined,
    priority: patch.priority,
    category: matchCategory(patch.category, taskCategories(existing.filter((x) => x.id !== task.id))),
    repeat: patch.repeat ?? undefined,
    repeatFrom: patch.repeat ? patch.repeatFrom : undefined,
    ...shownWaiting(task, patch.waiting),
    updatedAt: new Date().toISOString(),
  }
}

const formFields = (task: Task) => ({
  id: task.id,
  title: task.title,
  due: task.due,
  dueTime: task.dueTime ?? null,
  remindBefore: task.remindBefore ?? null,
  remindAt: task.remindAt ?? null,
  description: task.description || null,
  priority: task.priority ?? 'normal',
  category: task.category ?? null,
})

const untouchedNext = (tasks: Task[], id: string) =>
  tasks.find((t) => t.repeatOf === id && !t.done && (!t.updatedAt || t.updatedAt === t.createdAt))

type TaskSource = {
  tasks: Task[]
  write: ListWrite<Task>
  maintenance: MaintenanceActions
  allCompleted: boolean
  loadCompleted: () => void
  localToggle?: (id: string) => void
}

function useVendorList(list: Vendor[]) {
  const ref = useRef(list)
  useEffect(() => {
    ref.current = list
  }, [list])
  return useCallback(() => ref.current, [])
}

function useLocalSource(vendors: () => Vendor[]): TaskSource {
  const [tasks, setTasks] = useState<Task[]>(() => mockTasks(new Date()))
  const taskRef = useRef(tasks)
  useEffect(() => {
    taskRef.current = tasks
  }, [tasks])
  // Synchronous ref update lets sequential async store writes (like 27-item import + bookings) read each prior write immediately.
  const commit = useCallback((next: Task[] | ((prev: Task[]) => Task[])) => {
    const rows = typeof next === 'function' ? next(taskRef.current) : next
    taskRef.current = rows
    setTasks(rows)
  }, [])

  const write: ListWrite<Task> = useCallback(
    (id, next) => {
      commit((prev) =>
        next === null
          ? prev.filter((t) => t.id !== id)
          : prev.some((t) => t.id === id)
            ? prev.map((t) => (t.id === id ? next : t))
            : [...prev, next],
      )
      return Promise.resolve(true)
    },
    [commit],
  )

  const [store] = useState<MaintenanceStore>(() => {
    const check = (task: Task, expected?: Partial<Task>) => {
      if (expected && Object.entries(expected).some(([k, v]) => task[k as keyof Task] !== v))
        throw new Error('The maintenance item changed. Try again.')
    }
    return {
      get: async (id) => taskRef.current.find((t) => t.id === id) ?? null,
      list: async () => [...taskRef.current],
      create: async (task) => {
        if (taskRef.current.some((t) => t.id === task.id)) throw new Error('Already exists')
        const ts = new Date().toISOString()
        const created = { ...task, createdAt: ts, updatedAt: ts }
        commit([...taskRef.current, created])
        return created
      },
      update: async (id, patch, expected) => {
        const task = taskRef.current.find((t) => t.id === id)
        if (!task) throw new Error('Item not found')
        check(task, expected)
        const ts = new Date(Math.max(Date.now(), Date.parse(task.updatedAt ?? '') + 1 || 0)).toISOString()
        const updated = { ...task, ...patch, updatedAt: ts }
        commit(taskRef.current.map((t) => (t.id === id ? updated : t)))
        return updated
      },
      remove: async (id, expected) => {
        const task = taskRef.current.find((t) => t.id === id)
        if (task) check(task, expected)
        commit(taskRef.current.filter((t) => t.id !== id))
      },
    }
  })

  const maintenance = useMemo<MaintenanceActions>(() => {
    const actions = maintenanceActions(store, today, reportMaintenanceError, vendors)
    return {
      ...actions,
      async import() {
        const ok = await actions.import()
        if (ok) await applyBookings(store, mockBookings(new Date()), today(), vendors())
        return ok
      },
    }
  }, [store, vendors])

  const localToggle = useCallback(
    (id: string) => {
      commit((prev) => {
        const task = prev.find((t) => t.id === id)
        if (!task) return prev
        if (task.done) {
          const spawned = untouchedNext(prev, id)
          return prev
            .filter((t) => t.id !== spawned?.id)
            .map((t) => (t.id === id ? { ...t, done: false, doneAt: undefined } : t))
        }
        const next = nextOf(task, today(), { keepMissedDailyDates: true })
        const done = prev.map((t) => (t.id === id ? { ...t, done: true, doneAt: today() } : t))
        if (!next) return done
        const now = new Date().toISOString()
        return [...done, { ...occurrenceAfter(task, next), id: crypto.randomUUID(), createdAt: now, updatedAt: now }]
      })
    },
    [commit],
  )

  return { tasks, write, maintenance, allCompleted: true, loadCompleted: noop, localToggle }
}

function useBackendSource(vendors: () => Vendor[]): TaskSource {
  const { saved, accept } = useSavedCopy<Task>('tasks', undefined, savedWindow)
  const { items: tasks, receive, write } = useOptimisticList<Task>(() => saved.list ?? [])
  const provider = useMemo<TaskPersistence>(() => {
    const gql = (query: string, variables: Record<string, unknown>) =>
      client!.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables })
    return {
      get: (id) => client!.models.Task.get({ id }),
      list: (nextToken) => client!.models.Task.list({ limit: PAGE_SIZE, nextToken }),
      create: ({ createdAt: _c, updatedAt: _u, ...fields }) => client!.models.Task.create(fields),
      update: (id, patch, expected) =>
        expected
          ? maintenanceMutation(gql, 'update', id, patch, expected)
          : client!.models.Task.update({ ...taskUpdateFields(patch), id }),
      remove: (id, expected) =>
        expected ? maintenanceMutation(gql, 'delete', id, {}, expected) : client!.models.Task.delete({ id }),
    }
  }, [])
  const store = useMemo(() => maintenanceDataStore(provider, () => tasks, write), [provider, tasks, write])
  const maintenance = useMemo(() => maintenanceActions(store, today, reportMaintenanceError, vendors), [store, vendors])
  const resumed = useResumeCount()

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
        const {
          data,
          errors,
          nextToken: next,
        } = await client!.models.Task.list({ filter, limit: PAGE_SIZE, nextToken })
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed recreates task subscriptions to catch edits missed while offline
  }, [show, resumed])

  const [wantCompleted, setWantCompleted] = useState(false)
  const [loadedFor, setLoadedFor] = useState(-1)
  useEffect(() => {
    const feed = feedRef.current
    if (!wantCompleted || !feed) return
    let closed = false
    void listAll((nextToken) => client!.models.Task.list({ filter: completedTaskFilter, limit: PAGE_SIZE, nextToken }))
      .then((rows) => {
        if (closed) return
        feed.older(rows.map(fromRecord))
        setLoadedFor(resumed)
        show()
      })
      .catch((err) => {
        if (!closed) console.error('Loading completed tasks failed', err)
      })
    return () => {
      closed = true
    }
  }, [wantCompleted, show, resumed])

  return {
    tasks,
    write,
    maintenance,
    allCompleted: loadedFor === resumed,
    loadCompleted: useCallback(() => setWantCompleted(true), []),
  }
}

const useTaskSource = backendConfigured ? useBackendSource : useLocalSource

/** `vendors` (House's Vendor list) names the Vendor on Service details and gives who did it its default. */
export function useTasks(vendorList: Vendor[] = []): TaskApi {
  const vendors = useVendorList(vendorList)
  const { tasks, write, maintenance, allCompleted, loadCompleted, localToggle } = useTaskSource(vendors)

  const savePatch = useCallback(
    (task: Task, fields: Partial<Task>, what: string) => {
      void write(task.id, { ...task, ...fields }, what, () =>
        client!.models.Task.update({ ...taskUpdateFields(fields), id: task.id }),
      )
    },
    [write],
  )

  const toggle = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      if (!task) return
      if (task.maintenanceId) {
        void (task.done ? maintenance.undo(id) : maintenance.complete(id))
        return
      }
      if (localToggle) {
        localToggle(id)
        return
      }
      const done = !task.done
      savePatch(task, { done, doneAt: done ? today() : undefined }, `${done ? 'complete' : 'reopen'} “${task.title}”`)
    },
    [tasks, savePatch, maintenance, localToggle],
  )

  const add = useCallback(
    (task: NewTask) => {
      const id = crypto.randomUUID()
      const shown = newTask(id, task, tasks)
      const saved = write(
        id,
        shown,
        `add “${task.title}”`,
        () =>
          client!.models.Task.create({
            ...formFields(shown),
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
      if (!task) return Promise.resolve(false)
      const shown = patched(task, patch, tasks)
      return write(id, shown, `save “${patch.title}”`, () =>
        client!.models.Task.update({
          ...formFields(shown),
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

  const removeTask = useCallback(
    (id: string, task?: Task) => {
      if (task?.maintenanceId) {
        void maintenance.archive(id, true)
        return
      }
      const moved = task && afterDelete(task, today())
      const what = `delete “${task?.title ?? 'task'}”`
      if (task && moved) savePatch(task, { due: moved.due, repeat: moved.repeat, ...NOT_WAITING }, what)
      else void write(id, null, what, () => client!.models.Task.delete({ id }))
    },
    [maintenance, savePatch, write],
  )

  const remove = useCallback(
    (id: string) =>
      removeTask(
        id,
        tasks.find((t) => t.id === id),
      ),
    [tasks, removeTask],
  )
  const removeMany = useCallback(
    (ids: string[]) => {
      const byId = indexById(tasks)
      for (const id of ids) {
        const task = byId.get(id)
        if (!task?.maintenanceId) removeTask(id, task)
      }
    },
    [tasks, removeTask],
  )

  const reschedule = useCallback(
    (id: string, due: string) => {
      const task = tasks.find((t) => t.id === id)
      if (task) savePatch(task, movedFields(task, due), `move “${task.title}”`)
    },
    [tasks, savePatch],
  )

  const skip = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      const next = task && skipNext(task, today())
      if (task && next) savePatch(task, next, `skip “${task.title}”`)
    },
    [tasks, savePatch],
  )

  const setWaiting = useCallback(
    (id: string, waiting: Waiting | null) => {
      const task = tasks.find((t) => t.id === id)
      if (!task || waitAsJob(task, waiting, maintenance)) return
      const what = !waiting
        ? `move “${task.title}” back to open`
        : task.waitingSince
          ? `update “${task.title}”`
          : `move “${task.title}” to Waiting`
      savePatch(task, shownWaiting(task, waiting), what)
    },
    [tasks, savePatch, maintenance],
  )

  const reorder = useCallback(
    (ids: string[]) => {
      const byId = indexById(tasks)
      const ordered = ids.flatMap((id) => byId.get(id) ?? [])
      for (const { id, sortOrder } of orderUpdates(ordered))
        savePatch(byId.get(id)!, { sortOrder }, `move “${byId.get(id)!.title}”`)
    },
    [tasks, savePatch],
  )

  return {
    tasks,
    maintenance,
    toggle,
    add,
    update,
    remove,
    removeMany,
    reschedule,
    skip,
    setWaiting,
    reorder,
    allCompleted,
    loadCompleted,
  }
}
