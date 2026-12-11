// Hour-grid layout for events: the phone Calendar day view, and the desktop week grid and Today card. Pure (no DOM).

import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { carriedOver } from './events'

/** "9 AM", "12 PM", "6 PM" */
export function hourLabel(h: number): string {
  return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
}

/** "9:30 AM", "2 PM" from minutes since midnight. */
export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

/**
 * The short time beside an event in a list (Today's Schedule, the "Same as…" picker): its start, or for the rest of an
 * event from an earlier day "Until 2 AM", or "All day" when it covers the whole day.
 */
export function listTime(e: CalendarEvent): string {
  if (e.allDay || (carriedOver(e) && e.end >= 1440)) return 'All day'
  // A no-break space keeps "2 AM" together when the narrow time column wraps.
  return carriedOver(e) ? `Until ${clockLabel(e.end).replace(' ', '\u00a0')}` : clockLabel(e.start)
}

/** Inclusive first and last hour rows: at least `from`..`to`, widened to fit every event. */
export function hourRange(events: CalendarEvent[], from: number, to: number): [number, number] {
  let first = from
  let last = to
  for (const e of events) {
    first = Math.min(first, Math.floor(e.start / 60))
    last = Math.max(last, Math.ceil(e.end / 60) - 1)
  }
  return [first, last]
}

export function hoursBetween(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
}

/** Short events are drawn at least this long, so overlap checks use it too. */
const MIN_VISUAL_MINUTES = 45

export type Slot = { col: number; cols: number }

const FULL_WIDTH: Slot = { col: 0, cols: 1 }

/** Side-by-side columns for events that overlap within one day. */
export function layoutDay(events: CalendarEvent[], minMinutes = MIN_VISUAL_MINUTES): Map<string, Slot> {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.end - b.end)
  const slots = new Map<string, Slot>()
  let cluster: { id: string; col: number }[] = []
  let colEnds: number[] = []
  let clusterEnd = -1

  const flush = () => {
    for (const item of cluster) slots.set(item.id, { col: item.col, cols: colEnds.length })
    cluster = []
    colEnds = []
    clusterEnd = -1
  }

  for (const e of sorted) {
    if (e.start >= clusterEnd) flush()
    const end = Math.max(e.end, e.start + minMinutes)
    let col = colEnds.findIndex((c) => c <= e.start)
    if (col === -1) {
      col = colEnds.length
      colEnds.push(end)
    } else {
      colEnds[col] = end
    }
    cluster.push({ id: e.id, col })
    clusterEnd = Math.max(clusterEnd, end)
  }
  flush()
  return slots
}

/** Desktop week geometry. The day headings, all-day row and timed grid share these tracks. */
export const WEEK_HOUR = 51.5
export const WEEK_PAD = 3
export const WEEK_TARGET = 48 // a full 44px square inside rounded corners

export function weekColumns(keys: string[], visible: CalendarEvent[]) {
  const minMinutes = Math.ceil((WEEK_TARGET / WEEK_HOUR) * 60)
  return keys.map((key) => {
    const dayEvents = visible.filter((e) => e.date === key && !e.allDay)
    const slots = layoutDay(dayEvents, minMinutes)
    const lanes = Math.max(1, ...Array.from(slots.values(), (slot) => slot.cols))
    const minimum = 1 + lanes * (WEEK_TARGET + 2 * WEEK_PAD) // include the day divider
    return { key, dayEvents, slots, minimum }
  })
}

/**
 * Position of an event block inside a timeline spanning `firstHour`..`lastHour`.
 * Percentages, so the timeline can stretch to fill its card.
 */
export function blockStyle(
  e: CalendarEvent,
  firstHour: number,
  lastHour: number,
  slot: Slot = FULL_WIDTH,
  padLeft: number,
  padRight: number,
  minHeight: number,
): CSSProperties {
  const total = (lastHour - firstHour + 1) * 60
  return {
    top: `${((e.start - firstHour * 60) / total) * 100}%`,
    height: `calc(${((e.end - e.start) / total) * 100}% - 2px)`,
    minHeight,
    left: `calc(${slot.col} * 100% / ${slot.cols} + ${padLeft}px)`,
    width: `calc(100% / ${slot.cols} - ${padLeft + padRight}px)`,
  }
}

