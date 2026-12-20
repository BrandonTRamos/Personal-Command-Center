// Outlook (Microsoft 365) published calendar (.ics) -> stored events. Pure logic (no AWS or network imports) so it can
// be tested on its own; handler.ts fetches the feed. Handles what Outlook feeds contain: folded lines, escaped text,
// Windows time zone names, recurring events (RRULE, EXDATE) with moved or cancelled occurrences (RECURRENCE-ID),
// and all-day events written as midnight-to-midnight times.
import { RRule } from 'rrule'
import type { CalendarName, StoredEvent } from './google'

/** Ids of Outlook events start with this, so the sync can tell them from Google's (`<calendar id>:<event id>`). */
export const OUTLOOK_PREFIX = 'outlook:'

export const isOutlookId = (id: string) => id.startsWith(OUTLOOK_PREFIX)

const DESCRIPTION_MAX = 2000

// ---------- Reading the file ----------

export type IcsProp = { name: string; params: Record<string, string>; value: string }
export type IcsComponent = { type: string; props: IcsProp[]; children: IcsComponent[] }

/** Splits one unfolded line into name, parameters and value (the value starts at the first colon outside quotes). */
function parseLine(line: string): IcsProp | null {
  let inQuotes = false
  let colon = -1
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') inQuotes = !inQuotes
    else if (c === ':' && !inQuotes) {
      colon = i
      break
    }
  }
  if (colon < 0) return null
  const [name, ...rawParams] = splitOutsideQuotes(line.slice(0, colon), ';')
  const params: Record<string, string> = {}
  for (const p of rawParams) {
    const eq = p.indexOf('=')
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"(.*)"$/, '$1')
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) }
}

function splitOutsideQuotes(s: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (const c of s) {
    if (c === '"') inQuotes = !inQuotes
    if (c === sep && !inQuotes) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out
}

/** Parses an .ics file into its component tree (the returned root holds the VCALENDARs). */
export function parseIcs(text: string): IcsComponent {
  const root: IcsComponent = { type: 'ROOT', props: [], children: [] }
  const stack = [root]
  const lines = text
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n')
  for (const line of lines) {
    if (!line.trim()) continue
    const prop = parseLine(line)
    if (!prop) continue
    const top = stack[stack.length - 1]
    if (prop.name === 'BEGIN') {
      const child: IcsComponent = { type: prop.value.trim().toUpperCase(), props: [], children: [] }
      top.children.push(child)
      stack.push(child)
    } else if (prop.name === 'END') {
      if (stack.length > 1) stack.pop()
    } else top.props.push(prop)
  }
  return root
}

export function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c))
}

const prop = (c: IcsComponent, name: string) => c.props.find((p) => p.name === name)
const text = (c: IcsComponent, name: string) => {
  const p = prop(c, name)
  return p ? unescapeText(p.value).trim() : ''
}

// ---------- Time zones ----------

/** Outlook writes Windows time zone names; these are the IANA zones they mean. */
const WINDOWS_ZONES: Record<string, string> = {
  'Eastern Standard Time': 'America/New_York',
  'US Eastern Standard Time': 'America/Indiana/Indianapolis',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'US Mountain Standard Time': 'America/Phoenix',
  'Pacific Standard Time': 'America/Los_Angeles',
  'Alaskan Standard Time': 'America/Anchorage',
  'Hawaiian Standard Time': 'Pacific/Honolulu',
  'Atlantic Standard Time': 'America/Halifax',
  'Newfoundland Standard Time': 'America/St_Johns',
  'Canada Central Standard Time': 'America/Regina',
  'Central Standard Time (Mexico)': 'America/Mexico_City',
  'SA Pacific Standard Time': 'America/Bogota',
  'E. South America Standard Time': 'America/Sao_Paulo',
  'Argentina Standard Time': 'America/Argentina/Buenos_Aires',
  UTC: 'UTC',
  'Coordinated Universal Time': 'UTC',
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'FLE Standard Time': 'Europe/Kiev',
  'GTB Standard Time': 'Europe/Bucharest',
  'Russian Standard Time': 'Europe/Moscow',
  'Israel Standard Time': 'Asia/Jerusalem',
  'South Africa Standard Time': 'Africa/Johannesburg',
  'Arabian Standard Time': 'Asia/Dubai',
  'India Standard Time': 'Asia/Kolkata',
  'SE Asia Standard Time': 'Asia/Bangkok',
  'China Standard Time': 'Asia/Shanghai',
  'Singapore Standard Time': 'Asia/Singapore',
  'Taipei Standard Time': 'Asia/Taipei',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'Korea Standard Time': 'Asia/Seoul',
  'W. Australia Standard Time': 'Australia/Perth',
  'E. Australia Standard Time': 'Australia/Brisbane',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'New Zealand Standard Time': 'Pacific/Auckland',
}

