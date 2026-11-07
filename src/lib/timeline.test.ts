import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../data/types'
import { clockLabel, hourLabel, layoutDay, nowPercent, scrollTarget } from './timeline'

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
  })
})
