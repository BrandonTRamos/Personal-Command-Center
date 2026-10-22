// Google Calendar -> stored events. Pure logic (no AWS or network imports) so it can be tested on its own;
// handler.ts supplies fetch and the data client.

export type CalendarName = 'Work' | 'Family' | 'Personal'

export type GoogleCalendar = { id: string; summary?: string; primary?: boolean; accessRole?: string }

export type GoogleEvent = {
  id: string
  status?: string
  summary?: string
  location?: string
  htmlLink?: string
  updated?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
  attendees?: { self?: boolean; responseStatus?: string }[]
  /** May contain HTML when written in Google Calendar. */
  description?: string
  /** Google Meet link. */
  hangoutLink?: string
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] }
}

/** What we keep per event. `startsAt`/`endsAt` are ISO datetimes, or `YYYY-MM-DD` (end exclusive) when `allDay`. */
export type StoredEvent = {
  id: string
  calendar: CalendarName
  title: string
  location: string | null
  allDay: boolean
  startsAt: string
  endsAt: string
  link: string | null
  updated: string
  /** Plain text, trimmed to DESCRIPTION_MAX. */
  description: string | null
  /** Video meeting link (Google Meet, or a conferencing add-on such as Zoom). */
  meetingUrl: string | null
}

const DESCRIPTION_MAX = 2000

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

/**
 * Google Calendar descriptions are often HTML. Turns them into plain text, keeping line breaks and the
 * addresses of links (so they can be made clickable again in the app).
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, label: string) => {
      const text = label.replace(/<[^>]+>/g, '').trim()
      return !text || text === href || href.endsWith(text) ? href : `${text} (${href})`
    })
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#39|[a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function meetingUrl(e: GoogleEvent): string | null {
  return e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video' && p.uri)?.uri ?? null
}

export type CalendarChoice = { id: string; name: CalendarName; summary: string }

const NAMES: CalendarName[] = ['Work', 'Family', 'Personal']

/** Parses the CALENDAR_MAP override: `{ "<calendar id or name>": "Work" | "Family" | "Personal" }`. */
export function parseOverrides(raw: string | undefined): Record<string, CalendarName> {
  if (!raw?.trim()) return {}
  const parsed: unknown = JSON.parse(raw)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('CALENDAR_MAP must be a JSON object')
  const out: Record<string, CalendarName> = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (!NAMES.includes(value as CalendarName)) throw new Error(`CALENDAR_MAP: "${String(value)}" must be Work, Family or Personal`)
    out[key.toLowerCase()] = value as CalendarName
  }
  return out
}

/**
 * Chooses which calendars to sync and what to call them.
 * With overrides, only the listed calendars (by id or name) are synced. Without, every calendar the user can edit is
 * synced, which skips read-only subscriptions like holidays and birthdays. Names containing "work" or "family" map to
 * those; everything else is Personal. Any number of calendars can map to the same name.
 */
export function pickCalendars(calendars: GoogleCalendar[], overrides: Record<string, CalendarName> = {}): CalendarChoice[] {
  const restricted = Object.keys(overrides).length > 0
  const choices: CalendarChoice[] = []
  for (const cal of calendars) {
    const summary = cal.summary ?? cal.id
    const override = overrides[cal.id.toLowerCase()] ?? overrides[summary.toLowerCase()]
    if (restricted) {
      if (override) choices.push({ id: cal.id, name: override, summary })
      continue
    }
    if (cal.accessRole !== 'owner' && cal.accessRole !== 'writer') continue
    const name: CalendarName = /work/i.test(summary) ? 'Work' : /family/i.test(summary) ? 'Family' : 'Personal'
    choices.push({ id: cal.id, name, summary })
  }
  return choices
}

/** Null for events we don't show: cancelled, declined by the user, or without a start. */
export function toStoredEvent(calendarId: string, calendar: CalendarName, e: GoogleEvent): StoredEvent | null {
  if (e.status === 'cancelled') return null
  if (e.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null
  const allDay = Boolean(e.start?.date && !e.start.dateTime)
  const startsAt = e.start?.dateTime ?? e.start?.date
  if (!startsAt) return null
  const endsAt = e.end?.dateTime ?? e.end?.date ?? startsAt
  return {
    id: `${calendarId}:${e.id}`,
    calendar,
    title: e.summary?.trim() || '(No title)',
    location: e.location?.trim() || null,
    allDay,
    startsAt,
    endsAt,
    link: e.htmlLink ?? null,
    updated: e.updated ?? '',
    description: e.description ? htmlToText(e.description).slice(0, DESCRIPTION_MAX) || null : null,
    meetingUrl: meetingUrl(e),
  }
}

const FIELDS = ['calendar', 'title', 'location', 'allDay', 'startsAt', 'endsAt', 'link', 'updated', 'description', 'meetingUrl'] as const

const same = (a: StoredEvent, b: StoredEvent) => FIELDS.every((f) => a[f] === b[f])

/** What to write so `existing` matches `fetched`. */
export function diffEvents(existing: StoredEvent[], fetched: StoredEvent[]) {
  const have = new Map(existing.map((e) => [e.id, e]))
  const want = new Map(fetched.map((e) => [e.id, e]))
  return {
    create: fetched.filter((e) => !have.has(e.id)),
    update: fetched.filter((e) => {
      const old = have.get(e.id)
      return old !== undefined && !same(old, e)
    }),
    remove: existing.filter((e) => !want.has(e.id)),
  }
}

/** Sync window: two weeks back to three months ahead, as ISO instants. */
export function syncWindow(now: Date): { timeMin: string; timeMax: string } {
  const day = 86_400_000
  return { timeMin: new Date(now.getTime() - 14 * day).toISOString(), timeMax: new Date(now.getTime() + 90 * day).toISOString() }
}

/** A sync that keeps failing for this long gets a brief item, once per failure streak. */
export const ALERT_AFTER_MS = 60 * 60_000

export function alertDue(failingSince: string, alertedAt: string | null | undefined, now: Date): boolean {
  return !alertedAt && now.getTime() - new Date(failingSince).getTime() >= ALERT_AFTER_MS
}