/** Display names some Outlook versions use, e.g. "(UTC-05:00) Eastern Time (US & Canada)". */
const ZONE_HINTS: [RegExp, string][] = [
  [/eastern time/i, 'America/New_York'],
  [/central time/i, 'America/Chicago'],
  [/mountain time/i, 'America/Denver'],
  [/pacific time/i, 'America/Los_Angeles'],
  [/dublin|edinburgh|lisbon|london/i, 'Europe/London'],
  [/chennai|kolkata|mumbai|new delhi/i, 'Asia/Kolkata'],
]

function validZone(zone: string): boolean {
  try {
    void new Intl.DateTimeFormat('en-US', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

/** The IANA zone for a TZID, falling back to `fallback` when it isn't recognised. */
export function ianaZone(tzid: string | undefined, fallback: string): string {
  if (!tzid) return fallback
  const name = tzid.replace(/^\/+/, '').trim()
  if (WINDOWS_ZONES[name]) return WINDOWS_ZONES[name]
  if (name.includes('/') && validZone(name)) return name
  return ZONE_HINTS.find(([re]) => re.test(name))?.[1] ?? fallback
}

const formatters = new Map<string, Intl.DateTimeFormat>()
const dayOffsets = new Map<string, number | null>()

function rawOffsetAt(zone: string, t: number): number {
  let f = formatters.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(zone, f)
  }
  const p: Record<string, number> = {}
  for (const part of f.formatToParts(new Date(t))) if (part.type !== 'literal') p[part.type] = +part.value
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(t / 1000) * 1000
}

/** How far `zone`'s clocks are ahead of UTC at instant `t` (ms). Whole-day cached when no DST shift occurs that day. */
function offsetAt(zone: string, t: number): number {
  const dayStart = Math.floor(t / DAY) * DAY
  const key = `${zone}:${dayStart}`
  let cached = dayOffsets.get(key)
  if (cached === undefined) {
    const o0 = rawOffsetAt(zone, dayStart)
    const o1 = rawOffsetAt(zone, dayStart + DAY - 1000)
    cached = o0 === o1 ? o0 : null
    if (dayOffsets.size >= 2000) dayOffsets.clear()
    dayOffsets.set(key, cached)
  }
  return cached ?? rawOffsetAt(zone, t)
}

/**
 * Wall-clock times are handled as "floating" ms: the clock reading written as if it were UTC.
 * These convert between that and real instants in a zone.
 */
export function floatingToInstant(floating: number, zone: string): number {
  let t = floating - offsetAt(zone, floating)
  t = floating - offsetAt(zone, t)
  return t
}

const instantToFloating = (t: number, zone: string) => t + offsetAt(zone, t)

// ---------- Dates in the file ----------

type IcsTime = { floating: number; dateOnly: boolean; utc: boolean }

/** Parses `20261107`, `20261107T090000` or `20261107T140000Z`. */
function parseIcsTime(value: string): IcsTime | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim())
  if (!m) return null
  const [, y, mo, d, h, mi, s, z] = m
  return {
    floating: Date.UTC(+y, +mo - 1, +d, h ? +h : 0, mi ? +mi : 0, s ? +s : 0),
    dateOnly: h === undefined,
    utc: Boolean(z),
  }
}

