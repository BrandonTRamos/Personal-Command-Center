// The top of Today: a one-line read on the day, and what's on the calendar next. Pure (no DOM).

import type { CalendarEvent } from '../data/types'
import { carriedOver } from './events'

export type DayStats = {
  /** Events still to come (today) or on the day. */
  events: number
  /** Open tasks due, plus follow-ups. */
  due: number
  overdue: number
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening'

export function partOfDay(now: Date): PartOfDay {
  const h = now.getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

/** "A busy afternoon.", "A light morning.", "A clear evening." */
export function dayHeadline(stats: DayStats, now: Date): string {
  const part = partOfDay(now)
  const load = stats.events + stats.due + stats.overdue
  if (load === 0) return `A clear ${part}.`
  if (stats.events >= 3 || load >= 6) return `A busy ${part}.`
  return `A light ${part}.`
}

/** "in 5 min", "in 1h 56m", "in 2h" */
export function countdown(minutes: number): string {
  if (minutes < 60) return `in ${Math.max(1, minutes)} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `in ${h}h ${m}m` : `in ${h}h`
}

export type UpNext = { event: CalendarEvent; now: boolean; minutes: number }

/**
 * The event happening now (the latest-started one, if several overlap), else the next one to start today. `minutes`
 * is how long until it starts, or until it ends when it's on now (its real end, for an event running past midnight).
 * All-day events don't count.
 */
export function upNext(events: CalendarEvent[], today: string, now: Date): UpNext | null {
  const at = now.getHours() * 60 + now.getMinutes()
  // The middle day of a multi-day timed event (a trip) is on now all day, unless something later-started is on.
  let current: CalendarEvent | undefined
  let next: CalendarEvent | undefined
  for (const e of events) {
    if (e.date !== today || e.allDay) continue
    // Preserve start-time ties: last running event, first future event.
    if (e.start <= at && e.end > at && (!current || e.start >= current.start)) current = e
    if (e.start > at && (!next || e.start < next.start)) next = e
  }
  // An event running past midnight ends at its real end, not at midnight.
  const endsIn = (e: CalendarEvent) =>
    e.span ? Math.max(1, Math.round((new Date(e.span.endsAt).getTime() - now.getTime()) / 60_000)) : e.end - at
  if (current) return { event: current, now: true, minutes: endsIn(current) }
  return next ? { event: next, now: false, minutes: next.start - at } : null
}

/** The first event to start on a day ("Tomorrow starts with …"): not all-day, and not the rest of an earlier one. */
export const firstToStart = (dayEvents: CalendarEvent[]) => dayEvents.find((e) => !e.allDay && !carriedOver(e))

// "OOO", "OOF", "PTO", "Out of office", "Out of the office", "Out-of-office", as words anywhere in the title.
const OUT_OF_OFFICE = /\b(?:ooo|oof|pto)\b|\bout[\s-]+of[\s-]+(?:the[\s-]+)?office\b/i

/**
 * A work out-of-office block ("OOO", "Brandon - OOO", "Out of office", "PTO"). Today leaves these out: they often
 * span the whole day and aren't something to attend. Only on the Work calendar (a merged event counts if any copy is
 * Work); Calendar still shows them.
 */
export function isOutOfOffice(e: CalendarEvent): boolean {
  const work = e.calendar === 'Work' || (e.copies ?? []).some((c) => c.calendar === 'Work')
  return work && OUT_OF_OFFICE.test(e.title)
}

/** The line under the Up next title: "9:15 – 10:05 AM · Work · Google Meet", the calendar once when the place repeats it. */
export function upNextMeta(e: Pick<CalendarEvent, 'time' | 'calendar' | 'where'>): string {
  const where = e.where.trim()
  const parts = [e.time, e.calendar, where.toLowerCase() === e.calendar.toLowerCase() ? '' : where]
  return parts.filter(Boolean).join(' · ')
}
