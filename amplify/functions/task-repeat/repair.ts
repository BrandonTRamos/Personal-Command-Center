// The daily safety net for repeating tasks (run by the cleanup function). The task-repeat function makes the next
// occurrence from the Task table's stream, but a batch that keeps failing (an outage, throttled writes) is retried
// three times and then dropped, leaving a completed task with no next occurrence and the series stopped. This finds
// those completions and makes their next occurrence with the same `createNext` the stream uses. No AWS imports, so
// it's tested on its own (repair.test.ts).
import type { Task } from '../../../src/data/types'
import { createNext, type SeriesStore } from './series'

const MINUTE_MS = 60_000
/** A task changed this recently may still be in the stream's hands (its retries take a few minutes at most); the next
 * daily run picks it up if not. Short, so a repair lands within about a day of the completion. */
const SETTLE_MS = 15 * MINUTE_MS
/** How far back completions are checked. A few missed daily runs still get caught, while very old completions (from
 * before the server made next occurrences) are left as they are. */
export const REPAIR_WINDOW_DAYS = 7

/**
 * A completed ordinary repeating task that never recorded a next occurrence, last changed (usually: completed)
 * between a week and a quarter of an hour ago. One whose recorded next occurrence was deleted is left alone: deleting
 * the open occurrence is how a series is stopped. Home maintenance has its own retry path (`maintenanceError` and
 * Retry in House).
 */
export function needsRepair(task: Task, now: Date) {
  if (!task.done || !task.repeat || task.maintenanceId || task.nextId || !task.updatedAt) return false
  const at = Date.parse(task.updatedAt)
  return at <= now.getTime() - SETTLE_MS && at >= now.getTime() - REPAIR_WINDOW_DAYS * 24 * 60 * MINUTE_MS
}

/**
 * Makes the missing next occurrences among `tasks` (adopting one that was made but never recorded; a series whose
 * count or end date is used up gets none). Safe to run again: a repaired task records its next one. One task failing
 * doesn't stop the rest. `today` is the app's day, for a completion without `doneAt`.
 */
export async function repairSeries(store: SeriesStore, tasks: Task[], now: Date, today: string) {
  const result = { created: 0, adopted: 0, failed: 0 }
  for (const task of tasks) {
    if (!needsRepair(task, now)) continue
    try {
      // Read it again: it may have been unchecked (or repaired by the stream) since the list was made.
      const current = await store.get(task.id)
      if (!current || !needsRepair(current, now)) continue
      const outcome = await createNext(store, current, today)
      if (outcome === 'created') result.created++
      if (outcome === 'adopted') result.adopted++
    } catch (error) {
      result.failed++
      console.error(`Couldn't repair the series of "${task.title}" (${task.id})`, error)
    }
  }
  return result
}
