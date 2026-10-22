import { describe, expect, it } from 'vitest'
import { snoozedLabel, snoozeOptions, taskFromSummary } from './briefActions'
import { briefDayFilter, onBriefDay, showingNow } from './briefDay'

const ny = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(iso))

describe('which items are on a day’s brief', () => {
  it('fetches the day’s items and anything snoozed around then', () => {
    expect(briefDayFilter('2026-10-22')).toEqual({
      or: [{ date: { eq: '2026-10-22' } }, { snoozedUntil: { ge: '2026-10-21T00:00:00.000Z' } }],
    })
    expect(briefDayFilter('2026-03-01').or[1]).toEqual({ snoozedUntil: { ge: '2026-02-28T00:00:00.000Z' } })
  })

  it('moves a snoozed item to the day it comes back', () => {
    expect(onBriefDay({ date: '2026-10-22' }, '2026-10-22', ny)).toBe(true)
    // Snoozed from the 21st until 8 AM on the 22nd (New York).
    expect(onBriefDay({ date: '2026-10-21', snoozedUntil: '2026-10-22T12:00:00.000Z' }, '2026-10-22', ny)).toBe(true)
    // Until 10 PM on the 21st: it came back that day, not the next.
    expect(onBriefDay({ date: '2026-10-21', snoozedUntil: '2026-10-22T02:00:00.000Z' }, '2026-10-22', ny)).toBe(false)
    expect(onBriefDay({ date: '2026-10-20' }, '2026-10-22', ny)).toBe(false)
  })

  it('hides checked-off and still-snoozed items', () => {
    const now = '2026-10-22T15:00:00.000Z'
    expect(showingNow({ date: 'd' }, now)).toBe(true)
    expect(showingNow({ date: 'd', completedAt: now }, now)).toBe(false)
    expect(showingNow({ date: 'd', snoozedUntil: '2026-10-22T16:00:00.000Z' }, now)).toBe(false)
    expect(showingNow({ date: 'd', snoozedUntil: '2026-10-22T14:00:00.000Z' }, now)).toBe(true)
  })
})

describe('snooze', () => {
  const at = (h: number, m = 0) => new Date(2026, 9, 22, h, m)

  it('offers "this evening" only while it is more than an hour off', () => {
    expect(snoozeOptions(at(9)).map((o) => o.label)).toEqual([
      'For an hour',
      'Until this evening (6 PM)',
      'Until tomorrow morning (8 AM)',
    ])
    expect(snoozeOptions(at(17, 30)).map((o) => o.label)).toEqual(['For an hour', 'Until tomorrow morning (8 AM)'])
    expect(snoozeOptions(at(9))[1].until.getHours()).toBe(18)
  })

  it('means 8 AM the next day for "tomorrow morning", even just before midnight', () => {
    const tomorrow = snoozeOptions(at(23, 50))[1].until
    expect([tomorrow.getDate(), tomorrow.getHours()]).toEqual([23, 8])
  })

  it('words the time for the Undo bar', () => {
    expect(snoozedLabel(at(18).toISOString(), at(9))).toBe('6:00 PM')
    expect(snoozedLabel(new Date(2026, 9, 23, 8).toISOString(), at(9))).toBe('tomorrow, 8:00 AM')
  })
})

describe('make it a task', () => {
  it('keeps the agent as the source and copies its links', () => {
    const item = {
      id: 's',
      date: 'd',
      source: 'Grokbot',
      text: 'Renew registration',
      links: [{ label: 'DMV', url: 'https://dmv.example' }],
    }
    expect(taskFromSummary(item, '2026-10-22')).toEqual({
      title: 'Renew registration',
      due: '2026-10-22',
      description: 'DMV: https://dmv.example',
      priority: 'normal',
      source: 'Grokbot',
    })
  })

  it('shortens a long title and keeps the full text in the description', () => {
    const long = taskFromSummary({ id: 's', date: 'd', source: 'Grokbot', text: 'x'.repeat(300) }, '2026-10-22')
    expect(long.title).toHaveLength(200)
    expect(long.description).toBe('x'.repeat(300))
  })
})
