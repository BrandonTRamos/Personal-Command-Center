import { useEffect, useMemo, useState } from 'react'
import { mockEvents } from '../data/mock'
import type { CalendarEvent } from '../data/types'
import { backendConfigured, client } from './backend'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { fromISODate, toISODate } from './dates'
import { toCalendarEvents, toSyncState, type EventRecord, type SyncState } from './events'
import { useNow } from './now'

function useLocalEvents(): CalendarEvent[] {
  const day = toISODate(useNow())
  return useMemo(() => mockEvents(fromISODate(day)), [day])
}

function useBackendEvents(): CalendarEvent[] {
  const [records, setRecords] = useState<EventRecord[]>([])
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Event.observeQuery().subscribe({
      next: ({ items }) => {
        splashLoaded('events')
        setRecords(items.map((e) => ({ ...e })))
      },
      error: (err) => {
        splashLoaded('events')
        console.error('Event subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [resumed])

  return useMemo(() => toCalendarEvents(records), [records])
}

/** Calendar events: the synced Google Calendar events, or generated demo data without a backend. */
export const useEvents = backendConfigured ? useBackendEvents : useLocalEvents

function useLocalSync(): SyncState {
  return { kind: 'demo' }
}

function useBackendSync(): SyncState {
  const [state, setState] = useState<SyncState>({ kind: 'waiting' })
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.CalendarSync.observeQuery().subscribe({
      next: ({ items }) => setState(toSyncState(items)),
      error: (err) => console.error('Sync status subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [resumed])

  return state
}

/** Outcome of the last calendar sync (Google, and Outlook when set up). */
export const useCalendarSync = backendConfigured ? useBackendSync : useLocalSync
