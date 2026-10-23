import { useCallback, useEffect, useMemo, useState } from 'react'
import { mockBriefingHtml, mockBriefings } from '../data/mock'
import type { Briefing } from '../data/types'
import { backendConfigured, client } from './backend'
import { useResumeCount } from './resume'
import { newestFirst } from './briefings'

export type BriefingsApi = {
  /** Newest first. */
  briefings: Briefing[]
  /** False until the list has loaded from the backend (it may show a saved copy before then). */
  ready: boolean
  /** The briefing's HTML. Saved on the device, so briefings opened or prefetched once also work offline. */
  load: (briefing: Briefing) => Promise<string>
  markRead: (id: string) => void
  remove: (id: string) => void
}

// ---------- Saved copies, for offline reading ----------

// Pages are kept in Cache Storage under made-up URLs; the version changes when an agent replaces a briefing.
const CACHE = 'cc-briefings'
const LIST_KEY = 'cc-briefings'
const pageUrl = (b: Briefing) => `/__briefings/${encodeURIComponent(b.id)}?v=${encodeURIComponent(b.publishedAt)}`
const canCache = () => typeof caches !== 'undefined'

async function readSaved(b: Briefing): Promise<string | null> {
  if (!canCache()) return null
  try {
    const res = await (await caches.open(CACHE)).match(pageUrl(b))
    return res ? await res.text() : null
  } catch {
    return null
  }
}

async function save(b: Briefing, html: string): Promise<string> {
  if (canCache()) {
    try {
      await (await caches.open(CACHE)).put(pageUrl(b), new Response(html, { headers: { 'content-type': 'text/html' } }))
    } catch {
      // Storage full or blocked: still show it, just not offline.
    }
  }
  return html
}

/** Drops saved pages for briefings that were deleted or replaced. */
async function prune(keep: Briefing[]) {
  if (!canCache()) return
  try {
    const cache = await caches.open(CACHE)
    const wanted = new Set(keep.map((b) => new URL(pageUrl(b), location.origin).href))
    for (const req of await cache.keys()) if (!wanted.has(req.url)) await cache.delete(req)
  } catch {
    // Nothing to tidy.
  }
}

/** One request per page however many places ask for it. */
const pages = new Map<string, Promise<string>>()

function loadPage(b: Briefing, fetchHtml: (id: string) => Promise<string>): Promise<string> {
  const key = pageUrl(b)
  let page = pages.get(key)
  if (!page) {
    page = readSaved(b).then((saved) => saved ?? fetchHtml(b.id).then((html) => save(b, html)))
    page.catch(() => pages.delete(key))
    pages.set(key, page)
  }
  return page
}

function readList(): Briefing[] {
  try {
    const saved = JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]') as Briefing[]
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function writeList(list: Briefing[]) {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list))
  } catch {
    // The list just won't show offline.
  }
}

// ---------- Hooks ----------

function useLocalBriefings(): BriefingsApi {
  const [items, setItems] = useState<Briefing[]>(() => mockBriefings(new Date()))
  const load = useCallback(async (b: Briefing) => mockBriefingHtml(b.id), [])
  const markRead = useCallback(
    (id: string) => setItems((prev) => prev.map((b) => (b.id === id ? { ...b, readAt: new Date().toISOString() } : b))),
    [],
  )
  const remove = useCallback((id: string) => setItems((prev) => prev.filter((b) => b.id !== id)), [])
  const briefings = useMemo(() => [...items].sort(newestFirst), [items])
  return { briefings, ready: true, load, markRead, remove }
}

async function fetchHtml(id: string): Promise<string> {
  const { data, errors } = await client!.models.BriefingBody.get({ id })
  if (errors?.length) throw new Error(errors[0].message)
  if (!data) throw new Error('This briefing is no longer available.')
  return data.html
}

function useBackendBriefings(): BriefingsApi {
  const [items, setItems] = useState<Briefing[]>(readList)
  const [ready, setReady] = useState(false)
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Briefing.observeQuery().subscribe({
      next: ({ items, isSynced }) => {
        // Partial pages would briefly hide saved items, so wait for the full list.
        if (!isSynced) return
        const list = items
          .map((b) => ({
            id: b.id,
            title: b.title,
            source: b.source,
            publishedAt: b.publishedAt,
            readAt: b.readAt ?? undefined,
            category: b.category ?? undefined,
          }))
          .sort(newestFirst)
        setItems(list)
        setReady(true)
        writeList(list)
      },
      error: (err) => console.error('Briefing subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [resumed])

  // Save every page in the background so the kept briefings can be read offline (about 50 KB each).
  useEffect(() => {
    if (!ready) return
    let stopped = false
    void (async () => {
      for (const b of items) {
        if (stopped) return
        await loadPage(b, fetchHtml).catch(() => undefined)
      }
      await prune(items)
    })()
    return () => {
      stopped = true
    }
  }, [items, ready])

  const load = useCallback((b: Briefing) => loadPage(b, fetchHtml), [])

  const markRead = useCallback((id: string) => {
    const readAt = new Date().toISOString()
    setItems((prev) => prev.map((b) => (b.id === id ? { ...b, readAt } : b)))
    void client!.models.Briefing.update({ id, readAt })
  }, [])

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((b) => b.id !== id))
    void client!.models.BriefingBody.delete({ id }).then(() => client!.models.Briefing.delete({ id }))
  }, [])

  return { briefings: items, ready, load, markRead, remove }
}

/** HTML briefings published by agents, newest first. Demo briefings without a backend. */
export const useBriefings = backendConfigured ? useBackendBriefings : useLocalBriefings
