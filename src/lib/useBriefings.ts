import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { mockBriefingHtml, mockBriefings } from '../data/mock'
import type { Briefing } from '../data/types'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { newestFirst } from './briefings'
import type { BriefingPreview } from './briefingPreview'
import { useBriefingPreviews } from './useBriefingPreviews'
import {
  briefingSession, isBriefingSession, loadBriefingPage, pruneBriefingCache,
  readBriefingList, readPendingReads, writeBriefingList, writePendingReads,
} from './briefingCache'
import {
  briefingSync, briefingsToSave, emptyBriefingsText, deleteFailed, deleteSaved, deleteStarted,
  readFailed, readAllLocally, readLocally, readRecorded, readsToSave, readsToSend, received, shownBriefings,
} from './briefingSync'
import { reportSaveError } from './saveErrors'

export type BriefingsApi = {
  briefings: Briefing[]
  ready: boolean
  emptyText: string
  load: (briefing: Briefing) => Promise<string>
  previews: ReadonlyMap<string, BriefingPreview>
  markRead: (id: string) => void
  markAllRead: () => void
  remove: (id: string) => void
}

function useLocalBriefings(): BriefingsApi {
  const [items, setItems] = useState<Briefing[]>(() => mockBriefings(new Date()))
  const load = useCallback(async (b: Briefing) => mockBriefingHtml(b.id, b.title), [])
  const markRead = useCallback((id: string) => setItems((prev) => prev.map((b) => (b.id === id ? { ...b, readAt: new Date().toISOString() } : b))), [])
  const markAllRead = useCallback(() => {
    const readAt = new Date().toISOString()
    setItems((prev) => (prev.some((b) => !b.readAt) ? prev.map((b) => (b.readAt ? b : { ...b, readAt })) : prev))
  }, [])
  const remove = useCallback((id: string) => setItems((prev) => prev.filter((b) => b.id !== id)), [])
  const briefings = useMemo(() => [...items].sort(newestFirst), [items])
  const previews = useBriefingPreviews(briefings, load)
  return { briefings, ready: true, emptyText: emptyBriefingsText({ ready: true, failed: false, online: true }), load, previews, markRead, markAllRead, remove }
}

function subscribeOnline(listener: () => void) {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => { window.removeEventListener('online', listener); window.removeEventListener('offline', listener) }
}
const useOnline = () => useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)

async function fetchHtml(id: string): Promise<string> {
  const { data, errors } = await client!.models.BriefingBody.get({ id })
  if (errors?.length) throw new Error(errors[0].message)
  if (!data) throw new Error('This briefing is no longer available.')
  return data.html
}

function useBackendBriefings(): BriefingsApi {
  const [session] = useState(briefingSession)
  const [state, setState] = useState(() => briefingSync(readBriefingList(), readPendingReads()))
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const resumed = useResumeCount()
  const briefings = useMemo(() => shownBriefings(state), [state])
  const kept = useMemo(() => briefingsToSave(state), [state])
  const online = useOnline()
  const sending = useRef(new Set<string>())

  useEffect(() => {
    let stopped = false
    const sub = client!.models.Briefing.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        if (stopped || !isSynced || !isBriefingSession(session)) return
        const list = items.map((b) => ({
          id: b.id, title: b.title, source: b.source, publishedAt: b.publishedAt,
          readAt: b.readAt ?? undefined, category: b.category ?? undefined,
        })).sort(newestFirst)
        setState((s) => received(s, list))
        setReady(true)
        setFailed(false)
      },
      error: (err) => { console.error('Briefing subscription failed', err); if (!stopped) setFailed(true) },
    })
    return () => { stopped = true; sub.unsubscribe() }
  }, [resumed, session])

  useEffect(() => {
    writeBriefingList(kept, session)
    writePendingReads(readsToSave(state), session)
  }, [kept, state, session])

  useEffect(() => {
    if (!isBriefingSession(session)) return
    for (const { id, readAt } of readsToSend(state)) {
      if (sending.current.has(id)) continue
      sending.current.add(id)
      void client!.models.Briefing.update({ id, readAt })
        .then(({ data, errors }) => {
          if (errors?.length || !data) throw new Error(errors?.[0]?.message ?? 'Nothing was saved')
          setState((s) => readRecorded(s, id))
        })
        .catch((err: unknown) => { console.error('Marking a briefing read failed', err); setState((s) => readFailed(s, id)) })
        .finally(() => sending.current.delete(id))
    }
  }, [state, session])

  useEffect(() => {
    if (!ready) return
    let stopped = false
    void (async () => {
      for (const b of kept) {
        if (stopped || !isBriefingSession(session)) return
        await loadBriefingPage(b, fetchHtml, session).catch(() => undefined)
      }
      if (!stopped) await pruneBriefingCache(kept, session)
    })()
    return () => { stopped = true }
  }, [kept, ready, session])

  const load = useCallback((b: Briefing) => loadBriefingPage(b, fetchHtml, session), [session])
  const markRead = useCallback((id: string) => {
    if (!isBriefingSession(session)) return
    const readAt = new Date().toISOString()
    setState((s) => { const b = s.base.find((x) => x.id === id); return b ? readLocally(s, b, readAt) : s })
  }, [session])
  const markAllRead = useCallback(() => {
    if (isBriefingSession(session)) setState((s) => readAllLocally(s, new Date().toISOString()))
  }, [session])

  const remove = useCallback((id: string) => {
    if (!isBriefingSession(session)) return
    const briefing = briefings.find((b) => b.id === id)
    if (!briefing) return
    setState((s) => deleteStarted(s, id))
    void (async () => {
      try {
        // Delete list row first so a failed delete keeps the cached page.
        const { errors } = await client!.models.Briefing.delete({ id })
        if (errors?.length) throw new Error(errors[0].message)
      } catch (err) {
        console.error('Deleting a briefing failed', err)
        setState((s) => deleteFailed(s, id))
        reportSaveError(`delete “${briefing.title}”`, err)
        return
      }
      setState((s) => deleteSaved(s, id))
      await client!.models.BriefingBody.delete({ id }).catch((err: unknown) => console.error('Deleting a briefing page failed', err))
    })()
  }, [briefings, session])

  const previews = useBriefingPreviews(briefings, load)
  return { briefings, ready, emptyText: emptyBriefingsText({ ready, failed, online }), load, previews, markRead, markAllRead, remove }
}

export const useBriefings = backendConfigured ? useBackendBriefings : useLocalBriefings
