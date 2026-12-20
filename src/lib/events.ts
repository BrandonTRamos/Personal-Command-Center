import type { CalendarEvent, CalendarName, EventSpan } from '../data/types'
import { addDays, dayDiff, fromISODate, headerDate, toISODate, weekdayShort } from './dates'

export type EventRecord = {
  id: string
  calendar: string
  title: string
  location?: string | null
  allDay: boolean
  startsAt: string
  endsAt: string
  link?: string | null
  description?: string | null
  meetingUrl?: string | null
}

const NAMES: CalendarName[] = ['Work', 'Family', 'Personal', 'Birthdays', 'Holidays']
const pad = (n: number) => String(n).padStart(2, '0')
const clock = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24
  return { h12: h % 12 || 12, mm: pad(minutes % 60), meridiem: h < 12 ? 'AM' : 'PM' }
}
const clockText = (minutes: number) => {
  const c = clock(minutes)
  return `${c.h12}:${c.mm} ${c.meridiem}`
}

export function timeRange(start: number, end: number): string {
  if (end <= start) return clockText(start)
  const a = clock(start),
    b = clock(end)
  return `${a.meridiem === b.meridiem ? `${a.h12}:${a.mm}` : clockText(start)} – ${clockText(end)}`
}

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes()
const MAX_SPAN_DAYS = 31

function partLabel(index: number, lastDayIndex: number, start: number, endsAt: Date): string {
  const end = clockText(minutesOfDay(endsAt))
  if (index === 0) return `${clockText(start)} – ${weekdayShort(endsAt)} ${end}`
  return index === lastDayIndex ? `Until ${end}` : `Until ${weekdayShort(endsAt)} ${end}`
}

export function spanPart(span: EventSpan, date: string): { start: number; end: number; time: string } {
  const startsAt = new Date(span.startsAt),
    endsAt = new Date(span.endsAt)
  const index = dayDiff(startsAt, fromISODate(date))
  // An end at exactly midnight belongs to the day before.
  const lastDayIndex = dayDiff(startsAt, new Date(endsAt.getTime() - 1))
  return {
    start: index === 0 ? minutesOfDay(startsAt) : 0,
    end: index === lastDayIndex ? minutesOfDay(endsAt) || 1440 : 1440,
    time: partLabel(index, lastDayIndex, minutesOfDay(startsAt), endsAt),
  }
}

export function spanLabel(span: EventSpan): string {
  const a = new Date(span.startsAt),
    b = new Date(span.endsAt)
  return `${headerDate(a)}, ${clockText(minutesOfDay(a))} – ${headerDate(b)}, ${clockText(minutesOfDay(b))}`
}

export const carriedOver = (e: CalendarEvent) => Boolean(e.span) && toISODate(new Date(e.span!.startsAt)) < e.date

