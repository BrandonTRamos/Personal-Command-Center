// Making and taking back a repeating task's next occurrence. The data calls come in through `SeriesStore`, so the
// whole sequence (including stream records that arrive with stale images) is tested on its own (series.test.ts).
import { createHash } from 'node:crypto'
import type { Task } from '../../../src/data/types'
import { nextOf, occurrenceAfter, replacementAfterDelete } from '../../../src/lib/tasks'

export type SeriesStore = {
  get: (id: string) => Promise<Task | null>
  /** Every task whose `repeatOf` is this id. */
  occurrencesOf: (id: string) => Promise<Task[]>
  /** Creates the task under its given id. Throws when it fails (including when the id is already taken), so the
   * stream retries the record. */
  create: (task: Omit<ReturnType<typeof occurrenceAfter>, 'repeatOf'> & { id: string; repeatOf?: string }) => Promise<string>
  update: (id: string, patch: { nextId: string | null }) => Promise<void>
  remove: (id: string) => Promise<void>
}

/**
 * The id a task's next occurrence is always created under. The stream handler and the daily repair can both make it
 * at the same moment; with one id, the second create is refused and adopts the first. Fixed width, so it doesn't
 * grow along a series.
 */
export function nextOccurrenceId(taskId: string) {
  return `next-${createHash('sha256').update(`next:${taskId}`).digest('hex').slice(0, 32)}`
}

/** What `createNext` did: the next one was already recorded, an unrecorded one was adopted, one was made, or the
 * series has ended. */
export type NextOutcome = 'exists' | 'adopted' | 'created' | 'ended'

/** `today` is the app's day (YYYY-MM-DD), used when the completion has no `doneAt`. */
export async function createNext(store: SeriesStore, task: Task, today: string): Promise<NextOutcome> {
  // Already has its next one. A recorded one that has since been deleted doesn't count, or the series would end.
  if (task.nextId && (await store.get(task.nextId))) return 'exists'
  // Older app versions create the next occurrence themselves (and a failed run can make one without recording it);
  // adopt it rather than add a second.
  let nextId = (await store.occurrencesOf(task.id))[0]?.id
  let outcome: NextOutcome = 'adopted'
  if (!nextId) {
    const next = nextOf(task, task.doneAt ?? today)
    // The series has ended (its count or end date).
    if (!next) return 'ended'
    nextId = nextOccurrenceId(task.id)
    try {
      await store.create({ ...occurrenceAfter(task, next), id: nextId })
      outcome = 'created'
      console.log(`Next "${task.title}" on ${next.due}`)
    } catch (error) {
      // Made a moment ago by the other caller (the stream or the repair): use theirs.
      if ((await store.get(nextId))?.repeatOf !== task.id) throw error
    }
  }
  await store.update(task.id, { nextId })
  return outcome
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


/**
 * After an open occurrence was deleted (`task`, its last saved state): the next one after it is made, so the series
 * carries on, and the completed occurrence before it (if any) records it as its next. Left alone when:
 * - the occurrence exists again (re-made under the same id by a later completion), or
 * - the completed one before it no longer points at it, or isn't completed: then an Undo took it back, not you.
 * Safe to run again: the replacement has a fixed id per deleted occurrence.
 */
export async function continueAfterDelete(store: SeriesStore, task: Task, today: string): Promise<NextOutcome> {
  if (await store.get(task.id)) return 'exists'
  const id = nextOccurrenceId(task.id)
  const before = task.repeatOf ? await store.get(task.repeatOf) : null
  if (before && !(before.done && (before.nextId === task.id || before.nextId === id))) return 'exists'
  let outcome: NextOutcome = 'exists'
  if (!(await store.get(id))) {
    const next = replacementAfterDelete(task, today)
    if (!next) return 'ended'
    try {
      await store.create({ ...next, id })
      outcome = 'created'
      console.log(`"${task.title}" deleted; next on ${next.due}`)
    } catch (error) {
      // Made a moment ago by a retry of this record: fine.
      if (!(await store.get(id))) throw error
    }
  }
  if (before && before.nextId !== id) await store.update(before.id, { nextId: id })
  return outcome
}
