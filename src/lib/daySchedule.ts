// Desktop Today's Schedule card: one day's events as a short list, with the free time between them. Pure (no DOM).

import type { CalendarEvent } from '../data/types'
import { toISODate, weekdayShort } from './dates'
import { countdown, upNext } from './daySummary'
import { carriedOver } from './events'
import { clockLabel, freeGaps, listTime, type FreeGap } from './timeline'

export type ScheduleRow = { event: CalendarEvent } | { gap: FreeGap }

/** All-day events, with days in the middle of a trip, and then the rest in order. A trip leaves no free time. */
export function daySchedule(events: CalendarEvent[]): { allDay: CalendarEvent[]; rows: ScheduleRow[] } {
  const allDay = events.filter((e) => listTime(e) === 'All day')
  const timed = events.filter((e) => !allDay.includes(e)).sort((a, b) => a.start - b.start || a.end - b.end)
  const gaps = freeGaps(events)
  const rows: ScheduleRow[] = []
  for (const event of timed) {
    while (gaps.length && gaps[0].end <= event.start) rows.push({ gap: gaps.shift()! })
    rows.push({ event })
  }
  return { allDay, rows }
}

/** The words at the right of an event: "Zoom · until 9:45 AM". On a trip's last day its time already says when it ends. */
export function scheduleNote(e: CalendarEvent): string {
  const where = e.where.trim()
  if (carriedOver(e)) return where
  const last = e.span && new Date(e.span.endsAt)
  const end = last
    ? `${weekdayShort(last)} ${clockLabel(last.getHours() * 60 + last.getMinutes())}`
    : e.end === 1440
      ? 'midnight'
      : clockLabel(e.end)
  return where ? `${where} · until ${end}` : `Until ${end}`
}

/** What replaces that note while the event is on: "Now, ends in 4 min". */
export function nowNote(e: CalendarEvent, now: Date): string | null {
  const next = upNext([e], toISODate(now), now)
  return next?.now ? `Now, ends ${countdown(next.minutes)}` : null
}
