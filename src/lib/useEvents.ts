import { useEffect, useMemo, useRef, useState } from 'react'
import { mockEvents } from '../data/mock'
import type { CalendarEvent } from '../data/types'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { fromISODate, toISODate } from './dates'
import { lastRunOf, toCalendarEvents, toSyncState, type EventRecord, type SyncState } from './events'
import { mergeEvents } from './mergeEvents'
import { useNow } from './now'
import { useEventLinks } from './useEventLinks'
import type { Schema } from '../../amplify/data/resource'
import { readList } from './useLiveList'

function useLocalEvents(): CalendarEvent[] {
  const day = toISODate(useNow())
  return useMemo(() => mockEvents(fromISODate(day)), [day])
}

const useEventRecords = readList(
  'events',
  'Event',
  () => client!.models.Event.observeQuery(paged()),
  (rows: Schema['Event']['type'][]) =>
    rows.map((e): EventRecord => ({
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
)

function useBackendEvents(): CalendarEvent[] {
  const records = useEventRecords()
  return useMemo(() => toCalendarEvents(records ?? []), [records])
}

const useRawEvents = backendConfigured ? useBackendEvents : useLocalEvents

export function useEvents(): CalendarEvent[] {
  const raw = useRawEvents()
  const links = useEventLinks()
  return useMemo(() => mergeEvents(raw, links), [raw, links])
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed resubscribes to CalendarSync to recover status updates missed while disconnected
  }, [resumed])
  return state
}

export const useCalendarSync: () => SyncState = backendConfigured ? useBackendSync : () => ({ kind: 'demo' })

const SYNC_NOW_MAX_MS = 90_000

export function useSyncNow(sync: SyncState) {
  const last = lastRunOf(sync)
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
