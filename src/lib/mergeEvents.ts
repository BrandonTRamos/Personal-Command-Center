// Shows the same event from several calendars (e.g. a work invite copied onto the family calendar) as one.
// Display only: the calendars and the stored events are untouched. Pure so it can be tested.
import type { CalendarEvent, CalendarName, EventCopy, EventSpan } from '../data/types'
import { fromISODate } from './dates'
import { carriedOver, spanPart, timeRange } from './events'

/**
 * Whose copy gives a merged event its title, place and notes: Work, then Personal, then the shared Family one, then
 * Google's Birthdays and Holidays (so your own title and notes win).
 */
export const CALENDAR_PRIORITY: CalendarName[] = ['Work', 'Personal', 'Family', 'Birthdays', 'Holidays']

/** A remembered choice for two event series: `same` merges their copies, `false` keeps them apart. */
export type EventLinkRule = { a: string; b: string; same: boolean }

/** One key per pair of series, whichever order they're given in. Also the EventLink row's id. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

/** Google's holiday calendars: `<region>#holiday@group.v.calendar.google.com`. */
const HOLIDAY_CALENDAR = /#holiday@group\.v\.calendar\.google\.com$/i

/**
 * The series an event belongs to, so a choice made on one occurrence of a repeating event covers them all.
 * Display ids are `<stored id>` or `<stored id>#<date>` (all-day days, and each day of a timed event past midnight); only
 * that trailing `#<date>` is dropped, since Google's holiday and contacts calendar ids have a `#` of their own. Google
 * repeats are `<calendar>:<base>_<start>` (contacts' birthdays repeat yearly, so they keep one series); Outlook's are
 * `outlook:<UID>:<original start>`. A one-off event is its own series. Google gives each year's holiday its own one-off
 * event (`20261225_…`), so a holiday's series is its calendar and title instead (`<calendar>:holiday:<title>`; `y` never
 * appears in Google event ids, so it can't clash with one).
 */
export function seriesKey(event: { id: string; title: string }): string {
  const id = event.id.replace(/#\d{4}-\d{2}-\d{2}$/, '')
  if (id.startsWith('outlook:')) return id.replace(/:\d{8}(T\d{6})?(~\d+)?$/, '')
  const colon = id.lastIndexOf(':')
  if (colon > 0 && HOLIDAY_CALENDAR.test(id.slice(0, colon))) return `${id.slice(0, colon)}:holiday:${titleKey(event.title)}`
  return id.replace(/_\d{8}(T\d{6}Z?)?$/, '')
}

/** A title compared apart from case, spacing and the style of apostrophe. `|` joins keys in `pairKey`, so it goes. */
const titleKey = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/\|/g, ' ').replace(/\s+/g, ' ').trim()

// Words too common to show two titles are about the same thing ("Team sync" and "Family sync" aren't).
const COMMON = new Set([
  'the', 'and', 'for', 'with', 'from', 'your', 'our', 'about', 'meeting', 'call', 'sync', 'weekly', 'daily', 'monthly',
  'team', 'review', 'check', 'update', 'updated', 'zoom', 'teams', 'event', 'busy', 'invite', 'invitation', 'new',
  'session', 'time', 'appointment', 'reminder', 'canceled', 'cancelled', 'brandon',
  // Two people's birthdays (or any two "… Day"s) on the same day aren't the same event.
  'day', 'birthday', 'anniversary',
  // Small filler words ("Out of office" and "Night out" aren't the same event).
  'out', 'off', 'not', 'all', 'but', 'are', 'was', 'has', 'have', 'will', 'can', 'into', 'onto', 'over', 'after',
  'before', 'this', 'that', 'then', 'than', 'via', 'per', 'any', 'some', 'just', 'only', 'more', 'back',
  // Away notices: two people's out-of-office blocks aren't one event.
  'office', 'ooo', 'oof', 'pto', 'away', 'vacation', 'holiday', 'leave', 'sick',
])

function words(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !COMMON.has(w))
      .map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w)),
  )
}

/** The same title apart from case, spacing and the style of apostrophe ("Mom's birthday" / "mom’s birthday"). */
export function sameTitle(a: string, b: string): boolean {
  return titleKey(a) === titleKey(b)
}

/** Same title apart from case and spacing, or a meaningful word in common ("Brandon Kickoff" / "Harbor Project Kickoff"). */
export function similarTitles(a: string, b: string): boolean {
  if (sameTitle(a, b)) return true
  const wa = words(a)
  for (const w of words(b)) if (wa.has(w)) return true
  return false
}

const rank = (c: CalendarName) => CALENDAR_PRIORITY.indexOf(c)

/** The minute an event running past midnight started, as on its first day (seconds don't count). */
const startMinute = (span: EventSpan) => Math.floor(Date.parse(span.startsAt) / 60_000)

/** A copy's whole time: its span when it runs past midnight, else its minutes on its day. */
function spanOf(e: CalendarEvent): EventSpan {
  if (e.span) return e.span
  const at = (minutes: number) => new Date(fromISODate(e.date).setMinutes(minutes)).toISOString()
  return { startsAt: at(e.start), endsAt: at(e.end) }
}

