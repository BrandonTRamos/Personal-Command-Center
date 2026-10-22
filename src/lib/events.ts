import type { CalendarEvent, CalendarName } from '../data/types'
import { addDays, fromISODate, toISODate } from './dates'

/** An Event row as stored by the calendar-sync function. */
export type EventRecord = {
  id: string
  calendar: string
  title: string
  location?: string | null
  allDay: boolean
  /** ISO datetime, or `YYYY-MM-DD` when all-day. */
  startsAt: string
  /** Same format; exclusive end date when all-day. */
  endsAt: string
  link?: string | null
  description?: string | null
  meetingUrl?: string | null
}

const NAMES: CalendarName[] = ['Work', 'Family', 'Personal']

const pad = (n: number) => String(n).padStart(2, '0')

function clock(minutes: number) {
  const h = Math.floor(minutes / 60) % 24
  return { h12: h % 12 || 12, mm: pad(minutes % 60), meridiem: h < 12 ? 'AM' : 'PM' }
}

/** "2:00 – 2:45 PM", "11:00 AM – 12:00 PM", or just "5:30 PM" for an event with no length. */
export function timeRange(start: number, end: number): string {
  const a = clock(start)
  if (end <= start) return `${a.h12}:${a.mm} ${a.meridiem}`
  const b = clock(end)
  const left = `${a.h12}:${a.mm}${a.meridiem === b.meridiem ? '' : ` ${a.meridiem}`}`
  return `${left} – ${b.h12}:${b.mm} ${b.meridiem}`
}

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** The longest all-day event we'll spread across days, so a bad record can't flood the calendar. */
const MAX_ALL_DAY_SPAN = 31

/**
 * Turns stored events into per-day calendar events in the viewer's timezone.
 * A multi-day all-day event appears on each of its days. A timed event appears on the day it starts,
 * clipped to midnight if it runs past it.
 */
export function toCalendarEvents(records: EventRecord[]): CalendarEvent[] {
  const out: CalendarEvent[] = []
  for (const r of records) {
    const calendar = NAMES.includes(r.calendar as CalendarName) ? (r.calendar as CalendarName) : 'Personal'
    const base = {
      title: r.title,
      where: r.location ?? '',
      calendar,
      link: r.link ?? undefined,
      description: r.description ?? undefined,
      meetingUrl: r.meetingUrl ?? undefined,
    }

    if (r.allDay) {
      const first = fromISODate(r.startsAt)
      const days = Math.min(
        Math.max(Math.round((fromISODate(r.endsAt).getTime() - first.getTime()) / 86_400_000), 1),
        MAX_ALL_DAY_SPAN,
      )
      for (let i = 0; i < days; i++) {
        const date = toISODate(addDays(first, i))
        out.push({ ...base, id: `${r.id}#${date}`, date, time: 'All day', allDay: true, start: 0, end: 0 })
      }
      continue
    }

    const startsAt = new Date(r.startsAt)
    const endsAt = new Date(r.endsAt)
    if (Number.isNaN(startsAt.getTime())) continue
    const date = toISODate(startsAt)
    const start = minutesOfDay(startsAt)
    const sameDay = !Number.isNaN(endsAt.getTime()) && toISODate(endsAt) === date
    const end = sameDay ? minutesOfDay(endsAt) : Number.isNaN(endsAt.getTime()) ? start : 1440
    out.push({
      ...base,
      id: r.id,
      date,
      allDay: false,
      start,
      // Zero-length events get a nominal half hour so they have a visible block.
      end: end > start ? end : start + 30,
      time: timeRange(start, end),
    })
  }
  return out
}

export type SyncState =
  | { kind: 'demo' }
  | { kind: 'waiting' }
  | { kind: 'ok'; syncedAt: Date }
  | { kind: 'error'; since: Date; message: string }

/** "just now", "4 min ago", "3 hr ago", "2 days ago" */
export function ago(then: Date, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** Status line for the calendar screens. `tone` drives the dot colour. */
export function syncLabel(sync: SyncState, now: Date): { text: string; tone: 'ok' | 'error' | 'idle' } {
  switch (sync.kind) {
    case 'demo':
      return { text: 'Demo data, not synced', tone: 'idle' }
    case 'waiting':
      return { text: 'Waiting for first sync', tone: 'idle' }
    case 'ok':
      return { text: `Synced with Google Calendar · ${ago(sync.syncedAt, now)}`, tone: 'ok' }
    case 'error':
      return { text: `Calendar sync failing · started ${ago(sync.since, now)}`, tone: 'error' }
  }
}
