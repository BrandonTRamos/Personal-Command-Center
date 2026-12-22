import { groupBy } from './lists'
import type { CalendarEvent, CalendarName, EventCopy, EventSpan } from '../data/types'
import { CALENDAR_PRIORITY } from './calendars'
import { fromISODate } from './dates'
import { carriedOver, spanPart, timeRange } from './events'

export { CALENDAR_PRIORITY }
export type EventLinkRule = { a: string; b: string; same: boolean }
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

const HOLIDAY_CALENDAR = /#holiday@group\.v\.calendar\.google\.com$/i
// Strip `|` because pairKey uses it as separator.
const titleKey = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/\|/g, ' ').replace(/\s+/g, ' ').trim()

export function seriesKey(event: { id: string; title: string }): string {
  const id = event.id.replace(/#\d{4}-\d{2}-\d{2}$/, '')
  if (id.startsWith('outlook:')) return id.replace(/:\d{8}(T\d{6})?(~\d+)?$/, '')
  const colon = id.lastIndexOf(':')
  if (colon > 0 && HOLIDAY_CALENDAR.test(id.slice(0, colon)))
    return `${id.slice(0, colon)}:holiday:${titleKey(event.title)}`
  return id.replace(/_\d{8}(T\d{6}Z?)?$/, '')
}

const COMMON = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'your',
  'our',
  'about',
  'meeting',
  'call',
  'sync',
  'weekly',
  'daily',
  'monthly',
  'team',
  'review',
  'check',
  'update',
  'updated',
  'zoom',
  'teams',
  'event',
  'busy',
  'invite',
  'invitation',
  'new',
  'session',
  'time',
  'appointment',
  'reminder',
  'canceled',
  'cancelled',
  'brandon',
  'day',
  'birthday',
  'anniversary',
  'out',
  'off',
  'not',
  'all',
  'but',
  'are',
  'was',
  'has',
  'have',
  'will',
  'can',
  'into',
  'onto',
  'over',
  'after',
  'before',
  'this',
  'that',
  'then',
  'than',
  'via',
  'per',
  'any',
  'some',
  'just',
  'only',
  'more',
  'back',
  'office',
  'ooo',
  'oof',
  'pto',
  'away',
  'vacation',
  'holiday',
  'leave',
  'sick',
])

const words = (title: string) =>
  new Set(
    title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !COMMON.has(w))
      .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)),
  )

export const sameTitle = (a: string, b: string) => titleKey(a) === titleKey(b)
export function similarTitles(a: string, b: string): boolean {
  if (sameTitle(a, b)) return true
  const wa = words(a)
  for (const w of words(b)) if (wa.has(w)) return true
  return false
}

const rank = (c: CalendarName) => CALENDAR_PRIORITY.indexOf(c)
const startMinute = (span: EventSpan) => Math.floor(Date.parse(span.startsAt) / 60_000)

function spanOf(e: CalendarEvent): EventSpan {
  if (e.span) return e.span
  const at = (minutes: number) => new Date(fromISODate(e.date).setMinutes(minutes)).toISOString()
  return { startsAt: at(e.start), endsAt: at(e.end) }
}

function startTogether(a: CalendarEvent, b: CalendarEvent): boolean {
  if (carriedOver(a) || carriedOver(b))
    return carriedOver(a) && carriedOver(b) && startMinute(a.span!) === startMinute(b.span!)
  return a.allDay || a.start === b.start
}

const overlap = (a: CalendarEvent, b: CalendarEvent) =>
  a.allDay || (a.start < Math.max(b.end, b.start + 1) && b.start < Math.max(a.end, a.start + 1))

function combine(members: CalendarEvent[]): CalendarEvent {
  const sorted = [...members].sort((x, y) => rank(x.calendar) - rank(y.calendar))
  const top = sorted[0]
  const start = Math.min(...sorted.map((e) => e.start)),
    end = Math.max(...sorted.map((e) => e.end))
  const first = <K extends 'where' | 'description' | 'meetingUrl' | 'link'>(k: K) => sorted.find((e) => e[k])?.[k]
  const copies: EventCopy[] = sorted.map((e) => ({ id: e.id, calendar: e.calendar, title: e.title, time: e.time }))
  let span: EventSpan | undefined
  if (sorted.some((e) => e.span)) {
    const spans = sorted.map(spanOf)
    const earliest = spans.reduce((a, b) => (Date.parse(b.startsAt) < Date.parse(a.startsAt) ? b : a))
    const latest = spans.reduce((a, b) => (Date.parse(b.endsAt) > Date.parse(a.endsAt) ? b : a))
    span = { startsAt: earliest.startsAt, endsAt: latest.endsAt }
  }
  return {
    ...top,
    start,
    end,
    time: top.allDay ? top.time : timeRange(start, end),
    ...(span ? { ...spanPart(span, top.date), span } : { span: undefined }),
    where: top.where || first('where') || '',
    description: top.description ?? first('description'),
    meetingUrl: first('meetingUrl'),
    link: first('link'),
    copies,
  }
}

