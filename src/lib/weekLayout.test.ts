import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../data/types'
import { toCalendarEvents, type EventRecord } from './events'
import { mergeEvents } from './mergeEvents'
import { layoutWeek, weekScrollTarget } from './weekLayout'

// Monday, December 7 to Sunday, December 13, 2026.
const WEEK = Array.from({ length: 7 }, (_, i) => `2026-12-${String(i + 7).padStart(2, '0')}`)
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString()
const record = (o: Partial<EventRecord>): EventRecord => ({
  id: 'e',
  calendar: 'Work',
  title: 'Event',
  allDay: false,
  startsAt: at(7, 9),
  endsAt: at(7, 10),
  ...o,
})
const events = (...records: Partial<EventRecord>[]) => mergeEvents(toCalendarEvents(records.map(record)), [])
const shape = (list: CalendarEvent[]) =>
  layoutWeek(WEEK, list).bars.map(({ event, from, days, lane, time }) => ({
    title: event.title,
    from,
    days,
    lane,
    time: time?.replaceAll('\u00a0', ' '),
  }))

describe('layoutWeek', () => {
  it('draws a timed event that crosses midnight as one bar with its real times', () => {
    const list = events({ title: 'Migration', startsAt: at(10, 22), endsAt: at(11, 2, 30) })
    expect(shape(list)).toEqual([{ title: 'Migration', from: 3, days: 2, lane: 0, time: 'Thu 10 PM – Fri 2:30 AM' }])
    expect(layoutWeek(WEEK, list).blocks).toEqual([])
  })

  it('keeps an event that ends at exactly midnight as a block on its one day', () => {
    const { bars, blocks } = layoutWeek(WEEK, events({ startsAt: at(8, 20), endsAt: at(9, 0) }))
    expect(bars).toEqual([])
    expect(blocks.map((e) => [e.date, e.start, e.end])).toEqual([['2026-12-08', 1200, 1440]])
    expect(shape(events({ startsAt: at(8, 20), endsAt: at(10, 0) }))).toMatchObject([
      { from: 1, days: 2, time: 'Tue 8 PM – Thu 12 AM' },
    ])
  })

  it('cuts bars at the edges of the week and keeps their real times', () => {
    expect(
      shape(
        events(
          { id: 'before', title: 'Trip', startsAt: at(4, 15), endsAt: at(8, 11) },
          { id: 'after', title: 'Night work', startsAt: at(13, 22), endsAt: at(14, 2) },
          { id: 'long', title: 'Cruise', startsAt: at(5, 9), endsAt: at(16, 17) },
        ),
      ),
    ).toMatchObject([
      { title: 'Cruise', from: 0, days: 7, time: 'Dec 5, 9 AM – Dec 16, 5 PM' },
      { title: 'Trip', from: 0, days: 2, time: 'Fri 3 PM – Tue 11 AM' },
      { title: 'Night work', from: 6, days: 1, time: 'Sun 10 PM – Mon 2 AM' },
    ])
  })

  it('joins the days of an all-day event but not separate events that repeat daily', () => {
    expect(shape(events({ title: 'Offsite', allDay: true, startsAt: '2026-12-08', endsAt: '2026-12-11' }))).toEqual([
      { title: 'Offsite', from: 1, days: 3, lane: 0, time: undefined },
    ])
    expect(
      shape(
        events(
          { id: 'oncall_20261208', allDay: true, startsAt: '2026-12-08', endsAt: '2026-12-09' },
          { id: 'oncall_20261209', allDay: true, startsAt: '2026-12-09', endsAt: '2026-12-10' },
        ),
      ),
    ).toMatchObject([
      { from: 1, days: 1, lane: 0 },
      { from: 2, days: 1, lane: 0 },
    ])
  })

  it('stacks bars that share a day and reuses a row once it is free', () => {
    const bars = shape(
      events(
        { id: 'b', title: 'Birthday', allDay: true, startsAt: '2026-12-11', endsAt: '2026-12-12' },
        { id: 't', title: 'Trip', startsAt: at(11, 15), endsAt: at(13, 11) },
        { id: 'm', title: 'Migration', startsAt: at(10, 22), endsAt: at(11, 2) },
        { id: 'h', title: 'Holiday', allDay: true, startsAt: '2026-12-12', endsAt: '2026-12-13' },
      ),
    )
    expect(bars.map((b) => [b.title, b.lane])).toEqual([
      ['Migration', 0],
      ['Trip', 1],
      ['Birthday', 2],
      ['Holiday', 0],
    ])
  })

  it('joins a merged event across days, with every calendar and its whole time', () => {
    const list = events(
      { id: 'home', calendar: 'Family', title: 'Harbor launch', startsAt: at(10, 22), endsAt: at(12, 3) },
      { id: 'outlook:x', calendar: 'Work', title: 'Harbor', startsAt: at(10, 22), endsAt: at(10, 23) },
    )
    const { bars, blocks } = layoutWeek(WEEK, list)
    expect(blocks).toEqual([])
    expect(shape(list)).toEqual([{ title: 'Harbor', from: 3, days: 3, lane: 0, time: 'Thu 10 PM – Sat 3 AM' }])
    expect(bars[0].event.copies?.map((c) => c.calendar)).toEqual(['Work', 'Family'])
    expect(bars[0].parts).toHaveLength(3)

    // The copy that shares a day may come after the first day.
    const later = events(
      {
        id: 'home',
        calendar: 'Family',
        title: 'Harbor trip',
        allDay: true,
        startsAt: '2026-12-07',
        endsAt: '2026-12-10',
      },
      { id: 'work', calendar: 'Work', title: 'Harbor', allDay: true, startsAt: '2026-12-08', endsAt: '2026-12-09' },
    )
    expect(shape(later)).toMatchObject([{ title: 'Harbor', from: 0, days: 3 }])
    expect(layoutWeek(WEEK, later).bars[0].event.copies).toHaveLength(2)
  })

  it('widens the hours for early and late events within one day, never for bars', () => {
    const overnight = { id: 'm', startsAt: at(10, 22), endsAt: at(11, 2) }
    expect(layoutWeek(WEEK, events(overnight, {})).hours).toEqual([7, 18])
    expect(layoutWeek(WEEK, []).hours).toEqual([7, 18])
    expect(layoutWeek(WEEK, events(overnight, { startsAt: at(8, 5, 30), endsAt: at(8, 6) })).hours).toEqual([5, 18])
    expect(layoutWeek(WEEK, events({ startsAt: at(8, 20), endsAt: at(8, 21, 30) })).hours).toEqual([7, 21])
  })

  it('opens near now this week, else near the first event', () => {
    const overnight = { id: 'm', startsAt: at(10, 22), endsAt: at(11, 2) }
    const standup = { id: 's', startsAt: at(11, 9, 30), endsAt: at(11, 9, 45) }
    const list = events(overnight, standup, { id: 'x', startsAt: at(8, 8), endsAt: at(8, 9) })
    const { blocks } = layoutWeek(WEEK, list)
    expect(weekScrollTarget(blocks, WEEK, new Date(2026, 11, 11, 9, 41))).toBe(8 * 60 + 41)
    expect(weekScrollTarget(blocks, WEEK, new Date(2026, 11, 20, 9, 41))).toBe(7 * 60 + 30)
    expect(weekScrollTarget([], WEEK, new Date(2026, 11, 20, 9, 41))).toBe(8 * 60)
  })
})
