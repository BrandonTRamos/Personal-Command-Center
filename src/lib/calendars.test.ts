import { describe, expect, it } from 'vitest'
import { CALENDAR_COLORS, CALENDAR_NAMES, isBackground, matchesCalendarFilter } from './calendars'

describe('calendars', () => {
  it('has a distinct colour for every calendar', () => {
    expect(new Set(CALENDAR_NAMES.map((n) => CALENDAR_COLORS[n])).size).toBe(CALENDAR_NAMES.length)
  })

  it('treats birthdays and holidays as background days', () => {
    expect(['Birthdays', 'Holidays', 'Family', 'Work'].map((calendar) => isBackground({ calendar: calendar as never }))).toEqual([
      true,
      true,
      false,
      false,
    ])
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
})
