import type { CalendarEvent, EventSpan } from '../data/types'
import { dayDiff, monthDay, toISODate, weekdayShort } from './dates'
import { clockLabel, hourRange, scrollTarget } from './timeline'

/** One event across the top of the desktop week. */
export type WeekBar = {
  /** The covered day whose details open: the one merged from the most calendars, else the first. */
  event: CalendarEvent
  /** Display ids of every day the bar covers. */
  ids: string[]
  /** First day covered, 0 to 6. */
  from: number
  days: number
  /** Row, from 0 at the top. */
  lane: number
  /** Real start and end of a timed event, even when they are outside this week. */
  time?: string
}

// Only events covering more than one day carry a span: an end at exactly midnight adds no day (`toCalendarEvents`).
const isBar = (e: CalendarEvent) => e.allDay || Boolean(e.span)
// Repeats have their own stored ids, so an event that repeats daily stays one bar per day.
const storedIds = (e: CalendarEvent) => (e.copies ?? [e]).map((c) => c.id.replace(/#\d{4}-\d{2}-\d{2}$/, ''))

function barTime(parts: CalendarEvent[]): string | undefined {
  const spans = parts.flatMap((e): EventSpan[] => (e.span ? [e.span] : []))
  if (!spans.length) return undefined
  const start = new Date(Math.min(...spans.map((s) => Date.parse(s.startsAt))))
  const end = new Date(Math.max(...spans.map((s) => Date.parse(s.endsAt))))
  // A weekday alone is ambiguous once the event runs a week or more.
  const day = dayDiff(start, end) < 7 ? weekdayShort : (d: Date) => `${monthDay(d)},`
  // Non-breaking spaces let a narrow bar wrap only after the dash.
  const label = (d: Date) => `${day(d)} ${clockLabel(d.getHours() * 60 + d.getMinutes())}`.replaceAll(' ', '\u00a0')
  return `${label(start)}\u00a0– ${label(end)}`
}

function joinDays(keys: string[], events: CalendarEvent[]) {
  const joined: { from: number; parts: CalendarEvent[]; stored: Set<string> }[] = []
  keys.forEach((key, day) => {
    for (const e of events) {
      if (e.date !== key) continue
      const ids = storedIds(e)
      // Merged days share a copy with their neighbour even when the calendars merged on each day differ.
      const bar = joined.find((b) => b.from + b.parts.length === day && ids.some((id) => b.stored.has(id)))
      if (bar) {
        bar.parts.push(e)
        ids.forEach((id) => bar.stored.add(id))
      } else joined.push({ from: day, parts: [e], stored: new Set(ids) })
    }
  })
  return joined.sort((a, b) => a.from - b.from || b.parts.length - a.parts.length)
}

/** Splits a week into bars (all-day events and events covering more than one day) and blocks (all others). */
export function layoutWeek(keys: string[], events: CalendarEvent[]) {
  const week = events.filter((e) => keys.includes(e.date))
  const laneEnds: number[] = []
  const bars = joinDays(keys, week.filter(isBar)).map(({ from, parts }): WeekBar => {
    const free = laneEnds.findIndex((end) => end <= from)
    const lane = free === -1 ? laneEnds.length : free
    laneEnds[lane] = from + parts.length
    return {
      event: parts.reduce((a, b) => ((b.copies?.length ?? 1) > (a.copies?.length ?? 1) ? b : a)),
      ids: parts.map((e) => e.id),
      from,
      days: parts.length,
      lane,
      time: barTime(parts),
    }
  })
  const blocks = week.filter((e) => !isBar(e))
  // Rows are named by their first hour, so 7 to 18 is 7 AM to 7 PM.
  return { bars, blocks, hours: hourRange(blocks, 7, 18) }
}

/** Minutes after midnight the week opens at: near now when today is in it, else near its earliest event. */
export function weekScrollTarget(blocks: CalendarEvent[], keys: string[], now: Date): number {
  const today = toISODate(now)
  const isThisWeek = keys.includes(today)
  return scrollTarget(isThisWeek ? blocks.filter((e) => e.date === today) : blocks, isThisWeek, now)
}
