import { useCallback, useEffect, useMemo, useState } from 'react'
import { mockBriefingHtml, mockBriefings } from '../data/mock'
import type { Briefing } from '../data/types'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { newestFirst } from './briefings'
import { briefingSession, isBriefingSession, loadBriefingPage, pruneBriefingCache, readBriefingList, writeBriefingList } from './briefingCache'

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
  const [items, setItems] = useState<Briefing[]>(readBriefingList)
  const [session] = useState(briefingSession)
  const [ready, setReady] = useState(false)
  const resumed = useResumeCount()

  useEffect(() => {
    let stopped = false
    const sub = client!.models.Briefing.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        // Partial pages would briefly hide saved items, so wait for the full list.
        if (stopped || !isSynced || !isBriefingSession(session)) return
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
        writeBriefingList(list, session)
      },
      error: (err) => console.error('Briefing subscription failed', err),
    })
    return () => {
      stopped = true
      sub.unsubscribe()
    }
  }, [resumed, session])

  // Save every page in the background so the kept briefings can be read offline (about 50 KB each).
  useEffect(() => {
    if (!ready) return
    let stopped = false
    void (async () => {
      for (const b of items) {
        if (stopped || !isBriefingSession(session)) return
        await loadBriefingPage(b, fetchHtml, session).catch(() => undefined)
      }
      if (!stopped) await pruneBriefingCache(items, session)
    })()
    return () => {
      stopped = true
    }
  }, [items, ready, session])

  const load = useCallback((b: Briefing) => loadBriefingPage(b, fetchHtml, session), [session])

  const markRead = useCallback((id: string) => {
    if (!isBriefingSession(session)) return
    const readAt = new Date().toISOString()
    setItems((prev) => prev.map((b) => (b.id === id ? { ...b, readAt } : b)))
    void client!.models.Briefing.update({ id, readAt })
  }, [session])

  const remove = useCallback((id: string) => {
    if (!isBriefingSession(session)) return
    setItems((prev) => prev.filter((b) => b.id !== id))
    void client!.models.BriefingBody.delete({ id }).then(() => client!.models.Briefing.delete({ id }))
  }, [session])

  return { briefings: items, ready, load, markRead, remove }
}

/** HTML briefings published by agents, newest first. Demo briefings without a backend. */
export const useBriefings = backendConfigured ? useBackendBriefings : useLocalBriefings
