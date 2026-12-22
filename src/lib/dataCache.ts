import { decisionKey, type DecisionCheck } from './decisionFeedback'

const PARTS = [
  'tasks',
  'brief',
  'decisions',
  'decisionCheck',
  'events',
  'eventLinks',
  'ec2',
  'awsCost',
  'amplifyApps',
  'notes',
  'noteFollowUps',
  'orders',
  'homeFacts',
  'vendors',
  'netWorthAccounts',
  'netWorthBalances',
  'fidelityLinks',
  'netWorthHoldings',
  'netWorthSettings',
] as const
export type CachedPart = (typeof PARTS)[number]

const VERSION = 2
const SAVE_DELAY_MS = 500
const keyOf = (part: CachedPart) => `cc-data-${part}`
type Saved<T> = { v: number; scope?: string; items: T[] }

let generation = 0,
  active = false,
  timer: ReturnType<typeof setTimeout> | undefined
const queued = new Map<CachedPart, () => void>()
const savedListeners = new Set<(part: CachedPart) => void>()

/** Calls `listener` each time a list has been saved on this device. Returns how to stop. */
export function onDataSaved(listener: (part: CachedPart) => void) {
  savedListeners.add(listener)
  return () => {
    savedListeners.delete(listener)
  }
}

export const dataSession = () => generation
export const isDataSession = (session: number) => active && session === generation
export const resumeDataCache = () => {
  active = true
}

export function clearDataCache() {
  active = false
  generation += 1
  queued.clear()
  clearTimeout(timer)
  timer = undefined
  for (const key of [...PARTS.map(keyOf), ...checkKeys()]) {
    try {
      localStorage.removeItem(key)
    } catch {}
  }
}

export const readCached = <T>(part: CachedPart, scope?: string): T[] | null => readSaved<T>(keyOf(part), scope)

function readSaved<T>(key: string, scope?: string): T[] | null {
  if (!active) return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const saved = JSON.parse(raw) as Saved<T>
    return saved?.v === VERSION && saved.scope === scope && Array.isArray(saved.items) ? saved.items : null
  } catch {
    return null
  }
}

const checkPrefix = keyOf('decisionCheck') + ':'
function checkKeys() {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(checkPrefix))
  } catch {
    return []
  }
}

export function readDecisionChecks() {
  if (!active) return []
  const checks = readCached<DecisionCheck>('decisionCheck') ?? []
  for (const key of checkKeys()) checks.push(...(readSaved<DecisionCheck>(key) ?? []))
  return checks
}

export function saveDecisionCheck(check: DecisionCheck, session: number) {
  if (!isDataSession(session)) return false
  const key = checkPrefix + decisionKey(check.question)
  try {
    const value = JSON.stringify({ v: VERSION, items: [check] })
    localStorage.setItem(key, value)
    return localStorage.getItem(key) === value
  } catch {
    return false
  }
}

export function clearDecisionCheck(question: DecisionCheck['question'], session: number) {
  if (!isDataSession(session)) return
  try {
    localStorage.removeItem(checkPrefix + decisionKey(question))
    const legacy = readCached<DecisionCheck>('decisionCheck')?.[0]?.question
    if (legacy && decisionKey(legacy) === decisionKey(question)) localStorage.removeItem(keyOf('decisionCheck'))
  } catch {}
}

export function flushDataCache() {
  clearTimeout(timer)
  timer = undefined
  const work = [...queued.values()]
  queued.clear()
  work.forEach((save) => save())
}

export function writeCached<T>(part: CachedPart, items: T[], session: number, scope?: string) {
  if (!isDataSession(session)) return
  queued.set(part, () => {
    if (!isDataSession(session)) return
    try {
      localStorage.setItem(keyOf(part), JSON.stringify({ v: VERSION, scope, items } satisfies Saved<T>))
    } catch {
      return
    }
    savedListeners.forEach((listener) => listener(part))
  })
  clearTimeout(timer)
  timer = setTimeout(flushDataCache, SAVE_DELAY_MS)
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushDataCache()
  })
}
