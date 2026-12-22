import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../data/types'
import { daySchedule, nowNote, scheduleNote } from './daySchedule'
import { toCalendarEvents } from './events'

const event = (id: string, start: number, end: number, more: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  date: '2026-12-21',
  time: '',
  allDay: false,
  start,
  end,
  title: id,
  where: '',
  calendar: 'Work',
  ...more,
})

// A trip from Friday 3 PM to Sunday 11 AM, as its three days.
const trip = toCalendarEvents([
  {
    id: 'trip',
    calendar: 'Family',
    title: 'Trip',
    location: 'Lake',
    allDay: false,
    startsAt: '2026-12-11T15:00:00-05:00',
    endsAt: '2026-12-13T11:00:00-05:00',
  },
])

const names = (events: CalendarEvent[]) =>
  daySchedule(events).rows.map((row) => ('event' in row ? row.event.id : row.gap.minutes))

describe('daySchedule', () => {
  it('lists the day in order with the free time between events', () => {
    expect(names([event('review', 900, 960), event('standup', 570, 585)])).toEqual(['standup', 315, 'review'])
  })

  it('puts free time after every event that overlaps before it', () => {
    const events = [event('long', 540, 720), event('short', 600, 630), event('late', 840, 870)]
    expect(names(events)).toEqual(['long', 'short', 120, 'late'])
  })

  it('leaves out short gaps and time before the first or after the last event', () => {
    expect(names([event('a', 600, 630), event('b', 675, 720)])).toEqual(['a', 'b'])
    expect(names([event('only', 600, 630)])).toEqual(['only'])
  })

  it('puts all-day events and the middle day of a trip above the list', () => {
    const birthday = event('birthday', 0, 0, { allDay: true })
    const { allDay, rows } = daySchedule([birthday, trip[1]])
    expect(allDay.map((e) => e.title)).toEqual(['birthday', 'Trip'])
    expect(rows).toEqual([])
  })

  it('gives no free time during a trip', () => {
    expect(names([trip[1], event('a', 540, 570), event('b', 900, 960)])).toEqual(['a', 'b'])
  })

  it('lists the first and last day of a trip at their times', () => {
    expect(daySchedule([trip[0]]).rows).toHaveLength(1)
    expect(daySchedule([trip[2]]).rows).toHaveLength(1)
  })
})

describe('scheduleNote', () => {
  it('gives the place and when it ends', () => {
    expect(scheduleNote(event('a', 570, 585, { where: 'Zoom' }))).toBe('Zoom · until 9:45 AM')
    expect(scheduleNote(event('a', 900, 960))).toBe('Until 4 PM')
    expect(scheduleNote(event('a', 1320, 1440))).toBe('Until midnight')
  })

  it('gives the real end of an event that runs past midnight', () => {
    expect(scheduleNote(trip[0])).toBe('Lake · until Sun 11 AM')
  })

  it('leaves the end to the time column on the last day', () => {
    expect(scheduleNote(trip[2])).toBe('Lake')
  })
})

describe('nowNote', () => {
  const at = (hour: number, minute: number) => new Date(2026, 11, 21, hour, minute)
  const standup = event('standup', 570, 585)

  it('says when the event that is on now ends', () => {
    expect(nowNote(standup, at(9, 41))).toBe('Now, ends in 4 min')
    expect(nowNote(standup, at(9, 30))).toBe('Now, ends in 15 min')
  })

  it('says nothing before it starts, once it ends, or on another day', () => {
    expect(nowNote(standup, at(9, 29))).toBeNull()
    expect(nowNote(standup, at(9, 45))).toBeNull()
    expect(nowNote({ ...standup, date: '2026-12-22' }, at(9, 41))).toBeNull()
  })

  it('counts to the real end of an event that runs past midnight', () => {
    const span = { startsAt: at(22, 0).toISOString(), endsAt: new Date(2026, 11, 22, 2).toISOString() }
    expect(nowNote(event('late', 1320, 1440, { span }), at(23, 0))).toBe('Now, ends in 3h')
  })
})
