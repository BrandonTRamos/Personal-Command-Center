import { describe, expect, it } from 'vitest'
import type { CalendarEvent, CalendarName } from '../data/types'
import { mergeCandidates, mergeEvents, pairKey, sameTitle, separateRules, seriesKey, similarTitles } from './mergeEvents'

const ev = (id: string, calendar: CalendarName, title: string, start: number, end: number, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  date: '2026-11-11',
  time: '',
  allDay: false,
  start,
  end,
  title,
  where: '',
  calendar,
  ...extra,
})

// The real case: a work invite and the family-calendar copy of it, with different titles and end times.
const work = ev('outlook:AB12:20261111T163000', 'Work', 'Operations Role Install', 990, 1040, { meetingUrl: 'https://teams.microsoft.com/l/meetup-join/x' })
const family = ev('fam@group:k3j_20261111T213000Z', 'Family', 'Brandon Install', 990, 1050, { link: 'https://calendar.google.com/e', where: 'Office' })
const trash = ev('fam@group:trash_20261111T000000Z', 'Family', 'Trash Night', 1140, 1170)

describe('merging the same event across calendars', () => {
  it('compares titles by meaningful words', () => {
    expect(similarTitles('Operations Role Install', 'Brandon Install')).toBe(true)
    expect(similarTitles('Dentist', 'dentist ')).toBe(true)
    expect(similarTitles('Team sync', 'Family sync')).toBe(false)
    expect(similarTitles('Brandon 1:1', 'Brandon dentist')).toBe(false)
    expect(similarTitles('Soccer games', 'Lorelai soccer game')).toBe(true)
  })

  it('finds the series of an occurrence', () => {
    expect(seriesKey('outlook:AB12:20261111T163000')).toBe('outlook:AB12')
    expect(seriesKey('outlook:AB12')).toBe('outlook:AB12')
    expect(seriesKey('fam@group:k3j_20261111T213000Z')).toBe('fam@group:k3j')
    expect(seriesKey('me@gmail.com:bday_20261111#2026-11-11')).toBe('me@gmail.com:bday')
    expect(seriesKey('me@gmail.com:abc')).toBe('me@gmail.com:abc')
  })

  it('shows one event with the work title, the longer time and both calendars', () => {
    const out = mergeEvents([work, family, trash], [])
    expect(out).toHaveLength(2)
    const merged = out[0]
    expect(merged.title).toBe('Operations Role Install')
    expect(merged.calendar).toBe('Work')
    expect([merged.start, merged.end, merged.time]).toEqual([990, 1050, '4:30 – 5:30 PM'])
    expect(merged.where).toBe('Office')
    expect(merged.meetingUrl).toBe('https://teams.microsoft.com/l/meetup-join/x')
    expect(merged.link).toBe('https://calendar.google.com/e')
    expect(merged.copies?.map((c) => [c.calendar, c.title])).toEqual([
      ['Work', 'Operations Role Install'],
      ['Family', 'Brandon Install'],
    ])
    expect(out[1]).toBe(trash)
  })

  it('prefers Personal over the shared Family calendar, and merges three copies', () => {
    const personal = ev('me@gmail.com:p1', 'Personal', 'Install day', 990, 1020)
    expect(mergeEvents([family, personal], [])[0].title).toBe('Install day')
    const all = mergeEvents([family, personal, work], [])
    expect(all).toHaveLength(1)
    expect(all[0].copies?.map((c) => c.calendar)).toEqual(['Work', 'Personal', 'Family'])
  })

  it('needs the same start, a different calendar and the same day', () => {
    expect(mergeEvents([work, { ...family, start: 1000 }], [])).toHaveLength(2)
    expect(mergeEvents([family, { ...family, id: 'fam@group:other' }], [])).toHaveLength(2)
    expect(mergeEvents([work, { ...family, date: '2026-11-12' }], [])).toHaveLength(2)
  })

  it('follows remembered choices for the whole series', () => {
    const apart = [{ a: 'outlook:AB12', b: 'fam@group:k3j', same: false }]
    expect(mergeEvents([work, family], apart)).toHaveLength(2)
    // "Same as…" merges events that don't match by themselves, on any day they overlap.
    const late = ev('fam@group:k3j_20261118T220000Z', 'Family', 'Pickup', 1000, 1060, { date: '2026-11-18' })
    const workNext = { ...work, id: 'outlook:AB12:20261118T163000', date: '2026-11-18' }
    const same = [{ a: 'fam@group:k3j', b: 'outlook:AB12', same: true }]
    expect(mergeEvents([workNext, late], same)).toHaveLength(1)
    expect(mergeEvents([workNext, { ...late, start: 1100, end: 1130 }], same)).toHaveLength(2)
  })

  it('builds the rules behind the buttons', () => {
    const merged = mergeEvents([work, family], [])[0]
    expect(separateRules(merged)).toEqual([{ a: 'outlook:AB12', b: 'fam@group:k3j', same: false }])
    expect(pairKey('b', 'a')).toBe('a|b')
    const personal = ev('me@gmail.com:p2', 'Personal', 'Gym', 1100, 1160)
    // Offers events on calendars the event isn't on yet, nearest in time first.
    expect(mergeCandidates(merged, [merged, trash, personal]).map((e) => e.title)).toEqual(['Gym'])
    expect(mergeCandidates(work, [work, trash, family]).map((e) => e.title)).toEqual(['Brandon Install', 'Trash Night'])
  })
})

describe('birthdays and holidays', () => {
  const day = (id: string, calendar: CalendarName, title: string, extra: Partial<CalendarEvent> = {}) =>
    ev(id, calendar, title, 0, 0, { allDay: true, time: 'All day', ...extra })

  it("don't match on the words birthday, anniversary or day", () => {
    expect(similarTitles('Mom’s birthday', 'Jake’s birthday')).toBe(false)
    expect(similarTitles('Veterans Day', 'Field day')).toBe(false)
    expect(similarTitles('Ana & Lee’s anniversary', 'Our anniversary')).toBe(false)
    expect(similarTitles('Grandma’s birthday', "Grandma's birthday")).toBe(true)
    expect(sameTitle('Grandma’s  Birthday', "grandma's birthday")).toBe(true)
    expect(sameTitle('Grandma’s birthday', 'Grandpa’s birthday')).toBe(false)
  })

  it('merge with your own all-day copy, which keeps its title and notes', () => {
    const google = day('me@gmail.com:b_20261111#2026-11-11', 'Birthdays', 'Grandma’s birthday')
    const mine = day('fam@group:g#2026-11-11', 'Family', "Grandma's birthday", { description: 'Bring the cake' })
    const [merged] = mergeEvents([google, mine], [])
    expect([merged.calendar, merged.title, merged.description]).toEqual(['Family', "Grandma's birthday", 'Bring the cake'])
    expect(merged.copies?.map((c) => c.calendar)).toEqual(['Family', 'Birthdays'])
  })

  it('rank below every other calendar, Holidays last', () => {
    const xmas = [day('h#1', 'Holidays', 'Christmas Day'), day('b#1', 'Birthdays', 'Christmas birthday party')]
    expect(mergeEvents(xmas, [])[0].calendar).toBe('Birthdays')
    expect(mergeEvents([...xmas, day('p#1', 'Personal', 'Christmas')], [])[0].calendar).toBe('Personal')
  })
})