/** Current-time line as a percentage of the timeline height, or null when outside it. */
export function nowPercent(now: Date, firstHour: number, lastHour: number): number | null {
  const total = (lastHour - firstHour + 1) * 60
  const pct = ((now.getHours() * 60 + now.getMinutes() - firstHour * 60) / total) * 100
  return pct >= 0 && pct <= 100 ? pct : null
}

/**
 * Where the phone's day view should open, in minutes since midnight: an hour before now on today (or before the first
 * event, if that's earlier), half an hour before the first timed event on other days, else 8 AM.
 */
export function scrollTarget(events: CalendarEvent[], isToday: boolean, now: Date): number {
  // The rest of an event from an earlier day starts at midnight only because the day does, so it doesn't count.
  const timed = events.filter((e) => !e.allDay && !carriedOver(e)).map((e) => e.start)
  const first = timed.length ? Math.min(...timed) : null
  if (isToday) {
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    return Math.max(0, Math.min(nowMinutes - 60, first === null ? Infinity : first - 30))
  }
  return first === null ? 8 * 60 : Math.max(0, first - 30)
}

/** Minimum rendered event height (24px at 56px/hr) in minutes, so focus gaps clear short blocks. */
const MIN_GAP_BLOCK_MINUTES = Math.ceil((24 / 56) * 60)

export type FreeGap = {
  start: number
  end: number
  minutes: number
  /** Visual top in minutes when the preceding event's minimum rendered height extends past `start`. */
  visualStart?: number
}

/** Open stretches of at least `minMinutes` strictly between visible timed events on a day. */
export function freeGaps(events: CalendarEvent[], minMinutes = 60): FreeGap[] {
  const intervals: { start: number; end: number; visualEnd: number }[] = []
  for (const e of events) {
    if (e.allDay) continue
    const start = Math.max(0, e.start)
    const end = Math.min(1440, e.end)
    if (end > start) {
      const visualEnd = Math.min(1440, Math.max(end, start + MIN_GAP_BLOCK_MINUTES))
      intervals.push({ start, end, visualEnd })
    }
  }
  if (intervals.length < 2) return []
  intervals.sort((a, b) => a.start - b.start || a.end - b.end)

  const merged: { start: number; end: number; visualEnd: number }[] = [intervals[0]]
  for (let i = 1; i < intervals.length; i++) {
    const cur = intervals[i]
    const prev = merged[merged.length - 1]
    if (cur.start <= prev.end) {
      prev.end = Math.max(prev.end, cur.end)
      prev.visualEnd = Math.max(prev.visualEnd, cur.visualEnd)
    } else {
      merged.push(cur)
    }
  }

  const gaps: FreeGap[] = []
  for (let i = 1; i < merged.length; i++) {
    const start = merged[i - 1].end
    const end = merged[i].start
    const minutes = end - start
    if (minutes >= minMinutes) {
      const visualStart = Math.min(end, merged[i - 1].visualEnd)
      gaps.push(visualStart > start ? { start, end, minutes, visualStart } : { start, end, minutes })
    }
  }
  return gaps
}

/** Label for an open focus block on the day timeline, e.g. "Free · 1h", "Free · 1h 55m". */
export function gapLabel(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `Free · ${m}m`
  return m === 0 ? `Free · ${h}h` : `Free · ${h}h ${m}m`
}

/** Position of a focus-gap box inside a timeline spanning `firstHour`..`lastHour`, inset vertically by `inset` px. */
export function gapStyle(gap: FreeGap, firstHour = 0, lastHour = 23, inset = 4): CSSProperties {
  const total = (lastHour - firstHour + 1) * 60
  const topStart = Math.min(gap.end, Math.max(gap.start, gap.visualStart ?? gap.start))
  const span = Math.max(0, gap.end - topStart)
  return {
    top: `calc(${((topStart - firstHour * 60) / total) * 100}% + ${inset}px)`,
    height: span > 0 ? `calc(${(span / total) * 100}% - ${inset * 2}px)` : '0px',
  }
}
