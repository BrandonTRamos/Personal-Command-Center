import { describe, expect, it } from 'vitest'
import type { CalendarName } from '../data/types'
import { CALENDAR_COLORS, CALENDAR_NAMES, isBackground, matchesCalendarFilter, mergedLabel } from './calendars'

describe('calendars', () => {
  it('has a distinct colour for every calendar', () => {
    expect(new Set(CALENDAR_NAMES.map((n) => CALENDAR_COLORS[n])).size).toBe(CALENDAR_NAMES.length)
  })

  it('treats birthdays and holidays as background days', () => {
    expect(
      ['Birthdays', 'Holidays', 'Family', 'Work'].map((calendar) => isBackground({ calendar: calendar as never })),
    ).toEqual([true, true, false, false])
  })

  it('matches all events when filter is null and filters single-calendar events', () => {
    const work = { calendar: 'Work' as const }
    expect(matchesCalendarFilter(work, null)).toBe(true)
    expect(matchesCalendarFilter(work, 'Work')).toBe(true)
    expect(matchesCalendarFilter(work, 'Family')).toBe(false)
  })

  it('matches merged events whenever any copy belongs to the active calendar', () => {
    const merged = {
      calendar: 'Work' as const,
      copies: [
        { id: '1', calendar: 'Work' as const, title: 'Kickoff', time: '4:30 – 5:30 PM' },
        { id: '2', calendar: 'Family' as const, title: 'Kickoff', time: '4:30 – 5:30 PM' },
      ],
    }
    expect(matchesCalendarFilter(merged, null)).toBe(true)
    expect(matchesCalendarFilter(merged, 'Work')).toBe(true)
    expect(matchesCalendarFilter(merged, 'Family')).toBe(true)
    expect(matchesCalendarFilter(merged, 'Personal')).toBe(false)
  })

  // mergedLabel reads only each copy's calendar, so a row lists the copies' calendars in the order given.
  it.each<{ name: string; calendars?: CalendarName[]; label: string | null }>([
    { name: 'no copies', label: null },
    { name: 'an empty copies list', calendars: [], label: null },
    { name: 'a single copy', calendars: ['Work'], label: null },
    { name: 'two copies on one calendar', calendars: ['Work', 'Work'], label: null },
    { name: 'Work and Family', calendars: ['Work', 'Family'], label: 'Work + Family' },
    { name: 'Personal and Family', calendars: ['Personal', 'Family'], label: 'Personal + Family' },
    { name: 'three calendars', calendars: ['Work', 'Personal', 'Family'], label: 'Work + 2' },
    { name: 'four calendars', calendars: ['Work', 'Personal', 'Family', 'Holidays'], label: 'Work + 3' },
    { name: 'Family before Work, sorted', calendars: ['Family', 'Work'], label: 'Work + Family' },
    { name: 'Family before Personal, sorted', calendars: ['Family', 'Personal'], label: 'Personal + Family' },
    { name: 'three calendars in reverse, sorted', calendars: ['Holidays', 'Family', 'Work'], label: 'Work + 2' },
    { name: 'a repeated calendar beside another', calendars: ['Work', 'Work', 'Family'], label: 'Work + Family' },
    { name: 'a repeated calendar among three', calendars: ['Work', 'Personal', 'Work', 'Family'], label: 'Work + 2' },
  ])('mergedLabel: $name', ({ calendars, label }) => {
    const copies = calendars?.map((calendar, i) => ({
      id: String(i + 1),
      calendar,
      title: 'Kickoff',
      time: '4:30 – 5:30 PM',
    }))
    expect(mergedLabel(copies ? { copies } : {})).toBe(label)
  })
})
