// How the Briefings list is kept current. Pure (no React or AWS imports) so it can be tested; useBriefings wires it to
// the data API.
//
// Live messages alone aren't enough: a message sent while the connection was down is never re-sent, and nothing says
// one was missed. So the list is also read again (each time the app returns, and once a minute while it's showing),
// and each complete read replaces what the feed holds.
import type { FeedMessage } from './taskFeed'

type Row = { id: string; updatedAt?: string }
export type FeedLoad<T> = { seq: number; heard: FeedMessage<T>[] }

/** How often the list is read again while the app is showing. */
export const REFRESH_MS = 60_000

/**
 * A read can miss a change made a moment before it (the database's reads lag its writes slightly), so messages heard
 * this recently are applied over it again.
 */
export const RECENT_MS = 10_000

const FIRST_RETRY_MS = 2_000

/** How long to wait before trying again after `failures` failures in a row: 2 s, doubling, at most a minute. */
export const retryDelay = (failures: number) => Math.min(REFRESH_MS, FIRST_RETRY_MS * 2 ** Math.max(0, failures - 1))

export function briefingFeed<T extends Row>() {
  let rows: Map<string, T> | null = null
  let started = 0
  let applied = 0
  let recent: { at: number; message: FeedMessage<T> }[] = []
  const loading = new Set<FeedLoad<T>>()

  const apply = (to: Map<string, T>, { type, item }: FeedMessage<T>) => {
    if (type === 'delete') return void to.delete(item.id)
    const held = to.get(item.id)
    // A message can describe an older version than the one a read already returned.
    if (!held?.updatedAt || !item.updatedAt || item.updatedAt >= held.updatedAt) to.set(item.id, item)
  }

  return {
    /** A read of the whole list is starting. */
    loadStarted(now: number): FeedLoad<T> {
      recent = recent.filter((r) => now - r.at <= RECENT_MS)
      const load = { seq: ++started, heard: recent.map((r) => r.message) }
      loading.add(load)
      return load
    },
    /** The read's complete list. False when a later read has already been shown, so this one is ignored. */
    loaded(load: FeedLoad<T>, list: T[]): boolean {
      loading.delete(load)
      if (load.seq < applied) return false
      applied = load.seq
      const next = new Map(list.map((item) => [item.id, item]))
      for (const message of load.heard) apply(next, message)
      rows = next
      return true
    },
    /** The read failed: what the feed holds stays. True when no later read has started, so this is the one to retry. */
    loadFailed(load: FeedLoad<T>): boolean {
      loading.delete(load)
      return load.seq === started
    },
    message(message: FeedMessage<T>, now: number) {
      recent.push({ at: now, message })
      for (const load of loading) load.heard.push(message)
      if (rows) apply(rows, message)
    },
    /** The list, or null until the first complete read. */
    items: (): T[] | null => (rows ? [...rows.values()] : null),
  }
}
