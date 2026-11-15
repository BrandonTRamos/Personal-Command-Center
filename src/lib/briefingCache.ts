import type { Briefing } from '../data/types'
import type { PendingRead } from './briefingSync'

const CACHE = 'cc-briefings'
const LIST_KEY = 'cc-briefings'
const READS_KEY = 'cc-briefings-reads'
const pageUrl = (b: Briefing) => `/__briefings/${encodeURIComponent(b.id)}?v=${encodeURIComponent(b.publishedAt)}`
const canCache = () => typeof caches !== 'undefined'
const pages = new Map<string, Promise<string>>()
let generation = 0
let active = false
let storageWork: Promise<unknown> = Promise.resolve()

/** A deletion waits for earlier writes; later work waits for the deletion. */
function withStorage<T>(work: () => Promise<T>): Promise<T> {
  const next = storageWork.then(work)
  storageWork = next.catch(() => undefined)
  return next
}

export function briefingSession() { return generation }
export function isBriefingSession(session: number) { return active && session === generation }
export function resumeBriefingCache() { active = true }

function assertSession(session: number) {
  if (!isBriefingSession(session)) throw new Error('Session ended. Sign in to open this briefing.')
}

/** Invalidates callbacks immediately, before any asynchronous browser storage operation. */
export function clearBriefingCache(): Promise<void> {
  active = false
  generation += 1
  pages.clear()
  try {
    localStorage.removeItem(LIST_KEY)
    localStorage.removeItem(READS_KEY)
  } catch {
    // Storage may be unavailable; the in-memory session is still invalidated.
  }
  return withStorage(async () => {
    try {
      if (canCache()) await caches.delete(CACHE)
    } catch {
      // Private browsing or blocked storage can reject Cache Storage operations.
    }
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
  if (!isBriefingSession(session)) return
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list))
  } catch {
    // The list just won't show offline.
  }
}

/** Reads made on this device that the server hasn't recorded yet (sent again on the next start). */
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
  } catch {
    // They'll still be sent while the app stays open.
  }
}

async function readSaved(b: Briefing, session: number): Promise<string | null> {
  return withStorage(async () => {
    assertSession(session)
    if (!canCache()) return null
    try {
      const response = await (await caches.open(CACHE)).match(pageUrl(b))
      return response ? await response.text() : null
    } catch {
      return null
    }
  })
}

async function save(b: Briefing, html: string, session: number): Promise<void> {
  await withStorage(async () => {
    assertSession(session)
    if (!canCache()) return
    try {
      const cache = await caches.open(CACHE)
      if (!isBriefingSession(session)) return
      await cache.put(pageUrl(b), new Response(html, { headers: { 'content-type': 'text/html' } }))
    } catch {
      // Storage full or blocked: still show it during this session.
    }
  })
}

/** One request per page within the current authenticated session. */
export function loadBriefingPage(b: Briefing, fetchHtml: (id: string) => Promise<string>, session = generation): Promise<string> {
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
    void page.catch(() => { if (pages.get(key) === page) pages.delete(key) })
  }
  return page
}

/** Drops saved pages for briefings that were deleted or replaced. */
export function pruneBriefingCache(keep: Briefing[], session: number): Promise<void> {
  return withStorage(async () => {
    if (!canCache() || !isBriefingSession(session)) return
    try {
      const cache = await caches.open(CACHE)
      const wanted = new Set(keep.map((b) => new URL(pageUrl(b), location.origin).href))
      for (const request of await cache.keys()) {
        if (!isBriefingSession(session)) return
        if (!wanted.has(request.url)) await cache.delete(request)
      }
    } catch {
      // Nothing to tidy.
    }
  })
}
