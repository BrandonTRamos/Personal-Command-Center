import type { Briefing } from '../data/types'
import type { PendingRead } from './briefingSync'

const CACHE = 'cc-briefings',
  LIST_KEY = 'cc-briefings',
  READS_KEY = 'cc-briefings-reads'
const pageUrl = (b: Briefing) => `/__briefings/${encodeURIComponent(b.id)}?v=${encodeURIComponent(b.publishedAt)}`
const canCache = () => typeof caches !== 'undefined'
const pages = new Map<string, Promise<string>>()
let generation = 0,
  active = false,
  storageWork: Promise<unknown> = Promise.resolve()

function withStorage<T>(work: () => Promise<T>): Promise<T> {
  const next = storageWork.then(work)
  storageWork = next.catch(() => undefined)
  return next
}

export const briefingSession = () => generation
export const isBriefingSession = (session: number) => active && session === generation
export const resumeBriefingCache = () => {
  active = true
}
const assertSession = (session: number) => {
  if (!isBriefingSession(session)) throw new Error('Session ended. Sign in to open this briefing.')
}

export function clearBriefingCache(): Promise<void> {
  active = false
  generation += 1
  pages.clear()
  try {
    localStorage.removeItem(LIST_KEY)
    localStorage.removeItem(READS_KEY)
  } catch {}
  return withStorage(async () => {
    try {
      if (canCache()) await caches.delete(CACHE)
    } catch {}
  })
}

export function readBriefingList(): Briefing[] {
  if (!active) return []
  try {
    const saved = JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]') as Briefing[]
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function writeBriefingList(list: Briefing[], session: number) {
  if (isBriefingSession(session))
    try {
      localStorage.setItem(LIST_KEY, JSON.stringify(list))
    } catch {}
}

export function readPendingReads(): Record<string, PendingRead> {
  if (!active) return {}
  try {
    const saved = JSON.parse(localStorage.getItem(READS_KEY) ?? '{}') as Record<string, PendingRead>
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  } catch {
    return {}
  }
}

export function writePendingReads(reads: Record<string, PendingRead>, session: number) {
  if (!isBriefingSession(session)) return
  try {
    if (Object.keys(reads).length) localStorage.setItem(READS_KEY, JSON.stringify(reads))
    else localStorage.removeItem(READS_KEY)
  } catch {}
}

const readSaved = (b: Briefing, session: number) =>
  withStorage(async () => {
    assertSession(session)
    if (!canCache()) return null
    try {
      const res = await (await caches.open(CACHE)).match(pageUrl(b))
      return res ? await res.text() : null
    } catch {
      return null
    }
  })

const save = (b: Briefing, html: string, session: number) =>
  withStorage(async () => {
    assertSession(session)
    if (!canCache()) return
    try {
      const cache = await caches.open(CACHE)
      if (isBriefingSession(session))
        await cache.put(pageUrl(b), new Response(html, { headers: { 'content-type': 'text/html' } }))
    } catch {}
  })

export function loadBriefingPage(
  b: Briefing,
  fetchHtml: (id: string) => Promise<string>,
  session = generation,
): Promise<string> {
  if (!isBriefingSession(session)) return Promise.reject(new Error('Session ended. Sign in to open this briefing.'))
  const key = pageUrl(b)
  let page = pages.get(key)
  if (!page) {
    page = (async () => {
      const saved = await readSaved(b, session)
      assertSession(session)
      if (saved !== null) return saved
      const html = await fetchHtml(b.id)
      assertSession(session)
      await save(b, html, session)
      assertSession(session)
      return html
    })()
    pages.set(key, page)
    void page.catch(() => {
      if (pages.get(key) === page) pages.delete(key)
    })
  }
  return page
}

export const pruneBriefingCache = (keep: Briefing[], session: number): Promise<void> =>
  withStorage(async () => {
    if (!canCache() || !isBriefingSession(session)) return
    try {
      const cache = await caches.open(CACHE)
      const wanted = new Set(keep.map((b) => new URL(pageUrl(b), location.origin).href))
      for (const request of await cache.keys()) {
        if (!isBriefingSession(session)) return
        if (!wanted.has(request.url)) await cache.delete(request)
      }
    } catch {}
  })
