// Google Calendar -> stored events. Pure logic (no AWS or network imports) so it can be tested on its own;
// handler.ts supplies fetch and the data client.

export type CalendarName = 'Work' | 'Family' | 'Personal' | 'Birthdays' | 'Holidays'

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
  /** "birthday" for contacts' birthdays (and anniversaries) kept on the primary calendar. */
  eventType?: string
  birthdayProperties?: { type?: string }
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

const NAMES: CalendarName[] = ['Work', 'Family', 'Personal', 'Birthdays', 'Holidays']

/** Google's holiday calendars (`en.usa#holiday@…`, `en.christian#holiday@…`): read-only subscriptions. */
export const isHolidayCalendar = (id: string) => /#holiday@group\.v\.calendar\.google\.com$/i.test(id)

/** Google's older Birthdays calendar, made from contacts. Newer accounts keep birthdays on the primary calendar. */
export const isBirthdayCalendar = (id: string) => /#contacts@group\.v\.calendar\.google\.com$/i.test(id)

/** Parses the CALENDAR_MAP override: `{ "<calendar id or name>": "Work" | "Family" | "Personal" | … }`. */
export function parseOverrides(raw: string | undefined): Record<string, CalendarName> {
  if (!raw?.trim()) return {}
  const parsed: unknown = JSON.parse(raw)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('CALENDAR_MAP must be a JSON object')
  const out: Record<string, CalendarName> = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (!NAMES.includes(value as CalendarName)) throw new Error(`CALENDAR_MAP: "${String(value)}" must be one of ${NAMES.join(', ')}`)
    out[key.toLowerCase()] = value as CalendarName
  }
  return out
}

/**
 * Chooses which calendars to sync and what to call them.
 * Every holiday calendar the user subscribes to is synced as Holidays, and the older contacts Birthdays calendar as
 * Birthdays, unless overrides name them. Otherwise, with overrides, only the listed calendars (by id or name) are
 * synced. Without, every calendar the user can edit is synced; names containing "work" or "family" map to those and
 * everything else is Personal. Any number of calendars can map to the same name.
 */
export function pickCalendars(calendars: GoogleCalendar[], overrides: Record<string, CalendarName> = {}): CalendarChoice[] {
  const restricted = Object.keys(overrides).length > 0
  const choices: CalendarChoice[] = []
  for (const cal of calendars) {
    const summary = cal.summary ?? cal.id
    const override = overrides[cal.id.toLowerCase()] ?? overrides[summary.toLowerCase()]
    const special: CalendarName | null = isHolidayCalendar(cal.id) ? 'Holidays' : isBirthdayCalendar(cal.id) ? 'Birthdays' : null
    if (special) {
      choices.push({ id: cal.id, name: override ?? special, summary })
      continue
    }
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

/**
 * A birthday's title always says it's a birthday ("Mom" → "Mom’s birthday"), however Google words it; anniversaries
 * likewise. Other contact dates (Google's "custom" and "other") keep their own title.
 */
export function birthdayTitle(summary: string, type: string | undefined): string {
  if (/birthday|anniversary/i.test(summary)) return summary
  if (!type || type === 'birthday' || type === 'self') return `${summary}’s birthday`
  if (type === 'anniversary') return `${summary}’s anniversary`
  return summary
}

/** A holiday's note is Google's first line ("Public holiday" or "Observance"), without its how-to-hide hint. */
const holidayNote = (description: string | undefined) => description?.split(/\r?\n/)[0].trim() || null

/**
 * Null for events we don't show: cancelled, declined by the user, or without a start. Birthday events go to
 * Birthdays whichever calendar holds them.
 */
export function toStoredEvent(calendarId: string, calendar: CalendarName, e: GoogleEvent): StoredEvent | null {
  if (e.status === 'cancelled') return null
  if (e.attendees?.some((a) => a.self && a.responseStatus === 'declined')) return null
  const allDay = Boolean(e.start?.date && !e.start.dateTime)
  const startsAt = e.start?.dateTime ?? e.start?.date
  if (!startsAt) return null
  const endsAt = e.end?.dateTime ?? e.end?.date ?? startsAt
  const birthday = e.eventType === 'birthday' || calendar === 'Birthdays'
  const summary = e.summary?.trim() || '(No title)'
  return {
    id: `${calendarId}:${e.id}`,
    calendar: birthday ? 'Birthdays' : calendar,
    title: birthday && e.summary?.trim() ? birthdayTitle(summary, e.birthdayProperties?.type) : summary,
    location: e.location?.trim() || null,
    allDay,
    startsAt,
    endsAt,
    link: e.htmlLink ?? null,
    updated: e.updated ?? '',
    description:
      calendar === 'Holidays'
        ? holidayNote(e.description)
        : e.description
          ? htmlToText(e.description).slice(0, DESCRIPTION_MAX) || null
          : null,
    meetingUrl: meetingUrl(e),
  }
}

/**
 * Birthdays can reach us twice when an account has both the older contacts Birthdays calendar and birthday events
 * on the primary calendar: keeps the first of each title on each day.
 */
export function dropDuplicateBirthdays(events: StoredEvent[]): StoredEvent[] {
  const seen = new Set<string>()
  return events.filter((e) => {
    if (e.calendar !== 'Birthdays') return true
    const key = `${e.startsAt.slice(0, 10)}|${e.title.toLowerCase().replace(/['’]/g, '')}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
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