/** Events merge automatically when they're on different calendars, start together and have similar titles. */
function autoMatch(a: CalendarEvent, b: CalendarEvent): boolean {
  if (a.allDay !== b.allDay) return false
  // The later days' parts of events past midnight all start at 0, so compare when they really started.
  if (carriedOver(a) || carriedOver(b)) {
    if (!carriedOver(a) || !carriedOver(b) || startMinute(a.span!) !== startMinute(b.span!)) return false
  } else if (!a.allDay && a.start !== b.start) return false
  return similarTitles(a.title, b.title)
}

/** For a remembered "same" choice: the two occurrences on a day that overlap in time (or are both all-day). */
function overlap(a: CalendarEvent, b: CalendarEvent): boolean {
  if (a.allDay || b.allDay) return a.allDay && b.allDay
  return a.start < Math.max(b.end, b.start + 1) && b.start < Math.max(a.end, a.start + 1)
}

/** The event to show for a group of copies: the highest-priority copy's details, spanning all of their times. */
function combine(members: CalendarEvent[]): CalendarEvent {
  const sorted = [...members].sort((x, y) => rank(x.calendar) - rank(y.calendar))
  const top = sorted[0]
  const start = Math.min(...sorted.map((e) => e.start))
  const end = Math.max(...sorted.map((e) => e.end))
  const first = <K extends 'where' | 'description' | 'meetingUrl' | 'link'>(k: K) => sorted.find((e) => e[k])?.[k]
  const copies: EventCopy[] = sorted.map((e) => ({ id: e.id, calendar: e.calendar, title: e.title, time: e.time }))
  // When a copy runs past midnight, the merged event spans the earliest start to the latest end of them all, and that
  // day's part and label ("Until 11:00 AM") come from that whole span.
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

/**
 * Merges copies of the same event across calendars, day by day. Two events merge when a remembered choice says their
 * series are the same (and they overlap that day), or automatically when they start at the same time with similar
 * titles, unless a remembered choice keeps them apart. A merged event has at most one copy per calendar.
 */
export function mergeEvents(events: CalendarEvent[], rules: EventLinkRule[]): CalendarEvent[] {
  const ruleOf = new Map(rules.map((r) => [pairKey(r.a, r.b), r.same]))
  const series = events.map(seriesKey)
  const parent = events.map((_, i) => i)
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  const calendarsOf = new Map<number, Set<CalendarName>>(events.map((e, i) => [i, new Set([e.calendar])]))
  const join = (i: number, j: number) => {
    const ri = root(i)
    const rj = root(j)
    if (ri === rj) return
    const ci = calendarsOf.get(ri)!
    const cj = calendarsOf.get(rj)!
    for (const c of cj) if (ci.has(c)) return
    parent[rj] = ri
    for (const c of cj) ci.add(c)
  }

  const byDate = new Map<string, number[]>()
  events.forEach((e, i) => byDate.set(e.date, [...(byDate.get(e.date) ?? []), i]))
  for (const idx of byDate.values()) {
    const pairs: [number, number][] = []
    for (let x = 0; x < idx.length; x++)
      for (let y = x + 1; y < idx.length; y++) if (events[idx[x]].calendar !== events[idx[y]].calendar) pairs.push([idx[x], idx[y]])
    // Remembered "same" choices first, then automatic matches.
    for (const [i, j] of pairs) if (ruleOf.get(pairKey(series[i], series[j])) === true && overlap(events[i], events[j])) join(i, j)
    for (const [i, j] of pairs) if (!ruleOf.has(pairKey(series[i], series[j])) && autoMatch(events[i], events[j])) join(i, j)
  }

  const groups = new Map<number, CalendarEvent[]>()
  events.forEach((e, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), e]))
  const out: CalendarEvent[] = []
  events.forEach((e, i) => {
    if (root(i) !== i) return
    const members = groups.get(i)!
    out.push(members.length > 1 ? combine(members) : e)
  })
  return out
}

/** All the series behind an event (one, or one per merged copy). */
export const seriesOf = (e: CalendarEvent) => (e.copies ?? [e]).map(seriesKey)

/** The rules that keep a merged event's copies apart ("Not the same event"). */
export function separateRules(e: CalendarEvent): EventLinkRule[] {
  const keys = [...new Set(seriesOf(e))]
  const rules: EventLinkRule[] = []
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) rules.push({ a: keys[i], b: keys[j], same: false })
  return rules
}

/**
 * Events on the same day that "Same as…" offers for `e`: on a calendar `e` isn't already on, nearest in time first.
 */
export function mergeCandidates(e: CalendarEvent, dayEvents: CalendarEvent[]): CalendarEvent[] {
  const mine = new Set((e.copies ?? [e]).map((c) => c.calendar))
  return dayEvents
    .filter((o) => o.id !== e.id && o.date === e.date && o.allDay === e.allDay && (o.copies ?? [o]).every((c) => !mine.has(c.calendar)))
    .sort((a, b) => Math.abs(a.start - e.start) - Math.abs(b.start - e.start))
}
