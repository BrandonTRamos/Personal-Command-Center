// Which tasks the app keeps live, and how the live list is put together. Pure (no React or AWS imports) so it can be
// tested; useTasks wires it to the data API.
import type { Task } from '../data/types'
import { addDays, startOfDay, toISODate } from './dates'

/** Completed tasks stay in the live list this many days after their completion date; older ones load on request. */
export const RECENT_DONE_DAYS = 30

/** The first completion date (`YYYY-MM-DD`) still counted as recent. */
export const recentCutoff = (now: Date) => toISODate(addDays(startOfDay(now), -RECENT_DONE_DAYS))

/**
 * The server-side filter for the live list: open tasks, tasks completed since `cutoff`, and every maintenance row
 * (House shows their whole history). Completed tasks without a completion date count as old.
 */
export const liveTaskFilter = (cutoff: string) => ({
  or: [{ done: { eq: false } }, { doneAt: { ge: cutoff } }, { maintenanceId: { attributeExists: true } }],
})

/** The filter for the one-off load of every completed task (the Completed tab). */
export const completedTaskFilter = { done: { eq: true } }

/** Whether a task belongs to the live list (the part saved on the device for a quick start). */
export const inLiveWindow = (t: Pick<Task, 'done' | 'doneAt' | 'maintenanceId'>, cutoff: string) =>
  !t.done || !!t.maintenanceId || (!!t.doneAt && t.doneAt >= cutoff)

export type FeedMessage<T> = { type: 'create' | 'update' | 'delete'; item: T }

/**
 * One live list: the filtered list's pages, then subscription messages, plus older rows loaded later.
 *
 * Unlike observeQuery, a message about a row not in the list adds it (an old completed task the user reopened) rather
 * than being dropped, so the subscriptions don't need the list's filter. Messages that arrive while the list is still
 * loading wait until it's complete and then win over it, as observeQuery does. Older rows never replace a row the
 * feed already has, and never bring back one it saw deleted.
 */
export function taskFeed<T extends { id: string }>() {
  const rows = new Map<string, T>()
  const gone = new Set<string>()
  let queue: FeedMessage<T>[] | null = []

  const apply = ({ type, item }: FeedMessage<T>) => {
    if (type === 'delete') {
      rows.delete(item.id)
      gone.add(item.id)
    } else {
      rows.set(item.id, item)
      gone.delete(item.id)
    }
  }

  return {
    /** A page of the filtered list; `last` when there are no more. */
    listed(page: T[], last: boolean) {
      for (const item of page) rows.set(item.id, item)
      if (last && queue) {
        queue.forEach(apply)
        queue = null
      }
    },
    message(m: FeedMessage<T>) {
      if (queue) queue.push(m)
      else apply(m)
    },
    /** Rows from a later, wider load. */
    older(page: T[]) {
      for (const item of page) if (!rows.has(item.id) && !gone.has(item.id)) rows.set(item.id, item)
    },
    /** True once the filtered list is complete. */
    get synced() {
      return queue === null
    },
    items: () => [...rows.values()],
  }
}
