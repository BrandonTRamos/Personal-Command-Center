import { useEffect, useState } from 'react'
import { mockSummaries } from '../data/mock'
import type { Summary } from '../data/types'
import { backendConfigured, client } from './backend'
import { toISODate } from './dates'

function useLocalSummaries(now: Date): Summary[] {
  return mockSummaries(now)
}

function useBackendSummaries(now: Date): Summary[] {
  const [summaries, setSummaries] = useState<Summary[]>([])
  const date = toISODate(now)

  useEffect(() => {
    const sub = client!.models.Summary.observeQuery({ filter: { date: { eq: date } } }).subscribe({
      next: ({ items }) => setSummaries(items.map((s) => ({ id: s.id, date: s.date, source: s.source, text: s.text }))),
      error: (err) => console.error('Summary subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [date])

  return summaries
}

/** Today's agent-written brief items. */
export const useSummaries = backendConfigured ? useBackendSummaries : useLocalSummaries
