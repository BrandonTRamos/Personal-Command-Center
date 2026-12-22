import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../data/types'
import {
  countdown,
  eventsLabel,
  firstToStart,
  isOutOfOffice,
  startsAfter,
  tasksDueLabel,
  upNext,
  upNextMeta,
} from './daySummary'

const event = (o: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e',
  date: '2026-11-10',
  time: '',
  allDay: false,
  start: 0,
  end: 0,
  title: 'E',
  where: '',
  calendar: 'Work',
  ...o,
})

describe('day summary', () => {
  const afternoon = new Date(2026, 10, 10, 13, 40)

  it('preserves the original order for tied future starts and prefers the last tied running event', () => {
    const events = ['first', 'second'].map((id) => event({ id, start: 810, end: 855 }))
    expect(upNext(events, '2026-11-10', new Date(2026, 10, 10, 13))?.event.id).toBe('first')
    expect(upNext(events, '2026-11-10', afternoon)?.event.id).toBe('second')
  })

  it('counts the tasks due beside the late ones', () => {
    expect(tasksDueLabel(3, 2)).toBe('3 tasks due')
    expect(tasksDueLabel(1, 0)).toBe('1 task due')
    expect(tasksDueLabel(0, 0)).toBe('No tasks due')
    // "No tasks due" beside "2 late" would contradict itself.
    expect(tasksDueLabel(0, 2)).toBeNull()
  })

  it("counts the day's timed events, and says nothing with none", () => {
    const day = '2026-11-10'
    const birthday = event({ allDay: true })
    expect(eventsLabel([event({}), event({}), birthday, event({ date: '2026-11-11' })], day)).toBe('2 events')
    expect(eventsLabel([event({})], day)).toBe('1 event')
    expect(eventsLabel([birthday], day)).toBeNull()
  })

  it('counts down in minutes, then hours and minutes', () => {
    expect([0, 5, 60, 116, 120].map(countdown)).toEqual(['in 1 min', 'in 5 min', 'in 1h', 'in 1h 56m', 'in 2h'])
  })

  it("finds what's on now, else what's next today", () => {
    const events = [
      event({ id: 'done', start: 9 * 60, end: 10 * 60 }),
      event({ id: 'now', start: 13 * 60, end: 14 * 60 }),
      event({ id: 'next', start: 15 * 60, end: 16 * 60 }),
      event({ id: 'allday', allDay: true }),
      event({ id: 'tomorrow', date: '2026-11-11', start: 14 * 60, end: 15 * 60 }),
    ]
    expect(upNext(events, '2026-11-10', afternoon)).toMatchObject({ event: { id: 'now' }, now: true, minutes: 20 })
    const later = new Date(2026, 10, 10, 14, 30)
    expect(upNext(events, '2026-11-10', later)).toMatchObject({ event: { id: 'next' }, now: false, minutes: 30 })
    expect(upNext(events, '2026-11-10', new Date(2026, 10, 10, 17))).toBeNull()
  })

  it('names what starts after the event on now or next', () => {
    const now = event({ id: 'now', start: 13 * 60, end: 14 * 60 })
    const next = event({ id: 'next', start: 15 * 60, end: 16 * 60 })
    const tied = event({ id: 'tied', start: 15 * 60, end: 17 * 60 })
    const others = [
      event({ id: 'allday', allDay: true }),
      event({ id: 'done', start: 9 * 60, end: 10 * 60 }),
      event({ id: 'overlapping', start: 12 * 60, end: 18 * 60 }),
      event({ id: 'tomorrow', date: '2026-11-11', start: 14 * 60, end: 15 * 60 }),
    ]
    const today = '2026-11-10'
    expect(startsAfter([tied, next, now, ...others], now, today, afternoon)?.id).toBe('tied')
    expect(startsAfter([next, now, ...others], now, today, afternoon)?.id).toBe('next')
    expect(startsAfter([next, tied, ...others], next, today, afternoon)?.id).toBe('tied')
    expect(startsAfter([now, ...others], now, today, afternoon)).toBeUndefined()
  })

  it('treats the after-midnight part of a late event as on now, counting down to its real end', () => {
    const span = { startsAt: new Date(2026, 10, 9, 22).toISOString(), endsAt: new Date(2026, 10, 10, 2).toISOString() }
    const late = event({ id: 'late', start: 0, end: 120, span })
    expect(upNext([late], '2026-11-10', new Date(2026, 10, 10, 1, 15))).toMatchObject({
      event: { id: 'late' },
      now: true,
      minutes: 45,
    })
    const trip = event({ id: 'trip', date: '2026-11-09', start: 22 * 60, end: 1440, span })
    expect(upNext([trip], '2026-11-09', new Date(2026, 10, 9, 23))).toMatchObject({ now: true, minutes: 180 })
  })

  it('shows the middle day of a multi-day trip as on now all day, until a meeting is on', () => {
    const span = { startsAt: new Date(2026, 10, 9, 15).toISOString(), endsAt: new Date(2026, 10, 11, 11).toISOString() }
    const middle = event({ id: 'trip', start: 0, end: 1440, span })
    const meeting = event({ id: 'call', start: 15 * 60, end: 16 * 60 })
    // 1:40 PM Tuesday to 11 AM Wednesday.
    expect(upNext([middle, meeting], '2026-11-10', afternoon)).toMatchObject({
      event: { id: 'trip' },
      now: true,
      minutes: 21 * 60 + 20,
    })
    expect(upNext([middle, meeting], '2026-11-10', new Date(2026, 10, 10, 15, 30))).toMatchObject({
      event: { id: 'call' },
      now: true,
      minutes: 30,
    })
    expect(upNext([middle], '2026-11-10', new Date(2026, 10, 10, 7))).toMatchObject({
      event: { id: 'trip' },
      now: true,
    })
  })

  it('names the first event to start on a day, skipping the rest of an earlier one', () => {
    const span = { startsAt: new Date(2026, 10, 9, 22).toISOString(), endsAt: new Date(2026, 10, 10, 2).toISOString() }
    const events = [
      event({ id: 'allday', allDay: true }),
      event({ id: 'late', start: 0, end: 120, span }),
      event({ id: 'call', start: 600, end: 660 }),
    ]
    expect(firstToStart(events)?.id).toBe('call')
    expect(firstToStart(events.slice(0, 2))).toBeUndefined()
  })

  it('spots out-of-office blocks on the work calendar', () => {
    const ooo = (title: string, o: Partial<CalendarEvent> = {}) => isOutOfOffice(event({ title, ...o }))
    const yes = [
      'OOO',
      'ooo',
      'Brandon - OOO',
      'OOO: vacation',
      'OOF',
      'PTO',
      'Out of office',
      'Out of the Office',
      'out-of-office',
    ]
    for (const t of yes) expect(ooo(t)).toBe(true)
    for (const t of ['Zoom call', 'Foood truck', 'Office hours', 'Outcome review', 'Laptop']) expect(ooo(t)).toBe(false)
    expect(ooo('OOO', { calendar: 'Personal' })).toBe(false)
    const copies = [
      { id: 'a', calendar: 'Family' as const, title: 'OOO', time: '' },
      { id: 'b', calendar: 'Work' as const, title: 'OOO', time: '' },
    ]
    expect(ooo('OOO', { calendar: 'Family', copies })).toBe(true)
  })
})

describe('upNextMeta', () => {
  it('reads the time, the calendar and the place', () => {
    expect(upNextMeta(event({ time: '9:15 – 10:05 AM', calendar: 'Work', where: 'Google Meet' }))).toBe(
      '9:15 – 10:05 AM · Work · Google Meet',
    )
  })

  it('leaves out an empty place', () => {
    expect(upNextMeta(event({ time: '2:00 – 2:45 PM', calendar: 'Family', where: '' }))).toBe('2:00 – 2:45 PM · Family')
  })

  it('names the calendar once when the place says the same, ignoring case and spacing', () => {
    expect(upNextMeta(event({ time: '2:00 – 2:45 PM', calendar: 'Work', where: ' work ' }))).toBe(
      '2:00 – 2:45 PM · Work',
    )
  })
})
