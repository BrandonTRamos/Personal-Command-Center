// Last-known copies of what Today shows (tasks, brief items, calendar events and merge choices), notes, orders, House's Home facts and Vendors, Net worth's Accounts, Balances, Fidelity links and newest Holdings per Account, and the AWS page, saved on the device so
// a cold start can show them straight away while the live queries load. Like briefingCache, saved copies belong to the
// signed-in session: signing out (or losing the session) deletes them and stops late writes from putting them back.

export type CachedPart = 'tasks' | 'brief' | 'decisions' | 'decisionCheck' | 'events' | 'eventLinks' | 'ec2' | 'awsCost' | 'amplifyApps' | 'notes' | 'noteFollowUps' | 'orders' | 'homeFacts' | 'vendors' | 'netWorthAccounts' | 'netWorthBalances' | 'fidelityLinks' | 'netWorthHoldings' | 'netWorthSettings'

const PARTS: CachedPart[] = ['tasks', 'brief', 'decisions', 'decisionCheck', 'events', 'eventLinks', 'ec2', 'awsCost', 'amplifyApps', 'notes', 'noteFollowUps', 'orders', 'homeFacts', 'vendors', 'netWorthAccounts', 'netWorthBalances', 'fidelityLinks', 'netWorthHoldings', 'netWorthSettings']
/** Bump when a saved shape changes, so an older copy is ignored rather than misread. */
const VERSION = 2
/** Live updates can come in bursts; save the latest list once things settle. */
const SAVE_DELAY_MS = 500

const keyOf = (part: CachedPart) => `cc-data-${part}`

type Saved<T> = { v: number; scope?: string; items: T[] }

let generation = 0
let active = false
const queued = new Map<CachedPart, () => void>()
let timer: ReturnType<typeof setTimeout> | undefined

export function dataSession() { return generation }
export function isDataSession(session: number) { return active && session === generation }
export function resumeDataCache() { active = true }

/** Deletes every saved copy and invalidates writes from the session that made them. */
export function clearDataCache() {
  active = false
  generation += 1
  queued.clear()
  clearTimeout(timer)
  timer = undefined
  for (const part of PARTS) {
    try {
      localStorage.removeItem(keyOf(part))
    } catch {
      // Storage may be unavailable; nothing was saved then either.
    }
  }
}

/**
 * The saved list for `part`, or null when there is none (never saved, signed out, an older format, or saved for
 * another `scope`, such as yesterday's brief).
 */
export function readCached<T>(part: CachedPart, scope?: string): T[] | null {
  if (!active) return null
  try {
    const raw = localStorage.getItem(keyOf(part))
    if (!raw) return null
    const saved = JSON.parse(raw) as Saved<T>
    if (saved?.v !== VERSION || saved.scope !== scope || !Array.isArray(saved.items)) return null
    return saved.items
  } catch {
    return null
  }
}

/** Saves all queued lists now. */
export function flushDataCache() {
  clearTimeout(timer)
  timer = undefined
  const work = [...queued.values()]
  queued.clear()
  work.forEach((save) => save())
}

/** Saves `items` as the copy of `part` shortly (the latest call wins), if `session` is still the signed-in one. */
export function writeCached<T>(part: CachedPart, items: T[], session: number, scope?: string) {
  if (!isDataSession(session)) return
  queued.set(part, () => {
    if (!isDataSession(session)) return
    const saved: Saved<T> = { v: VERSION, scope, items }
    try {
      localStorage.setItem(keyOf(part), JSON.stringify(saved))
    } catch {
      // Storage full or blocked: the next launch just waits for the network.
    }
  })
  clearTimeout(timer)
  timer = setTimeout(flushDataCache, SAVE_DELAY_MS)
}

// iOS may suspend or close a home-screen app as soon as it's hidden, so don't leave a save waiting.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushDataCache()
  })
}