export function toCalendarEvents(records: EventRecord[]): CalendarEvent[] {
  const out: CalendarEvent[] = []
  for (const r of records) {
    const base = {
      title: r.title,
      where: r.location ?? '',
      calendar: NAMES.includes(r.calendar as CalendarName) ? (r.calendar as CalendarName) : 'Personal',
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
    const startsAt = new Date(r.startsAt),
      endsAt = new Date(r.endsAt)
    if (Number.isNaN(startsAt.getTime())) continue
    const date = toISODate(startsAt),
      start = minutesOfDay(startsAt)
    const valid = !Number.isNaN(endsAt.getTime()) && endsAt > startsAt
    const days = Math.min(dayDiff(startsAt, valid ? new Date(endsAt.getTime() - 1) : startsAt) + 1, MAX_SPAN_DAYS)
    if (days === 1) {
      const end = !valid ? start : toISODate(endsAt) === date ? minutesOfDay(endsAt) : 1440
      out.push({
        ...base,
        id: r.id,
        date,
        allDay: false,
        start,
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
export type SyncRow = { id: string; syncedAt: string; error?: string | null; failingSince?: string | null }

export function toSyncState(rows: SyncRow[]): SyncState {
  const google = rows.find((r) => r.id === 'google')
  if (!google) return { kind: 'waiting' }
  const outlook = rows.find((r) => r.id === 'outlook')
  const lastRun = new Date(
    Math.min(...[google, outlook].filter((r) => r !== undefined).map((r) => new Date(r.syncedAt).getTime())),
  )
  for (const [row, source] of [
    [google, 'google'],
    [outlook, 'outlook'],
  ] as const) {
    if (row?.error)
      return { kind: 'error', since: new Date(row.failingSince ?? row.syncedAt), message: row.error, source, lastRun }
  }
  return { kind: 'ok', syncedAt: lastRun, outlook: Boolean(outlook), lastRun }
}

export const lastRunOf = (sync: SyncState) => ('lastRun' in sync && sync.lastRun ? sync.lastRun.getTime() : 0)
export const fromOutlook = (event: { id: string }) => event.id.startsWith('outlook:')

function elapsedSince(then: Date, now: Date): { unit: 'now' } | { unit: 'minute' | 'hour' | 'day'; count: number } {
  const minutes = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 60_000))
  if (minutes < 1) return { unit: 'now' }
  if (minutes < 60) return { unit: 'minute', count: minutes }
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? { unit: 'hour', count: hours } : { unit: 'day', count: Math.floor(hours / 24) }
}

export function ago(then: Date, now: Date): string {
  const e = elapsedSince(then, now)
  if (e.unit === 'now') return 'just now'
  if (e.unit === 'minute') return `${e.count} min ago`
  return e.unit === 'hour' ? `${e.count} hr ago` : `${e.count} ${e.count === 1 ? 'day' : 'days'} ago`
}

function shortAgo(then: Date, now: Date): string {
  const e = elapsedSince(then, now)
  return e.unit === 'now' ? 'now' : `${e.count}${e.unit[0]}`
}

export function syncLabel(sync: SyncState, now: Date): { text: string; tone: 'ok' | 'error' | 'idle' } {
  if (sync.kind === 'demo') return { text: 'Demo data, not synced', tone: 'idle' }
  if (sync.kind === 'waiting') return { text: 'Waiting for first sync', tone: 'idle' }
  if (sync.kind === 'ok')
    return {
      text: `Synced with ${sync.outlook ? 'Google and Outlook' : 'Google Calendar'} · ${ago(sync.syncedAt, now)}`,
      tone: 'ok',
    }
  return {
    text: `${sync.source === 'outlook' ? 'Outlook' : 'Calendar'} sync failing · started ${ago(sync.since, now)}`,
    tone: 'error',
  }
}

export function syncNowLabel(
  sync: SyncState,
  now: Date,
  press: { syncing: boolean; failed: boolean },
): { text: string; tone: 'ok' | 'error' | 'idle' } {
  if (press.syncing) return { text: 'Syncing calendars…', tone: 'idle' }
  if (press.failed) return { text: "Couldn't start a sync. Check your connection.", tone: 'error' }
  return syncLabel(sync, now)
}

type SyncPress = { syncing: boolean; failed: boolean }
type CompactSync = { text: string; tone: 'ok' | 'error' | 'idle'; label: string }
type SyncWords = { waiting: string; demo: string; synced: (ago: string) => string }

function compactSync(sync: SyncState, now: Date, press: SyncPress, words: SyncWords): CompactSync {
  const full = syncNowLabel(sync, now, press)
  const text = press.syncing
    ? 'Syncing…'
    : press.failed
      ? 'Sync failed'
      : sync.kind === 'error'
        ? 'Sync error'
        : sync.kind === 'waiting'
          ? words.waiting
          : sync.kind === 'demo'
            ? words.demo
            : words.synced(shortAgo(sync.syncedAt, now))
  return { text, tone: full.tone, label: full.text }
}

export const syncPillLabel = (sync: SyncState, now: Date, press: SyncPress): CompactSync =>
  compactSync(sync, now, press, { waiting: 'Waiting', demo: 'Demo', synced: (a) => `Synced ${a}` })
export const syncRowLabel = (sync: SyncState, now: Date, press: SyncPress): CompactSync =>
  compactSync(sync, now, press, {
    waiting: 'Waiting for first sync',
    demo: 'Demo data',
    synced: (a) => (a === 'now' ? 'Up to date' : `Synced ${a} ago`),
  })
