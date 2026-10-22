import { useCallback, useEffect, useRef, useState } from 'react'
import { mockTasks } from '../data/mock'
import type { NewTask, Task, TaskPatch } from '../data/types'
import { backendConfigured, client } from './backend'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { startOfDay, toISODate } from './dates'
import { firstOnOrAfter, type RepeatFrom } from './repeat'
import { nextOf, occurrenceAfter } from './tasks'

export type TaskApi = {
  tasks: Task[]
  /** Completing a repeating task also creates its next occurrence; unchecking it removes that again if untouched. */
  toggle: (id: string) => void
  /** Resolves to the new task's id (null if it couldn't be saved). */
  add: (task: NewTask) => Promise<string | null>
  update: (id: string, patch: TaskPatch) => void
  remove: (id: string) => void
  removeMany: (ids: string[]) => void
  /** Move a task to another due date (`YYYY-MM-DD`). */
  reschedule: (id: string, due: string) => void
  /** Move a repeating task to its next occurrence without completing it. */
  skip: (id: string) => void
}

const today = () => toISODate(startOfDay(new Date()))

/** A repeating task needs a date: its first occurrence from today (or today, when counted from completion). */
function dueFor(due: string | null, repeat: string | null | undefined, from: RepeatFrom | undefined): string | null {
  if (due || !repeat) return due
  return from === 'done' ? today() : (firstOnOrAfter(repeat, today()) ?? today())
}

/** The occurrence a completed task created, if it hasn't been changed since (so unchecking can take it back). */
const untouchedNext = (tasks: Task[], id: string) =>
  tasks.find((t) => t.repeatOf === id && !t.done && (!t.updatedAt || t.updatedAt === t.createdAt))

function useLocalTasks(): TaskApi {
  const [tasks, setTasks] = useState<Task[]>(() => mockTasks(new Date()))

  const toggle = useCallback((id: string) => {
    setTasks((prev) => {
      const task = prev.find((t) => t.id === id)
      if (!task) return prev
      if (task.done) {
        const spawned = untouchedNext(prev, id)
        return prev
          .filter((t) => t.id !== spawned?.id)
          .map((t) => (t.id === id ? { ...t, done: false, doneAt: undefined } : t))
      }
      const next = nextOf(task, today())
      const now = new Date().toISOString()
      const done = prev.map((t) => (t.id === id ? { ...t, done: true, doneAt: today() } : t))
      if (!next) return done
      const fields = occurrenceAfter(task, next)
      return [...done, { ...fields, id: crypto.randomUUID(), createdAt: now, updatedAt: now }]
    })
  }, [])

  const add = useCallback((task: NewTask) => {
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    setTasks((prev) => [
      ...prev,
      {
        id,
        done: false,
        priority: 'normal',
        createdAt: now,
        updatedAt: now,
        ...task,
        due: dueFor(task.due, task.repeat, task.repeatFrom),
      },
    ])
    return Promise.resolve(id)
  }, [])

  const update = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id !== id
          ? t
          : {
              ...t,
              title: patch.title,
              due: dueFor(patch.due, patch.repeat, patch.repeatFrom),
              description: patch.description || undefined,
              notes: patch.notes || undefined,
              priority: patch.priority,
              repeat: patch.repeat ?? undefined,
              repeatFrom: patch.repeat ? patch.repeatFrom : undefined,
              updatedAt: new Date().toISOString(),
            },
      ),
    )
  }, [])

  const remove = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const removeMany = useCallback((ids: string[]) => {
    const gone = new Set(ids)
    setTasks((prev) => prev.filter((t) => !gone.has(t.id)))
  }, [])

  const reschedule = useCallback((id: string, due: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, due } : t)))
  }, [])

  const skip = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        const next = t.id === id ? nextOf(t, today()) : null
        return next ? { ...t, due: next.due, repeat: next.repeat } : t
      }),
    )
  }, [])

  return { tasks, toggle, add, update, remove, removeMany, reschedule, skip }
}

function useBackendTasks(): TaskApi {
  const [tasks, setTasks] = useState<Task[]>([])
  const resumed = useResumeCount()
  // Tasks ticked since the list last updated, so a quick double tap can't create the next occurrence twice.
  const pending = useRef(new Set<string>())

  useEffect(() => {
    const sub = client!.models.Task.observeQuery().subscribe({
      next: ({ items }) => {
        splashLoaded('tasks')
        setTasks(
          items.map((t) => ({
            id: t.id,
            title: t.title,
            due: t.due ?? null,
            done: t.done,
            doneAt: t.doneAt ?? undefined,
            note: t.note ?? undefined,
            source: t.source ?? undefined,
            description: t.description ?? undefined,
            notes: t.notes ?? undefined,
            priority: t.priority ?? 'normal',
            createdAt: t.createdAt,
            updatedAt: t.updatedAt,
            repeat: t.repeat ?? undefined,
            repeatFrom: t.repeatFrom ?? undefined,
            repeatOf: t.repeatOf ?? undefined,
          })),
        )
      },
      error: (err) => {
        splashLoaded('tasks')
        console.error('Task subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [resumed])

  useEffect(() => {
    pending.current.clear()
  }, [tasks])

  const toggle = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      if (!task || pending.current.has(id)) return
      pending.current.add(id)
      const done = !task.done
      // `null` clears doneAt; undefined would leave the stored value untouched.
      void client!.models.Task.update({ id, done, doneAt: done ? today() : null })
      if (done) {
        const next = nextOf(task, today())
        if (next) void client!.models.Task.create(occurrenceAfter(task, next))
      } else {
        const spawned = untouchedNext(tasks, id)
        if (spawned) void client!.models.Task.delete({ id: spawned.id })
      }
    },
    [tasks],
  )

  const add = useCallback(async (task: NewTask) => {
    const { data } = await client!.models.Task.create({
      title: task.title,
      due: dueFor(task.due, task.repeat, task.repeatFrom),
      description: task.description || null,
      priority: task.priority ?? 'normal',
      repeat: task.repeat || null,
      repeatFrom: task.repeat ? (task.repeatFrom ?? 'due') : null,
      source: task.source || null,
      done: false,
    })
    return data?.id ?? null
  }, [])

  const update = useCallback((id: string, patch: TaskPatch) => {
    void client!.models.Task.update({
      id,
      title: patch.title,
      due: dueFor(patch.due, patch.repeat, patch.repeatFrom),
      description: patch.description || null,
      notes: patch.notes || null,
      priority: patch.priority,
      repeat: patch.repeat,
      repeatFrom: patch.repeat ? patch.repeatFrom : null,
    })
  }, [])

  const remove = useCallback((id: string) => {
    void client!.models.Task.delete({ id })
  }, [])

  const removeMany = useCallback((ids: string[]) => {
    void Promise.all(ids.map((id) => client!.models.Task.delete({ id })))
  }, [])

  const reschedule = useCallback((id: string, due: string) => {
    void client!.models.Task.update({ id, due })
  }, [])

  const skip = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      const next = task && nextOf(task, today())
      if (next) void client!.models.Task.update({ id, due: next.due, repeat: next.repeat })
    },
    [tasks],
  )

  return { tasks, toggle, add, update, remove, removeMany, reschedule, skip }
}

export const useTasks = backendConfigured ? useBackendTasks : useLocalTasks
