// The Task table in memory, for the series and repair tests. No AWS imports.
import type { Task } from '../../../src/data/types'
import { decide } from './decide'
import { continueAfterDelete, createNext, undoNext, type SeriesStore } from './series'

export const TODAY = '2026-11-15'

/** The Task table in memory. Each write gets a later timestamp, as AppSync's updatedAt would. */
export function table(...tasks: Task[]) {
  const rows = new Map(tasks.map(t => [t.id, t]))
  let clock = 0
  let ids = 0
  /** Stream records of the rows `store.remove` deleted (an Undo taking back an occurrence), for `handle`. */
  const removals: (readonly [Task, null])[] = []
  const stamp = () => `2026-11-15T12:00:${String(++clock).padStart(2, '0')}.000Z`
  const store: SeriesStore = {
    get: async id => rows.get(id) ?? null,
    occurrencesOf: async id => [...rows.values()].filter(t => t.repeatOf === id),
    create: async fields => {
      const at = stamp()
      const id = (fields as { id?: string }).id ?? `next-${++ids}`
      // Like AppSync's create, which refuses an id that's already taken.
      if (rows.has(id)) throw new Error(`Create failed: ${id} already exists`)
      rows.set(id, { ...fields, id, done: false, createdAt: at, updatedAt: at } as Task)
      return id
    },
    update: async (id, patch) => {
      const row = rows.get(id)
      if (row) rows.set(id, { ...row, nextId: patch.nextId ?? undefined, updatedAt: stamp() })
    },
    remove: async id => {
      const row = rows.get(id)
      rows.delete(id)
      if (row) removals.push([row, null])
    },
  }
  /** What the app does: flip done (and doneAt) only. Returns the stream record's before and after images. */
  const toggle = (id: string) => {
    const before = rows.get(id)!
    const after = { ...before, done: !before.done, doneAt: before.done ? undefined : TODAY, updatedAt: stamp() }
    rows.set(id, after)
    return [before, after] as const
  }
  /** What the app does when you delete a task. Returns the stream record. */
  const del = (id: string) => {
    const before = rows.get(id)!
    rows.delete(id)
    return [before, null] as const
  }
  /** What the task-repeat function does with one stream record. */
  const handle = async ([before, after]: readonly [Task, Task | null]) => {
    const action = decide(before, after)
    if (action?.kind === 'next') await createNext(store, action.task, TODAY)
    if (action?.kind === 'undo') await undoNext(store, action.task)
    if (action?.kind === 'deleted') await continueAfterDelete(store, action.task, TODAY)
  }
  return { rows, store, toggle, del, handle, removals }
}
