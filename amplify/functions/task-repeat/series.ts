// Making and taking back a repeating task's next occurrence. The data calls come in through `SeriesStore`, so the
// whole sequence (including stream records that arrive with stale images) is tested on its own (series.test.ts).
import type { Task } from '../../../src/data/types'
import { nextOf, occurrenceAfter } from '../../../src/lib/tasks'

export type SeriesStore = {
  get: (id: string) => Promise<Task | null>
  /** Every task whose `repeatOf` is this id. */
  occurrencesOf: (id: string) => Promise<Task[]>
  /** Returns the new task's id. Throws when it fails, so the stream retries the record. */
  create: (task: ReturnType<typeof occurrenceAfter>) => Promise<string>
  update: (id: string, patch: { nextId: string | null }) => Promise<void>
  remove: (id: string) => Promise<void>
}

/** `today` is the app's day (YYYY-MM-DD), used when the completion has no `doneAt`. */
export async function createNext(store: SeriesStore, task: Task, today: string) {
  // Already has its next one. A recorded one that has since been deleted doesn't count, or the series would end.
  if (task.nextId && (await store.get(task.nextId))) return
  // Older app versions create the next occurrence themselves; adopt theirs rather than add a second.
  let nextId = (await store.occurrencesOf(task.id))[0]?.id
  if (!nextId) {
    const next = nextOf(task, task.doneAt ?? today)
    // The series has ended (its count or end date).
    if (!next) return
    nextId = await store.create(occurrenceAfter(task, next))
    console.log(`Next "${task.title}" on ${next.due}`)
  }
  await store.update(task.id, { nextId })
}

export async function undoNext(store: SeriesStore, task: Task) {
  // The stream image can be older than the occurrence: an Undo saved before the completion was handled has no
  // nextId, though one has been recorded since. So read the task as it is now, and look for occurrences too.
  const current = await store.get(task.id)
  const nextId = current?.nextId ?? task.nextId
  const candidates = new Map((await store.occurrencesOf(task.id)).map(t => [t.id, t]))
  if (nextId && !candidates.has(nextId)) {
    const recorded = await store.get(nextId)
    if (recorded) candidates.set(nextId, recorded)
  }
  let removed = false
  for (const t of candidates.values()) {
    // Only if it hasn't been touched since it was made: an edited or completed occurrence stays.
    if (!t.done && t.createdAt === t.updatedAt) {
      await store.remove(t.id)
      removed = true
    }
  }
  if (current && (current.nextId || task.nextId || removed)) await store.update(task.id, { nextId: null })
}