/** A DTSTART/DTEND/RECURRENCE-ID/EXDATE value as a wall-clock time in `zone` (floating ms). */
function toZoneFloating(t: IcsTime, sourceZone: string, zone: string): number {
  if (t.dateOnly) return t.floating
  if (t.utc) return instantToFloating(t.floating, zone)
  if (sourceZone === zone) return t.floating
  return instantToFloating(floatingToInstant(t.floating, sourceZone), zone)
}

/** `P1D`, `PT1H30M`, `-PT15M`, `P1W` in ms. */
function parseDuration(value: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value.trim())
  if (!m) return null
  const [, sign, w, d, h, mi, s] = m
  const ms = ((+(w ?? 0) * 7 + +(d ?? 0)) * 24 * 3600 + +(h ?? 0) * 3600 + +(mi ?? 0) * 60 + +(s ?? 0)) * 1000
  return sign === '-' ? -ms : ms
}

const pad = (n: number) => String(n).padStart(2, '0')

function isoDate(floating: number): string {
  const d = new Date(floating)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Compact key for an occurrence (its original start), used in ids: `20261107T090000` or `20261107`. */
function occurrenceKey(floating: number, dateOnly: boolean): string {
  const d = new Date(floating)
  const day = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`
  return dateOnly ? day : `${day}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`
}

// ---------- Events ----------

const DAY = 86_400_000

/** One VEVENT with its times resolved to its own zone. */
type Parsed = {
  uid: string
  zone: string
  allDay: boolean
  /** Start as a wall-clock time in `zone`. */
  start: number
  /** Length in ms (whole days for all-day events). */
  length: number
  recurrenceId: number | null
  component: IcsComponent
}

function timeProp(c: IcsComponent, name: string, fallbackZone: string) {
  const p = prop(c, name)
  if (!p) return null
  const t = parseIcsTime(p.value)
  if (!t) return null
  return {
    t,
    zone: t.utc ? 'UTC' : ianaZone(p.params.TZID, fallbackZone),
    dateOnly: t.dateOnly || p.params.VALUE === 'DATE',
  }
}

function parseEvent(c: IcsComponent, fallbackZone: string): Parsed | null {
  const uid = text(c, 'UID')
  const start = timeProp(c, 'DTSTART', fallbackZone)
  if (!uid || !start) return null
  // Times are worked out in the start's zone; a UTC start is treated as app-zone time so its repeats follow local clocks.
  const zone = start.t.utc ? fallbackZone : start.zone
  const startFloating = toZoneFloating(start.t, start.zone, zone)
  const end = timeProp(c, 'DTEND', fallbackZone)
  const duration = prop(c, 'DURATION')
  let length = end
    ? toZoneFloating(end.t, end.zone, zone) - startFloating
    : duration
      ? (parseDuration(duration.value) ?? 0)
      : start.dateOnly
        ? DAY
        : 0
  let allDay = start.dateOnly
  // Outlook sometimes writes all-day events as midnight to midnight with this flag instead of plain dates.
  const flagged = text(c, 'X-MICROSOFT-CDO-ALLDAYEVENT').toUpperCase() === 'TRUE'
  if (!allDay && flagged && startFloating % DAY === 0 && length > 0 && length % DAY === 0) allDay = true
  if (allDay) length = Math.max(DAY, Math.round(length / DAY) * DAY)
  const rid = timeProp(c, 'RECURRENCE-ID', fallbackZone)
  return {
    uid,
    zone,
    allDay,
    start: startFloating,
    length: Math.max(0, length),
    recurrenceId: rid ? toZoneFloating(rid.t, rid.zone, zone) : null,
    component: c,
  }
}

/** Events Outlook still lists but that are off: cancelled, or a cancelled meeting left on the calendar. */
function isCancelled(c: IcsComponent): boolean {
  return text(c, 'STATUS').toUpperCase() === 'CANCELLED' || /^(canceled|cancelled):/i.test(text(c, 'SUMMARY'))
}

const MEETING_LINK =
  /https:\/\/(?:teams\.microsoft\.com\/l\/meetup-join|teams\.live\.com\/meet|[\w.-]*zoom\.us\/(?:j|my|w)|[\w.-]*webex\.com\/(?:meet|join|[\w.-]+\/j\.php))[^\s<>"]*/i

function meetingUrl(c: IcsComponent, description: string, location: string): string | null {
  const direct = text(c, 'X-MICROSOFT-SKYPETEAMSMEETINGURL')
  if (direct.startsWith('https://')) return direct
  return MEETING_LINK.exec(description)?.[0] ?? MEETING_LINK.exec(location)?.[0] ?? null
}

/** Drops the "Microsoft Teams meeting / Join on your computer…" block Outlook appends to meeting descriptions. */
export function cleanDescription(description: string): string {
  const lines = description.split('\n')
  const teams = lines.findIndex(
    (l, i) => /^_{10,}\s*$/.test(l) && /microsoft teams/i.test(lines.slice(i + 1, i + 3).join(' ')),
  )
  const kept = teams >= 0 ? lines.slice(0, teams) : lines
  return kept
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function toStored(p: Parsed, start: number, startInstant: number, key: string, calendar: CalendarName): StoredEvent {
  const c = p.component
  const rawDescription = text(c, 'DESCRIPTION')
  const description = cleanDescription(rawDescription)
  const location = text(c, 'LOCATION')
  return {
    id: key,
    calendar,
    title: text(c, 'SUMMARY') || '(No title)',
    location: location || null,
    allDay: p.allDay,
    startsAt: p.allDay ? isoDate(start) : new Date(startInstant).toISOString(),
    endsAt: p.allDay ? isoDate(start + p.length) : new Date(floatingToInstant(start + p.length, p.zone)).toISOString(),
    link: null,
    updated: text(c, 'LAST-MODIFIED'),
    description: description.slice(0, DESCRIPTION_MAX) || null,
    meetingUrl: meetingUrl(c, rawDescription, location),
  }
}

/** The occurrences of a recurring event (wall-clock starts in its zone) that could touch [from, to]. */
function occurrences(p: Parsed, rruleValue: string, from: number, to: number): number[] {
  const options = RRule.parseString(rruleValue)
  const untilRaw = /(?:^|;)UNTIL=([^;]+)/i.exec(rruleValue)?.[1]
  if (options.until && untilRaw) {
    const until = parseIcsTime(untilRaw)
    if (until) {
      // A UTC UNTIL is a real instant; compare it with wall-clock starts. A date-only UNTIL includes that whole day.
      options.until = new Date(
        until.dateOnly
          ? until.floating + DAY - 1
          : until.utc
            ? instantToFloating(until.floating, p.zone)
            : until.floating,
      )
    }
  }
  const rule = new RRule({ ...options, dtstart: new Date(p.start) })
  return rule.between(new Date(from - p.length - 2 * DAY), new Date(to + 2 * DAY), true).map((d) => d.getTime())
}

/** EXDATE values as wall-clock times in the event's zone (date-only ones as whole days). */
function excluded(p: Parsed, fallbackZone: string): { times: Set<number>; days: Set<string> } {
  const times = new Set<number>()
  const days = new Set<string>()
  for (const ex of p.component.props.filter((x) => x.name === 'EXDATE')) {
    const zone = ianaZone(ex.params.TZID, fallbackZone)
    for (const v of ex.value.split(',')) {
      const t = parseIcsTime(v)
      if (!t) continue
      if (t.dateOnly || ex.params.VALUE === 'DATE') days.add(isoDate(t.floating))
      else times.add(toZoneFloating(t, t.utc ? 'UTC' : zone, p.zone))
    }
  }
  return { times, days }
}

/**
 * Turns an Outlook .ics feed into stored events for the sync window (an event is kept if any part of it falls inside).
 * Recurring events become one event per occurrence; moved occurrences use their new time and keep their original id,
 * so moving one updates it instead of replacing it. `fallbackZone` is used for times with an unknown or missing zone.
 */
export function outlookEvents(
  ics: string,
  opts: { calendar: CalendarName; timeMin: string; timeMax: string; fallbackZone: string },
): StoredEvent[] {
  const { calendar, fallbackZone } = opts
  const from = new Date(opts.timeMin).getTime()
  const to = new Date(opts.timeMax).getTime()
  const root = parseIcs(ics)
  const vevents = root.children
    .flatMap((cal) => (cal.type === 'VCALENDAR' ? cal.children : [cal]))
    .filter((c) => c.type === 'VEVENT')
  const parsed = vevents.map((c) => parseEvent(c, fallbackZone)).filter((p): p is Parsed => p !== null)

  // Moved or cancelled occurrences, by series and original start.
  const overrides = new Map<string, Map<number, Parsed>>()
  for (const p of parsed) {
    if (p.recurrenceId === null) continue
    const forUid = overrides.get(p.uid) ?? new Map<number, Parsed>()
    forUid.set(p.recurrenceId, p)
    overrides.set(p.uid, forUid)
  }

  const out: StoredEvent[] = []
  const seen = new Set<string>()
  const add = (p: Parsed, start: number, key: string) => {
    if (isCancelled(p.component)) return
    const startInstant = p.allDay ? start - offsetAt(fallbackZone, start) : floatingToInstant(start, p.zone)
    const endInstant = startInstant + p.length
    // Same overlap rule as Google's timeMin/timeMax; zero-length events count at their start.
    if (startInstant >= to || Math.max(endInstant, startInstant + 1) <= from) return
    let id = key
    for (let n = 2; seen.has(id); n++) id = `${key}~${n}`
    seen.add(id)
    out.push(toStored(p, start, startInstant, id, calendar))
  }

  for (const p of parsed) {
    if (p.recurrenceId !== null) continue
    const rrule = prop(p.component, 'RRULE')
    const base = `${OUTLOOK_PREFIX}${p.uid}`
    if (!rrule) {
      add(p, p.start, base)
      continue
    }
    const moved = overrides.get(p.uid) ?? new Map<number, Parsed>()
    const { times, days } = excluded(p, fallbackZone)
    for (const start of occurrences(p, rrule.value, from, to)) {
      if (times.has(start) || days.has(isoDate(start))) continue
      const key = `${base}:${occurrenceKey(start, p.allDay)}`
      const override = moved.get(start)
      if (override) add(override, override.start, key)
      else add(p, start, key)
      moved.delete(start)
    }
    // Overrides whose original time fell outside the expanded range can still have moved into the window.
    for (const [original, override] of moved)
      add(override, override.start, `${base}:${occurrenceKey(original, p.allDay)}`)
    overrides.delete(p.uid)
  }
  // Moved occurrences whose series isn't in the feed.
  for (const [uid, moved] of overrides) {
    for (const [original, override] of moved)
      add(override, override.start, `${OUTLOOK_PREFIX}${uid}:${occurrenceKey(original, override.allDay)}`)
  }
  return out
}

/** Accepts `webcal://` links too. Returns null when no feed is configured (Amplify leaves a placeholder for an unset secret). */
export function feedUrl(raw: string | undefined): string | null {
  const url = raw?.trim().replace(/^webcals?:\/\//i, 'https://')
  return url && /^https:\/\//i.test(url) ? url : null
}
