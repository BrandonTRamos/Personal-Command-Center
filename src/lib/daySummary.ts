// The top of Today: a one-line read on the day, and what's on the calendar next. Pure (no DOM).

import type { CalendarEvent } from '../data/types'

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
 * is how long until it starts, or until it ends when it's on now. All-day events don't count.
 */
export function upNext(events: CalendarEvent[], today: string, now: Date): UpNext | null {
  const at = now.getHours() * 60 + now.getMinutes()
  const timed = events.filter((e) => e.date === today && !e.allDay).sort((a, b) => a.start - b.start)
  const current = timed.filter((e) => e.start <= at && e.end > at).pop()
  if (current) return { event: current, now: true, minutes: current.end - at }
  const next = timed.find((e) => e.start > at)
  return next ? { event: next, now: false, minutes: next.start - at } : null
}
