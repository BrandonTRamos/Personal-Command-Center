import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../data/types'
import {
  blockStyle,
  clockLabel,
  freeGaps,
  gapLabel,
  gapStyle,
  hourLabel,
  hourRange,
  layoutDay,
  weekColumns,
  listTime,
  nowPercent,
  scrollTarget,
} from './timeline'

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

  it('reserves tap space for every lane, including short meetings whose visible blocks would collide', () => {
    const [busy, quiet] = weekColumns(
      ['2026-11-07', '2026-11-08'],
      [
        event({ id: 'early', start: 540, end: 550 }),
        event({ id: 'later', start: 585, end: 595 }),
        event({ id: 'long', start: 530, end: 610 }),
        event({ id: 'day', allDay: true }),
      ],
    )
    expect(busy.dayEvents.map((e) => e.id)).toEqual(['early', 'later', 'long'])
    expect(busy.slots.get('later')).toEqual({ col: 2, cols: 3 })
    expect(busy.minimum).toBeGreaterThanOrEqual(3 * (44 + 6) + 1)
    expect(quiet.dayEvents).toEqual([])
    expect(quiet.minimum).toBeLessThan(busy.minimum)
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

  it('shows the rest of an earlier day’s event in the week grid from midnight', () => {
    const span = { startsAt: new Date(2026, 10, 6, 22).toISOString(), endsAt: new Date(2026, 10, 7, 2).toISOString() }
    const carried = event({ start: 0, end: 2 * 60, span })
    expect(hourRange([carried, event({ start: 9 * 60, end: 10 * 60 })], 8, 18)).toEqual([0, 18])
    expect(blockStyle(carried, 0, 18, undefined, 0, 0, 0)).toMatchObject({
      top: '0%',
      height: `calc(${(120 / 1140) * 100}% - 2px)`,
    })
  })

  it('gives list rows a short time that makes sense for each day of an event past midnight', () => {
    const span = { startsAt: new Date(2026, 10, 5, 22).toISOString(), endsAt: new Date(2026, 10, 7, 2).toISOString() }
    expect(listTime(event({ start: 9 * 60 + 30, end: 10 * 60 }))).toBe('9:30 AM')
    expect(listTime(event({ allDay: true }))).toBe('All day')
    expect(listTime(event({ date: '2026-11-05', start: 22 * 60, end: 1440, span }))).toBe('10 PM')
    expect(listTime(event({ date: '2026-11-06', start: 0, end: 1440, span }))).toBe('All day')
    expect(listTime(event({ date: '2026-11-07', start: 0, end: 120, span }))).toBe('Until 2\u00a0AM')
  })

  it('formats focus gap durations with hours and optional minutes', () => {
    expect(gapLabel(60)).toBe('Free · 1h')
    expect(gapLabel(90)).toBe('Free · 1h 30m')
    expect(gapLabel(115)).toBe('Free · 1h 55m')
    expect(gapLabel(120)).toBe('Free · 2h')
    expect(gapLabel(45)).toBe('Free · 45m')
  })

  it('returns no focus gaps for empty days, single timed events, or all-day-only events', () => {
    expect(freeGaps([])).toEqual([])
    expect(freeGaps([event({ id: 'a', start: 9 * 60, end: 10 * 60 })])).toEqual([])
    expect(
      freeGaps([
        event({ id: 'ad', allDay: true, start: 0, end: 1440 }),
        event({ id: 'a', start: 9 * 60, end: 10 * 60 }),
      ]),
    ).toEqual([])
  })

  it('emits focus gaps >= 60 minutes strictly between timed events and omits shorter or back-to-back gaps', () => {
    // Unsorted events: 9:00-9:30, 10:29-11:00 (59m gap -> omit), 11:00-12:00 (back-to-back -> omit),
    // 13:00-14:00 (60m exact -> include), 15:55-16:30 (115m -> include).
    const events = [
      event({ id: 'e', start: 15 * 60 + 55, end: 16 * 60 + 30 }),
      event({ id: 'b', start: 10 * 60 + 29, end: 11 * 60 }),
      event({ id: 'a', start: 9 * 60, end: 9 * 60 + 30 }),
      event({ id: 'd', start: 13 * 60, end: 14 * 60 }),
      event({ id: 'c', start: 11 * 60, end: 12 * 60 }),
    ]
    expect(freeGaps(events)).toEqual([
      { start: 12 * 60, end: 13 * 60, minutes: 60 },
      { start: 14 * 60, end: 15 * 60 + 55, minutes: 115 },
    ])
    // Custom minMinutes threshold
    expect(freeGaps(events, 90)).toEqual([{ start: 14 * 60, end: 15 * 60 + 55, minutes: 115 }])
  })

  it('merges overlapping and touching events before computing gaps', () => {
    // 9:00-13:00 encloses 9:30-10:00 and overlaps 12:30-13:30; next event starts 15:00-16:00 -> single gap 13:30-15:00.
    // 16:00-17:00 touches 15:00-16:00; 19:00-24:00 overlaps 20:00-20:30 -> single gap 17:00-19:00.
    const events = [
      event({ id: 'long', start: 9 * 60, end: 13 * 60 }),
      event({ id: 'nested', start: 9 * 60 + 30, end: 10 * 60 }),
      event({ id: 'tail', start: 12 * 60 + 30, end: 13 * 60 + 30 }),
      event({ id: 'mid1', start: 15 * 60, end: 16 * 60 }),
      event({ id: 'mid2', start: 16 * 60, end: 17 * 60 }),
      event({ id: 'camp', start: 19 * 60, end: 24 * 60 }),
      event({ id: 'pickup', start: 20 * 60, end: 20 * 60 + 30 }),
    ]
    expect(freeGaps(events)).toEqual([
      { start: 13 * 60 + 30, end: 15 * 60, minutes: 90 },
      { start: 17 * 60, end: 19 * 60, minutes: 120 },
    ])
  })

  it('clamps intervals to [0, 1440] and ignores invalid or zero-length intervals', () => {
    const events = [
      event({ id: 'before', start: -60, end: -10 }),
      event({ id: 'zero', start: 8 * 60, end: 8 * 60 }),
      event({ id: 'inverted', start: 11 * 60, end: 10 * 60 }),
      event({ id: 'early', start: -30, end: 1 * 60 }),
      event({ id: 'late', start: 22 * 60, end: 25 * 60 }),
      event({ id: 'after', start: 1500, end: 1600 }),
    ]
    expect(freeGaps(events)).toEqual([{ start: 1 * 60, end: 22 * 60, minutes: 21 * 60 }])
  })

  it('positions focus gaps inside the timeline with a vertical inset', () => {
    expect(gapStyle({ start: 12 * 60, end: 13 * 60, minutes: 60 })).toEqual({
      top: 'calc(50% + 4px)',
      height: `calc(${(60 / 1440) * 100}% - 8px)`,
    })
    expect(gapStyle({ start: 10 * 60, end: 12 * 60, minutes: 120 }, 8, 17, 2)).toEqual({
      top: 'calc(20% + 2px)',
      height: 'calc(20% - 4px)',
    })
  })

  it('preserves exact free time after a 15-minute event while clearing its 24px minimum block height', () => {
    const [gap] = freeGaps([
      event({ id: 'standup', start: 9 * 60 + 30, end: 9 * 60 + 45 }),
      event({ id: 'review', start: 14 * 60, end: 15 * 60 }),
    ])
    const expectedVisualStart = 9 * 60 + 30 + Math.ceil((24 / 56) * 60)
    expect(gap).toEqual({
      start: 9 * 60 + 45,
      end: 14 * 60,
      minutes: 255,
      visualStart: expectedVisualStart,
    })
    expect(gapLabel(gap.minutes)).toBe('Free · 4h 15m')
    expect(gapStyle(gap)).toEqual({
      top: `calc(${(expectedVisualStart / 1440) * 100}% + 4px)`,
      height: `calc(${((14 * 60 - expectedVisualStart) / 1440) * 100}% - 8px)`,
    })
    // Clamped safely when visualStart reaches gap.end
    expect(gapStyle({ start: 10 * 60, end: 10 * 60 + 10, minutes: 10, visualStart: 10 * 60 + 20 })).toEqual({
      top: `calc(${((10 * 60 + 10) / 1440) * 100}% + 4px)`,
      height: '0px',
    })
  })
})
