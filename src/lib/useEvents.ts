import { useEffect, useMemo, useRef, useState } from 'react'
import { mockEvents } from '../data/mock'
import type { CalendarEvent } from '../data/types'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { fromISODate, toISODate } from './dates'
import { lastRunOf, toCalendarEvents, toSyncState, type EventRecord, type SyncState } from './events'
import { mergeEvents } from './mergeEvents'
import { useNow } from './now'
import { useEventLinks } from './useEventLinks'
import { useSavedCopy } from './useSavedCopy'

function useLocalEvents(): CalendarEvent[] {
  const day = toISODate(useNow())
  return useMemo(() => mockEvents(fromISODate(day)), [day])
}

// A cold start shows the events saved on this device until the live query answers (useSavedCopy).
function useBackendEvents(): CalendarEvent[] {
  const { saved, accept } = useSavedCopy<EventRecord>('events')
  const [records, setRecords] = useState<EventRecord[]>(() => saved ?? [])
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Event.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        splashLoaded('events')
        const list = accept(
          () =>
            items.map((e): EventRecord => ({
              id: e.id,
              calendar: e.calendar,
              title: e.title,
              location: e.location,
              allDay: e.allDay,
              startsAt: e.startsAt,
              endsAt: e.endsAt,
              link: e.link,
              description: e.description,
              meetingUrl: e.meetingUrl,
            })),
          isSynced,
        )
        if (list) setRecords(list)
      },
      error: (err) => {
        splashLoaded('events')
        console.error('Event subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [accept, resumed])

  return useMemo(() => toCalendarEvents(records), [records])
}

const useRawEvents = backendConfigured ? useBackendEvents : useLocalEvents

/**
 * Calendar events: the synced Google and Outlook events (or generated demo data without a backend), with copies of
 * the same event on several calendars shown as one (`mergeEvents`).
 */
export function useEvents(): CalendarEvent[] {
  const raw = useRawEvents()
  const links = useEventLinks()
  return useMemo(() => mergeEvents(raw, links), [raw, links])
}

function useLocalSync(): SyncState {
  return { kind: 'demo' }
}

function useBackendSync(): SyncState {
  const [state, setState] = useState<SyncState>({ kind: 'waiting' })
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.CalendarSync.observeQuery(paged()).subscribe({
      next: ({ items }) => setState(toSyncState(items)),
      error: (err) => console.error('Sync status subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [resumed])

  return state
}

/** Outcome of the last calendar sync (Google, and Outlook when set up). */
export const useCalendarSync = backendConfigured ? useBackendSync : useLocalSync

/** Longest we show "Syncing…" for; the status line shows whatever the last run recorded after that. */
const SYNC_NOW_MAX_MS = 90_000

/**
 * The Sync now button: starts a calendar sync on the server and reports `syncing` until the sync status shows a
 * newer run (or SYNC_NOW_MAX_MS passes). Demo mode just pretends for a moment.
 */
export function useSyncNow(sync: SyncState) {
  const last = lastRunOf(sync)
  // The last run's time when the button was pressed; done once a newer run is recorded.
  const [pressedAt, setPressedAt] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms))

  const syncing = pressedAt !== null && last <= pressedAt

  const syncNow = async () => {
    if (syncing) return
    setFailed(false)
    const from = last
    setPressedAt(from)
    later(() => setPressedAt((p) => (p === from ? null : p)), backendConfigured ? SYNC_NOW_MAX_MS : 1200)
    if (!backendConfigured) return
    try {
      const res = await client!.mutations.syncCalendars()
      if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '))
    } catch (err) {
      console.error('Sync now failed', err)
      setPressedAt(null)
      setFailed(true)
      later(() => setFailed(false), 6000)
    }
  }

  return { syncing, failed, syncNow }
}

export type SyncControl = ReturnType<typeof useSyncNow>
