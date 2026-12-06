import { describe, expect, it } from 'vitest'
import { CALENDAR_COLORS, CALENDAR_NAMES, isBackground, matchesCalendarFilter, mergedLabel } from './calendars'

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

  it('returns null from mergedLabel for unmerged or single-copy events', () => {
    expect(mergedLabel({})).toBeNull()
    expect(mergedLabel({ copies: [] })).toBeNull()
    expect(
      mergedLabel({
        copies: [{ id: '1', calendar: 'Work', title: 'Standup', time: '9:30 – 9:45 AM' }],
      }),
    ).toBeNull()
  })

  it('joins two distinct calendars in copies priority order', () => {
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Work', title: 'Kickoff', time: '4:30 – 5:30 PM' },
          { id: '2', calendar: 'Family', title: 'Kickoff', time: '4:30 – 5:30 PM' },
        ],
      }),
    ).toBe('Work + Family')
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Personal', title: 'Farmers market', time: '10:00 – 11:30 AM' },
          { id: '2', calendar: 'Family', title: 'Farmers market', time: '10:00 – 11:30 AM' },
        ],
      }),
    ).toBe('Personal + Family')
  })

  it('summarizes three or more distinct calendars as "<First> + <N>"', () => {
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Work', title: 'Offsite', time: '9:00 AM – 5:00 PM' },
          { id: '2', calendar: 'Personal', title: 'Offsite', time: '9:00 AM – 5:00 PM' },
          { id: '3', calendar: 'Family', title: 'Offsite', time: '9:00 AM – 5:00 PM' },
        ],
      }),
    ).toBe('Work + 2')
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Work', title: 'Holiday', time: 'All day' },
          { id: '2', calendar: 'Personal', title: 'Holiday', time: 'All day' },
          { id: '3', calendar: 'Family', title: 'Holiday', time: 'All day' },
          { id: '4', calendar: 'Holidays', title: 'Holiday', time: 'All day' },
        ],
      }),
    ).toBe('Work + 3')
  })

  it('sorts unsorted copies by calendar priority order in mergedLabel', () => {
    expect(
      mergedLabel({
        copies: [
          { id: '2', calendar: 'Family', title: 'Kickoff', time: '4:30 – 5:30 PM' },
          { id: '1', calendar: 'Work', title: 'Kickoff', time: '4:30 – 5:30 PM' },
        ],
      }),
    ).toBe('Work + Family')
    expect(
      mergedLabel({
        copies: [
          { id: '2', calendar: 'Family', title: 'Farmers market', time: '10:00 – 11:30 AM' },
          { id: '1', calendar: 'Personal', title: 'Farmers market', time: '10:00 – 11:30 AM' },
        ],
      }),
    ).toBe('Personal + Family')
    expect(
      mergedLabel({
        copies: [
          { id: '3', calendar: 'Holidays', title: 'Offsite', time: '9:00 AM – 5:00 PM' },
          { id: '2', calendar: 'Family', title: 'Offsite', time: '9:00 AM – 5:00 PM' },
          { id: '1', calendar: 'Work', title: 'Offsite', time: '9:00 AM – 5:00 PM' },
        ],
      }),
    ).toBe('Work + 2')
  })

  it('deduplicates repeated calendar names in mergedLabel', () => {
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Work', title: 'Sync', time: '9:00 – 10:00 AM' },
          { id: '2', calendar: 'Work', title: 'Sync', time: '9:00 – 10:00 AM' },
        ],
      }),
    ).toBeNull()
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Work', title: 'Kickoff', time: '4:30 – 5:30 PM' },
          { id: '2', calendar: 'Work', title: 'Kickoff (dup)', time: '4:30 – 5:30 PM' },
          { id: '3', calendar: 'Family', title: 'Kickoff', time: '4:30 – 5:30 PM' },
        ],
      }),
    ).toBe('Work + Family')
    expect(
      mergedLabel({
        copies: [
          { id: '1', calendar: 'Work', title: 'Trip', time: '9:00 AM – 5:00 PM' },
          { id: '2', calendar: 'Personal', title: 'Trip', time: '9:00 AM – 5:00 PM' },
          { id: '3', calendar: 'Work', title: 'Trip (dup)', time: '9:00 AM – 5:00 PM' },
          { id: '4', calendar: 'Family', title: 'Trip', time: '9:00 AM – 5:00 PM' },
        ],
      }),
    ).toBe('Work + 2')
  })
})
