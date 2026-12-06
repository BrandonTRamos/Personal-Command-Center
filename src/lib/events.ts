import type { CalendarEvent, CalendarName, EventSpan } from '../data/types'
import { addDays, dayDiff, fromISODate, headerDate, toISODate, weekdayShort } from './dates'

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

const NAMES: CalendarName[] = ['Work', 'Family', 'Personal', 'Birthdays', 'Holidays']

const pad = (n: number) => String(n).padStart(2, '0')

function clock(minutes: number) {
  const h = Math.floor(minutes / 60) % 24
  return { h12: h % 12 || 12, mm: pad(minutes % 60), meridiem: h < 12 ? 'AM' : 'PM' }
}

/** "2:00 PM" */
function clockText(minutes: number) {
  const c = clock(minutes)
  return `${c.h12}:${c.mm} ${c.meridiem}`
}

/** "2:00 – 2:45 PM", "11:00 AM – 12:00 PM", or just "5:30 PM" for an event with no length. */
export function timeRange(start: number, end: number): string {
  if (end <= start) return clockText(start)
  const a = clock(start)
  const b = clock(end)
  const left = a.meridiem === b.meridiem ? `${a.h12}:${a.mm}` : clockText(start)
  return `${left} – ${clockText(end)}`
}

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** The longest event we'll spread across days, so a bad record can't flood the calendar. */
const MAX_SPAN_DAYS = 31

/**
 * Each day's part of a timed event that runs past midnight: "10:00 PM – Wed 2:00 AM" on its first day, "Until Wed
 * 2:00 AM" on the days in between, "Until 2:00 AM" on its last day.
 */
function partLabel(index: number, lastDayIndex: number, start: number, endsAt: Date): string {
  const end = clockText(minutesOfDay(endsAt))
  if (index === 0) return `${clockText(start)} – ${weekdayShort(endsAt)} ${end}`
  return index === lastDayIndex ? `Until ${end}` : `Until ${weekdayShort(endsAt)} ${end}`
}

/** One day's part of an event that runs past midnight: its minutes on `date` and the label for that day. */
export function spanPart(span: EventSpan, date: string): { start: number; end: number; time: string } {
  const startsAt = new Date(span.startsAt)
  const endsAt = new Date(span.endsAt)
  const index = dayDiff(startsAt, fromISODate(date))
  // An end at exactly midnight belongs to the day before.
  const lastDayIndex = dayDiff(startsAt, new Date(endsAt.getTime() - 1))
  return {
    start: index === 0 ? minutesOfDay(startsAt) : 0,
    end: index === lastDayIndex ? minutesOfDay(endsAt) || 1440 : 1440,
    time: partLabel(index, lastDayIndex, minutesOfDay(startsAt), endsAt),
  }
}

/** The whole time of an event that runs past midnight, for its details: "Sun, Oct 18, 3:00 PM – Tue, Oct 20, 11:00 AM". */
export function spanLabel(span: EventSpan): string {
  const a = new Date(span.startsAt)
  const b = new Date(span.endsAt)
  return `${headerDate(a)}, ${clockText(minutesOfDay(a))} – ${headerDate(b)}, ${clockText(minutesOfDay(b))}`
}

/** A part of an event that began on an earlier day (it starts at midnight only because the day does). */
export const carriedOver = (e: CalendarEvent) => Boolean(e.span) && toISODate(new Date(e.span!.startsAt)) < e.date

/**
 * Turns stored events into per-day calendar events in the viewer's timezone. A multi-day all-day event appears on each
 * of its days. A timed event that runs past midnight appears on each day it covers, from its start to midnight, then
 * the whole of any day in between, then midnight to its end; one ending exactly at midnight adds nothing to the next
 * day. Those parts carry the whole `span` and ids `<stored id>#<date>`, so they stay one event and one series.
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
        MAX_SPAN_DAYS,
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
    const valid = !Number.isNaN(endsAt.getTime()) && endsAt > startsAt
    // The last day the event covers: an end at exactly midnight belongs to the day before.
    const lastDay = valid ? new Date(endsAt.getTime() - 1) : startsAt
    // Index of the event's real last day; past the cap it's never reached, so the last part shown says "Until <day> …".
    const lastDayIndex = dayDiff(startsAt, lastDay)
    const days = Math.min(lastDayIndex + 1, MAX_SPAN_DAYS)

    if (days === 1) {
      const end = !valid ? start : toISODate(endsAt) === date ? minutesOfDay(endsAt) : 1440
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
      continue
    }

    const span: EventSpan = { startsAt: r.startsAt, endsAt: r.endsAt }
    for (let i = 0; i < days; i++) {
      const day = toISODate(addDays(startsAt, i))
      out.push({ ...base, id: `${r.id}#${day}`, date: day, allDay: false, ...spanPart(span, day), span })
    }
  }
  return out
}

export type SyncState =
  | { kind: 'demo' }
  | { kind: 'waiting' }
  | { kind: 'ok'; syncedAt: Date; outlook?: boolean; lastRun?: Date }
  | { kind: 'error'; since: Date; message: string; source?: 'google' | 'outlook'; lastRun?: Date }

/** A CalendarSync row: `google`, plus `outlook` when the work calendar's feed is set up. */
export type SyncRow = { id: string; syncedAt: string; error?: string | null; failingSince?: string | null }

