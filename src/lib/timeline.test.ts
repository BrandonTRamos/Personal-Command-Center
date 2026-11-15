import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../data/types'
import { blockStyle, clockLabel, hourLabel, hourRange, layoutDay, listTime, nowPercent, scrollTarget } from './timeline'

const event = (o: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e',
  date: '2026-11-07',
  time: '',
  allDay: false,
  start: 0,
  end: 0,
  title: 'E',
  where: '',
  calendar: 'Work',
  ...o,
})

describe('timeline', () => {
  it('labels hours and times', () => {
    expect([0, 9, 12, 18].map(hourLabel)).toEqual(['12 AM', '9 AM', '12 PM', '6 PM'])
    expect(clockLabel(9 * 60 + 30)).toBe('9:30 AM')
    expect(clockLabel(14 * 60)).toBe('2 PM')
  })

  it('puts overlapping events side by side and the rest full width', () => {
    const slots = layoutDay([
      event({ id: 'a', start: 9 * 60, end: 10 * 60 }),
      event({ id: 'b', start: 9 * 60 + 30, end: 11 * 60 }),
      event({ id: 'c', start: 13 * 60, end: 14 * 60 }),
    ])
    expect(slots.get('a')).toEqual({ col: 0, cols: 2 })
    expect(slots.get('b')).toEqual({ col: 1, cols: 2 })
    expect(slots.get('c')).toEqual({ col: 0, cols: 1 })
  })

  it('places the now line only inside the shown hours', () => {
    expect(nowPercent(new Date(2026, 10, 7, 12, 0), 0, 23)).toBe(50)
    expect(nowPercent(new Date(2026, 10, 7, 7, 0), 8, 18)).toBeNull()
  })

  it('opens the day view near now on today, else before the first event, else at 8 AM', () => {
    const now = new Date(2026, 10, 7, 14, 0)
    const events = [event({ start: 10 * 60, end: 11 * 60 }), event({ allDay: true })]
    expect(scrollTarget(events, true, now)).toBe(9 * 60 + 30)
    expect(scrollTarget([event({ start: 18 * 60 })], true, now)).toBe(13 * 60)
    expect(scrollTarget(events, false, now)).toBe(9 * 60 + 30)
    expect(scrollTarget([], false, now)).toBe(8 * 60)
    // The rest of yesterday's late event doesn't drag the view to midnight.
    const span = { startsAt: new Date(2026, 10, 6, 20).toISOString(), endsAt: new Date(2026, 10, 8, 11).toISOString() }
    const carried = event({ start: 0, end: 1440, span })
    expect(scrollTarget([carried, event({ start: 10 * 60 })], false, now)).toBe(9 * 60 + 30)
    expect(scrollTarget([carried], false, now)).toBe(8 * 60)
  })

  it('keeps the rest of an earlier day’s event from stretching the week grid back to midnight', () => {
    const span = { startsAt: new Date(2026, 10, 6, 20).toISOString(), endsAt: new Date(2026, 10, 7, 11).toISOString() }
    const carried = event({ start: 0, end: 11 * 60, span })
    expect(hourRange([carried, event({ start: 9 * 60, end: 10 * 60 })], 8, 18)).toEqual([8, 18])
    // Drawn from the grid's first hour to its real end.
    expect(blockStyle(carried, 8, 18, undefined, 0, 0, 0)).toMatchObject({ top: '0%', height: `calc(${(180 / 660) * 100}% - 2px)` })
    expect(hourRange([event({ start: 6 * 60, end: 7 * 60 })], 8, 18)).toEqual([6, 18])
    // One ending before the grid's first hour widens it just enough to show its last hour.
    expect(hourRange([event({ start: 0, end: 2 * 60, span })], 8, 18)).toEqual([1, 18])
  })

  it('gives list rows a short time that makes sense for each day of an event past midnight', () => {
    const span = { startsAt: new Date(2026, 10, 5, 22).toISOString(), endsAt: new Date(2026, 10, 7, 2).toISOString() }
    expect(listTime(event({ start: 9 * 60 + 30, end: 10 * 60 }))).toBe('9:30 AM')
    expect(listTime(event({ allDay: true }))).toBe('All day')
    expect(listTime(event({ date: '2026-11-05', start: 22 * 60, end: 1440, span }))).toBe('10 PM')
    expect(listTime(event({ date: '2026-11-06', start: 0, end: 1440, span }))).toBe('All day')
    expect(listTime(event({ date: '2026-11-07', start: 0, end: 120, span }))).toBe('Until 2\u00a0AM')
  })
})
