import { describe, expect, it } from 'vitest'
import { CALENDAR_COLORS, CALENDAR_NAMES, isBackground } from './calendars'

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
})