/** One status for both sources: an error from either wins (Google's first), else the older of the two sync times. */
export function toSyncState(rows: SyncRow[]): SyncState {
  const google = rows.find((r) => r.id === 'google')
  if (!google) return { kind: 'waiting' }
  const outlook = rows.find((r) => r.id === 'outlook')
  // Every sync run updates each source's row, so the oldest of them is when the last full run finished.
  const lastRun = new Date(Math.min(...[google, outlook].filter((r) => r !== undefined).map((r) => new Date(r.syncedAt).getTime())))
  for (const [row, source] of [
    [google, 'google'],
    [outlook, 'outlook'],
  ] as const) {
    if (row?.error) return { kind: 'error', since: new Date(row.failingSince ?? row.syncedAt), message: row.error, source, lastRun }
  }
  return { kind: 'ok', syncedAt: lastRun, outlook: Boolean(outlook), lastRun }
}

/** When the last full sync run finished (ms), or 0 if unknown. A Sync now press is done once this moves on. */
export const lastRunOf = (sync: SyncState) => ('lastRun' in sync && sync.lastRun ? sync.lastRun.getTime() : 0)

/** Status line while a Sync now press is under way or couldn't start; otherwise the usual `syncLabel`. */
export function syncNowLabel(
  sync: SyncState,
  now: Date,
  press: { syncing: boolean; failed: boolean },
): { text: string; tone: 'ok' | 'error' | 'idle' } {
  if (press.syncing) return { text: 'Syncing calendars…', tone: 'idle' }
  if (press.failed) return { text: "Couldn't start a sync. Check your connection.", tone: 'error' }
  return syncLabel(sync, now)
}

/** Events copied from the work Outlook calendar (the sync gives their ids this prefix). They have no link to open. */
export const fromOutlook = (event: { id: string }) => event.id.startsWith('outlook:')

type Elapsed = { unit: 'now' } | { unit: 'minute' | 'hour' | 'day'; count: number }

function elapsedSince(then: Date, now: Date): Elapsed {
  const minutes = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 60_000))
  if (minutes < 1) return { unit: 'now' }
  if (minutes < 60) return { unit: 'minute', count: minutes }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { unit: 'hour', count: hours }
  return { unit: 'day', count: Math.floor(hours / 24) }
}

/** "just now", "4 min ago", "3 hr ago", "2 days ago" */
export function ago(then: Date, now: Date): string {
  const e = elapsedSince(then, now)
  switch (e.unit) {
    case 'now':
      return 'just now'
    case 'minute':
      return `${e.count} min ago`
    case 'hour':
      return `${e.count} hr ago`
    case 'day':
      return `${e.count} ${e.count === 1 ? 'day' : 'days'} ago`
  }
}

/** Status line for the calendar screens. `tone` drives the dot colour. */
export function syncLabel(sync: SyncState, now: Date): { text: string; tone: 'ok' | 'error' | 'idle' } {
  switch (sync.kind) {
    case 'demo':
      return { text: 'Demo data, not synced', tone: 'idle' }
    case 'waiting':
      return { text: 'Waiting for first sync', tone: 'idle' }
    case 'ok':
      return { text: `Synced with ${sync.outlook ? 'Google and Outlook' : 'Google Calendar'} · ${ago(sync.syncedAt, now)}`, tone: 'ok' }
    case 'error':
      return { text: `${sync.source === 'outlook' ? 'Outlook' : 'Calendar'} sync failing · started ${ago(sync.since, now)}`, tone: 'error' }
  }
}

/** "now", "2m", "3h", "2d" */
function shortAgo(then: Date, now: Date): string {
  const e = elapsedSince(then, now)
  switch (e.unit) {
    case 'now':
      return 'now'
    case 'minute':
      return `${e.count}m`
    case 'hour':
      return `${e.count}h`
    case 'day':
      return `${e.count}d`
  }
}

function syncPillText(sync: SyncState, now: Date, press: { syncing: boolean; failed: boolean }): string {
  if (press.syncing) return 'Syncing…'
  if (press.failed) return 'Sync failed'
  switch (sync.kind) {
    case 'error':
      return 'Sync error'
    case 'waiting':
      return 'Waiting'
    case 'demo':
      return 'Demo'
    case 'ok':
      return `Synced ${shortAgo(sync.syncedAt, now)}`
  }
}

/** Compact sync pill label for the phone Calendar header, with the full status line as its accessible label. */
export function syncPillLabel(
  sync: SyncState,
  now: Date,
  press: { syncing: boolean; failed: boolean },
): { text: string; tone: 'ok' | 'error' | 'idle'; label: string } {
  const full = syncNowLabel(sync, now, press)
  return { text: syncPillText(sync, now, press), tone: full.tone, label: full.text }
}

function syncRowText(sync: SyncState, now: Date, press: { syncing: boolean; failed: boolean }): string {
  if (press.syncing) return 'Syncing…'
  if (press.failed) return 'Sync failed'
  switch (sync.kind) {
    case 'error':
      return 'Sync error'
    case 'waiting':
      return 'Waiting for first sync'
    case 'demo':
      return 'Demo data'
    case 'ok': {
      const short = shortAgo(sync.syncedAt, now)
      return short === 'now' ? 'Up to date' : `Synced ${short} ago`
    }
  }
}

/** The Calendar sync row on More: a few words beside the dot, with the full status line as its accessible label. */
export function syncRowLabel(
  sync: SyncState,
  now: Date,
  press: { syncing: boolean; failed: boolean },
): { text: string; tone: 'ok' | 'error' | 'idle'; label: string } {
  const full = syncNowLabel(sync, now, press)
  return { text: syncRowText(sync, now, press), tone: full.tone, label: full.text }
}
