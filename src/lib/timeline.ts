import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { carriedOver } from './events'

export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`

export function clockLabel(minutes: number): string {
  const h = Math.floor(minutes / 60),
    m = minutes % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

export function listTime(e: CalendarEvent): string {
  if (e.allDay || (carriedOver(e) && e.end >= 1440)) return 'All day'
  // Non-breaking space keeps "2 AM" together in narrow columns.
  return carriedOver(e) ? `Until ${clockLabel(e.end).replace(' ', '\u00a0')}` : clockLabel(e.start)
}

export function hourRange(events: CalendarEvent[], from: number, to: number): [number, number] {
  let first = from,
    last = to
  for (const e of events) {
    first = Math.min(first, Math.floor(e.start / 60))
    last = Math.max(last, Math.ceil(e.end / 60) - 1)
  }
  return [first, last]
}

export const hoursBetween = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => first + i)

const MIN_VISUAL_MINUTES = 45
export type Slot = { col: number; cols: number }
const FULL_WIDTH: Slot = { col: 0, cols: 1 }

export function layoutDay(events: CalendarEvent[], minMinutes = MIN_VISUAL_MINUTES): Map<string, Slot> {
  const sorted = [...events].sort((a, b) => a.start - b.start || a.end - b.end)
  const slots = new Map<string, Slot>()
  let cluster: { id: string; col: number }[] = [],
    colEnds: number[] = [],
    clusterEnd = -1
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
    } else colEnds[col] = end
    cluster.push({ id: e.id, col })
    clusterEnd = Math.max(clusterEnd, end)
  }
  flush()
  return slots
}

export const WEEK_HOUR = 51.5
export const WEEK_PAD = 3
export const WEEK_TARGET = 48 // full 44px target inside rounded corners

export function weekColumns(keys: string[], visible: CalendarEvent[]) {
  const minMinutes = Math.ceil((WEEK_TARGET / WEEK_HOUR) * 60)
  return keys.map((key) => {
    const dayEvents = visible.filter((e) => e.date === key && !e.allDay)
    const slots = layoutDay(dayEvents, minMinutes)
    const lanes = Math.max(1, ...Array.from(slots.values(), (slot) => slot.cols))
    return { key, dayEvents, slots, minimum: 1 + lanes * (WEEK_TARGET + 2 * WEEK_PAD) }
  })
}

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

export function nowPercent(now: Date, firstHour: number, lastHour: number): number | null {
  const pct = ((now.getHours() * 60 + now.getMinutes() - firstHour * 60) / ((lastHour - firstHour + 1) * 60)) * 100
  return pct >= 0 && pct <= 100 ? pct : null
}

export function scrollTarget(events: CalendarEvent[], isToday: boolean, now: Date): number {
  const timed = events.filter((e) => !e.allDay && !carriedOver(e)).map((e) => e.start)
  const first = timed.length ? Math.min(...timed) : null
  if (isToday)
    return Math.max(0, Math.min(now.getHours() * 60 + now.getMinutes() - 60, first === null ? Infinity : first - 30))
  return first === null ? 8 * 60 : Math.max(0, first - 30)
}

const MIN_GAP_BLOCK_MINUTES = Math.ceil((24 / 56) * 60)
export type FreeGap = { start: number; end: number; minutes: number; visualStart?: number }

export function freeGaps(events: CalendarEvent[], minMinutes = 60): FreeGap[] {
  const intervals: { start: number; end: number; visualEnd: number }[] = []
  for (const e of events) {
    if (e.allDay) continue
    const start = Math.max(0, e.start),
      end = Math.min(1440, e.end)
    if (end > start)
      intervals.push({ start, end, visualEnd: Math.min(1440, Math.max(end, start + MIN_GAP_BLOCK_MINUTES)) })
  }
  if (intervals.length < 2) return []
  intervals.sort((a, b) => a.start - b.start || a.end - b.end)
  const merged = [intervals[0]]
  for (let i = 1; i < intervals.length; i++) {
    const cur = intervals[i],
      prev = merged[merged.length - 1]
    if (cur.start <= prev.end) {
      prev.end = Math.max(prev.end, cur.end)
      prev.visualEnd = Math.max(prev.visualEnd, cur.visualEnd)
    } else merged.push(cur)
  }
  const gaps: FreeGap[] = []
  for (let i = 1; i < merged.length; i++) {
    const start = merged[i - 1].end,
      end = merged[i].start,
      minutes = end - start
    if (minutes >= minMinutes) {
      const visualStart = Math.min(end, merged[i - 1].visualEnd)
      gaps.push(visualStart > start ? { start, end, minutes, visualStart } : { start, end, minutes })
    }
  }
  return gaps
}

export function gapLabel(minutes: number): string {
  const h = Math.floor(minutes / 60),
    m = minutes % 60
  return h === 0 ? `Free · ${m}m` : m === 0 ? `Free · ${h}h` : `Free · ${h}h ${m}m`
}

export function gapStyle(gap: FreeGap, firstHour = 0, lastHour = 23, inset = 4): CSSProperties {
  const total = (lastHour - firstHour + 1) * 60
  const topStart = Math.min(gap.end, Math.max(gap.start, gap.visualStart ?? gap.start))
  const span = Math.max(0, gap.end - topStart)
  return {
    top: `calc(${((topStart - firstHour * 60) / total) * 100}% + ${inset}px)`,
    height: span > 0 ? `calc(${(span / total) * 100}% - ${inset * 2}px)` : '0px',
  }
}
