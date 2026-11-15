// The daily safety net for repeating tasks (run first by the cleanup function). The task-repeat function makes the next
// occurrence from the Task table's stream, but a batch that keeps failing (an outage, throttled writes) is retried
// three times and then dropped, leaving a completed task with no next occurrence and the series stopped. This finds
// those completions and makes their next occurrence with the same `createNext` the stream uses. No AWS imports, so
// it's tested on its own (repair.test.ts).
import type { Task } from '../../../src/data/types'
import { createNext, undoNext, type SeriesStore } from './series'

/**
 * The first day every completion was handled by the server. Repeating tasks launched on 2026-10-22 with the app
 * making each next occurrence itself and recording no nextId; task-repeat took over later that day (and records
 * nextId). A completion from before then has no nextId by design, and its app-made next occurrence may since have
 * been completed and deleted while the series carried on, so a repair could add a second open one. `doneAt` is a
 * day, so the whole of Oct 22 is left out.
 */
export const SERVER_REPEATS_SINCE = '2026-10-23'

const completedOn = (task: Task) => task.doneAt ?? task.updatedAt?.slice(0, 10)

/**
 * A completed ordinary repeating task that never recorded a next occurrence. Left alone:
 * - one whose recorded next occurrence was later deleted: the series may well carry on past it (a completed next
 *   occurrence deleted from the list leaves its own next one open), so a new one could be a second open copy;
 * - home maintenance, which has its own retry path (`maintenanceError` and Retry in House);
 * - completions from before the server made next occurrences (`SERVER_REPEATS_SINCE`).
 */
export function needsRepair(task: Task) {
  if (!task.done || !task.repeat || task.maintenanceId || task.nextId) return false
  const day = completedOn(task)
  return !!day && day >= SERVER_REPEATS_SINCE
}

/**
 * Makes the missing next occurrences among `tasks`, with the same `createNext` as the stream: it adopts one that was
 * made but never recorded, makes none for a series whose count or end date is used up, and uses the same id as the
 * stream, so the two can't both make one. Safe to run again. One task failing doesn't stop the rest. `today` is the
 * app's day, for a completion without `doneAt`.
 */
export async function repairSeries(store: SeriesStore, tasks: Task[], today: string) {
  const result = { created: 0, adopted: 0, failed: 0 }
  for (const task of tasks) {
    if (!needsRepair(task)) continue
    try {
      // Read it again: it may have been unchecked (or repaired by the stream) since the list was made.
      const current = await store.get(task.id)
      if (!current || !needsRepair(current)) continue
      const outcome = await createNext(store, current, today)
      if (outcome !== 'created' && outcome !== 'adopted') continue
      // Unchecked while the occurrence was being made, after the stream's Undo had already looked: take it back, as
      // that Undo would have.
      const after = await store.get(task.id)
      if (after && !after.done) {
        await undoNext(store, after)
        continue
      }
      result[outcome]++
    } catch (error) {
      result.failed++
      console.error(`Couldn't repair the series of "${task.title}" (${task.id})`, error)
    }
  }
  return result
}
