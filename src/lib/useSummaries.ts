import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mockSummaries } from '../data/mock'
import type { Summary } from '../data/types'
import { backendConfigured, client } from './backend'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { toISODate } from './dates'

export type Brief = {
  /** Today's items the user hasn't checked off, oldest first. */
  brief: Summary[]
  /** The item cleared most recently, kept for a few seconds so it can be undone. */
  cleared: Summary | null
  complete: (id: string) => void
  undo: () => void
}

const UNDO_MS = 8000

/** Remembers the last cleared item briefly so the UI can offer Undo. */
function useUndoWindow() {
  const [cleared, setCleared] = useState<Summary | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const remember = useCallback((item: Summary) => {
    window.clearTimeout(timer.current)
    setCleared(item)
    timer.current = window.setTimeout(() => setCleared(null), UNDO_MS)
  }, [])

  const forget = useCallback(() => {
    window.clearTimeout(timer.current)
    setCleared(null)
  }, [])

  return { cleared, remember, forget }
}

const oldestFirst = (a: Summary, b: Summary) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')

function useLocalSummaries(now: Date): Brief {
  const [items, setItems] = useState<Summary[]>(() => mockSummaries(now))
  const { cleared, remember, forget } = useUndoWindow()

  const complete = useCallback(
    (id: string) => {
      const item = items.find((s) => s.id === id)
      if (!item) return
      setItems((prev) => prev.map((s) => (s.id === id ? { ...s, completedAt: new Date().toISOString() } : s)))
      remember(item)
    },
    [items, remember],
  )

  const undo = useCallback(() => {
    if (!cleared) return
    setItems((prev) => prev.map((s) => (s.id === cleared.id ? { ...s, completedAt: undefined } : s)))
    forget()
  }, [cleared, forget])

  const brief = useMemo(() => items.filter((s) => !s.completedAt).sort(oldestFirst), [items])
  return { brief, cleared, complete, undo }
}

function useBackendSummaries(now: Date): Brief {
  const [items, setItems] = useState<Summary[]>([])
  const { cleared, remember, forget } = useUndoWindow()
  const date = toISODate(now)
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Summary.observeQuery({ filter: { date: { eq: date } } }).subscribe({
      next: ({ items }) => {
        splashLoaded('brief')
        setItems(
          items.map((s) => ({
            id: s.id,
            date: s.date,
            source: s.source,
            text: s.text,
            completedAt: s.completedAt ?? undefined,
            createdAt: s.createdAt,
          })),
        )
      },
      error: (err) => {
        splashLoaded('brief')
        console.error('Summary subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [date, resumed])

  const complete = useCallback(
    (id: string) => {
      const item = items.find((s) => s.id === id)
      if (!item) return
      void client!.models.Summary.update({ id, completedAt: new Date().toISOString() })
      remember(item)
    },
    [items, remember],
  )

  const undo = useCallback(() => {
    if (!cleared) return
    // `null` clears the field; undefined would leave it untouched.
    void client!.models.Summary.update({ id: cleared.id, completedAt: null })
    forget()
  }, [cleared, forget])

  const brief = useMemo(() => items.filter((s) => !s.completedAt).sort(oldestFirst), [items])
  return { brief, cleared, complete, undo }
}

/** Today's agent-written brief items. */
export const useSummaries = backendConfigured ? useBackendSummaries : useLocalSummaries