export function mergeEvents(events: CalendarEvent[], rules: EventLinkRule[]): CalendarEvent[] {
  const ruleOf = new Map(rules.map((r) => [pairKey(r.a, r.b), r.same]))
  const series = rules.length ? events.map(seriesKey) : null
  const parent = events.map((_, i) => i)
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  const calendarsOf = new Map<number, Set<CalendarName>>()
  const join = (i: number, j: number) => {
    const ri = root(i),
      rj = root(j)
    if (ri === rj) return
    const ci = calendarsOf.get(ri) ?? new Set([events[ri].calendar])
    const cj = calendarsOf.get(rj) ?? [events[rj].calendar]
    for (const c of cj) if (ci.has(c)) return
    calendarsOf.set(ri, ci)
    parent[rj] = ri
    for (const c of cj) ci.add(c)
  }

  for (const day of groupBy(parent, (i) => events[i].date).values()) {
    const automatic: [number, number][] = []
    for (let x = 0; x < day.length; x++) {
      const i = day[x]
      for (let y = x + 1; y < day.length; y++) {
        const j = day[y],
          a = events[i],
          b = events[j]
        if (a.calendar === b.calendar || a.allDay !== b.allDay) continue
        const together = startTogether(a, b)
        if (!together && (!series || !overlap(a, b))) continue
        const choice = series ? ruleOf.get(pairKey(series[i], series[j])) : undefined
        if (choice === true && overlap(a, b)) join(i, j)
        else if (choice === undefined && together && similarTitles(a.title, b.title)) automatic.push([i, j])
      }
    }
    for (const [i, j] of automatic) join(i, j)
  }
  if (!calendarsOf.size) return events.slice()
  const groups = groupBy(events, (_, i) => root(i))
  const out: CalendarEvent[] = []
  events.forEach((e, i) => {
    if (root(i) === i) {
      const members = groups.get(i)!
      out.push(members.length > 1 ? combine(members) : e)
    }
  })
  return out
}

export const seriesOf = (e: CalendarEvent) => (e.copies ?? [e]).map(seriesKey)

export function separateRules(e: CalendarEvent): EventLinkRule[] {
  const keys = [...new Set(seriesOf(e))],
    rules: EventLinkRule[] = []
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++) rules.push({ a: keys[i], b: keys[j], same: false })
  return rules
}

export function mergeCandidates(e: CalendarEvent, dayEvents: CalendarEvent[]): CalendarEvent[] {
  const mine = new Set((e.copies ?? [e]).map((c) => c.calendar))
  return dayEvents
    .filter(
      (o) =>
        o.id !== e.id &&
        o.date === e.date &&
        o.allDay === e.allDay &&
        (o.copies ?? [o]).every((c) => !mine.has(c.calendar)),
    )
    .sort((a, b) => Math.abs(a.start - e.start) - Math.abs(b.start - e.start))
}

/**
 * What "Same as…" offers for an event shown as one across several days (`parts`, one per day): events on any of those
 * days that it runs through, once per series. An event on one day keeps that day's candidates.
 */
export function mergeChoices(parts: CalendarEvent[], events: CalendarEvent[]): CalendarEvent[] {
  if (parts.length === 1) return mergeCandidates(parts[0], events)
  const found = new Map<string, CalendarEvent>()
  for (const part of parts)
    for (const other of mergeCandidates(part, events)) {
      const key = seriesKey(other)
      if (overlap(part, other) && !found.has(key)) found.set(key, other)
    }
  return [...found.values()]
}

/** A "Same as…" choice for every day: the copy that leads a merged event can differ from one day to the next. */
export const sameRules = (parts: CalendarEvent[], other: CalendarEvent): EventLinkRule[] =>
  [...new Set(parts.map(seriesKey))].map((a) => ({ a, b: seriesKey(other), same: true }))
