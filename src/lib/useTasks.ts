import { useCallback, useEffect, useState } from 'react'
import { mockTasks } from '../data/mock'
import type { NewTask, Task, TaskPatch } from '../data/types'
import { backendConfigured, client } from './backend'
import { useResumeCount } from './resume'
import { startOfDay, toISODate } from './dates'

export type TaskApi = {
  tasks: Task[]
  toggle: (id: string) => void
  add: (task: NewTask) => void
  update: (id: string, patch: TaskPatch) => void
  remove: (id: string) => void
  removeMany: (ids: string[]) => void
  /** Move a task to another due date (`YYYY-MM-DD`). */
  reschedule: (id: string, due: string) => void
}

const today = () => toISODate(startOfDay(new Date()))

function useLocalTasks(): TaskApi {
  const [tasks, setTasks] = useState<Task[]>(() => mockTasks(new Date()))

  const toggle = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id !== id
          ? t
          : t.done
            ? { ...t, done: false, doneAt: undefined }
            : { ...t, done: true, doneAt: today() },
      ),
    )
  }, [])

  const add = useCallback((task: NewTask) => {
    setTasks((prev) => [
      ...prev,
      { id: crypto.randomUUID(), done: false, priority: 'normal', createdAt: new Date().toISOString(), ...task },
    ])
  }, [])

  const update = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id !== id
          ? t
          : {
              ...t,
              title: patch.title,
              due: patch.due,
              description: patch.description || undefined,
              notes: patch.notes || undefined,
              priority: patch.priority,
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

  return { tasks, toggle, add, update, remove, removeMany, reschedule }
}

function useBackendTasks(): TaskApi {
  const [tasks, setTasks] = useState<Task[]>([])
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Task.observeQuery().subscribe({
      next: ({ items }) =>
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
          })),
        ),
      error: (err) => console.error('Task subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [resumed])

  const toggle = useCallback(
    (id: string) => {
      const task = tasks.find((t) => t.id === id)
      if (!task) return
      const done = !task.done
      // `null` clears doneAt; undefined would leave the stored value untouched.
      void client!.models.Task.update({ id, done, doneAt: done ? today() : null })
    },
    [tasks],
  )

  const add = useCallback((task: NewTask) => {
    void client!.models.Task.create({
      title: task.title,
      due: task.due,
      description: task.description || null,
      priority: task.priority ?? 'normal',
      done: false,
    })
  }, [])

  const update = useCallback((id: string, patch: TaskPatch) => {
    void client!.models.Task.update({
      id,
      title: patch.title,
      due: patch.due,
      description: patch.description || null,
      notes: patch.notes || null,
      priority: patch.priority,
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

  return { tasks, toggle, add, update, remove, removeMany, reschedule }
}

export const useTasks = backendConfigured ? useBackendTasks : useLocalTasks
