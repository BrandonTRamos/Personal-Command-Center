import { describe, expect, it } from 'vitest'
import type { CalendarEvent, CalendarName } from '../data/types'
import { upNext } from './daySummary'
import { toCalendarEvents } from './events'
import {
  mergeCandidates,
  mergeChoices,
  mergeEvents,
  pairKey,
  sameRules,
  sameTitle,
  separateRules,
  seriesKey,
  similarTitles,
} from './mergeEvents'

const ev = (
  id: string,
  calendar: CalendarName,
  title: string,
  start: number,
  end: number,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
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
const work = ev('outlook:AB12:20261111T163000', 'Work', 'Harbor Project Kickoff', 990, 1040, {
  meetingUrl: 'https://teams.microsoft.com/l/meetup-join/x',
})
const family = ev('fam@group:k3j_20261111T213000Z', 'Family', 'Brandon Kickoff', 990, 1050, {
  link: 'https://calendar.google.com/e',
  where: 'Office',
})
// A series key for an event id (titles only matter on holiday calendars).
const key = (id: string, title = 'Event') => seriesKey({ id, title })

const trash = ev('fam@group:trash_20261111T000000Z', 'Family', 'Trash Night', 1140, 1170)

describe('merging the same event across calendars', () => {
  it('compares titles by meaningful words', () => {
    expect(similarTitles('Harbor Project Kickoff', 'Brandon Kickoff')).toBe(true)
    expect(similarTitles('Dentist', 'dentist ')).toBe(true)
    expect(similarTitles('Team sync', 'Family sync')).toBe(false)
    expect(similarTitles('Brandon 1:1', 'Brandon dentist')).toBe(false)
    expect(similarTitles('Soccer games', 'Team Comet soccer game')).toBe(true)
    expect(similarTitles('Zed - Out Of Office', 'Night out at Fictionville tumbling school')).toBe(false)
    expect(similarTitles('OOO - Quill', 'Zed - Out Of Office')).toBe(false)
    expect(similarTitles('Quill PTO', 'Quill out')).toBe(true)
  })

  it('finds the series of an occurrence', () => {
    expect(key('outlook:AB12:20261111T163000')).toBe('outlook:AB12')
    expect(key('outlook:AB12')).toBe('outlook:AB12')
    expect(key('fam@group:k3j_20261111T213000Z')).toBe('fam@group:k3j')
    expect(key('me@gmail.com:bday_20261111#2026-11-11')).toBe('me@gmail.com:bday')
    expect(key('me@gmail.com:abc')).toBe('me@gmail.com:abc')
  })

  // Google's holiday and contacts calendar ids have a `#` of their own.
  const HOLIDAYS = 'en.usa#holiday@group.v.calendar.google.com'
  const CONTACTS = 'addressbook#contacts@group.v.calendar.google.com'

  it('keeps each holiday its own series, the same one every year', () => {
    // Google gives each year's holiday its own id, starting with the date.
    const eve = key(`${HOLIDAYS}:20261224_60o30chp6cr3goj4dsg3gc9o60#2026-12-24`, 'Christmas Eve')
    const day = key(`${HOLIDAYS}:20261225_60o30chp6cr3goj4dsg3gc9o61#2026-12-25`, 'Christmas Day')
    expect(eve).not.toBe(day)
    expect(key(`${HOLIDAYS}:20271225_60o30chp6cr3goj4dsg3gc9o9k`, 'Christmas Day')).toBe(day)
    expect(key(`${HOLIDAYS}:20270101_60o30chp6cr3goj4dsg3gc9o62`, 'New Year’s Day')).toBe(
      key(`${HOLIDAYS}:20260101_x`, "new year's  day"),
    )
    // Another holiday calendar's Christmas is another series.
    expect(key(`en.uk#holiday@group.v.calendar.google.com:20261225_y`, 'Christmas Day')).not.toBe(day)
  })

  it('keeps each contacts’ birthday its own series, the same one every year', () => {
    expect(key(`${CONTACTS}:2fe1a2b3c4_20261111#2026-11-11`)).toBe(`${CONTACTS}:2fe1a2b3c4`)
    expect(key(`${CONTACTS}:2fe1a2b3c4_20271111#2027-11-11`)).toBe(`${CONTACTS}:2fe1a2b3c4`)
    expect(key(`${CONTACTS}:9ab8c7d6e5_20261111#2026-11-11`)).toBe(`${CONTACTS}:9ab8c7d6e5`)
    // Birthday events on the primary calendar repeat yearly too.
    expect(key('me@gmail.com:bday_20271111#2027-11-11')).toBe(key('me@gmail.com:bday_20261111'))
  })

  it('maps each day’s part back to its stored event', () => {
    expect(key('me@gmail.com:trip#2026-12-26')).toBe('me@gmail.com:trip')
    expect(key(`${HOLIDAYS}:20261205_h#2026-12-05`, 'Hanukkah')).toBe(
      key(`${HOLIDAYS}:20261205_h#2026-12-06`, 'Hanukkah'),
    )
    expect(key('outlook:LATE:20261114T220000#2026-11-15')).toBe('outlook:LATE')
    expect(key('outlook:LATE#2026-11-15')).toBe('outlook:LATE')
  })

  it('applies a choice on one holiday to that holiday only', () => {
    const allDay = { allDay: true, start: 0, end: 0, time: 'All day' }
    const eve = ev(`${HOLIDAYS}:20261224_eve#2026-12-24`, 'Holidays', 'Christmas Eve', 0, 0, {
      ...allDay,
      date: '2026-12-24',
    })
    const day = ev(`${HOLIDAYS}:20261225_day#2026-12-25`, 'Holidays', 'Christmas Day', 0, 0, {
      ...allDay,
      date: '2026-12-25',
    })
    const trip = (date: string) => ev(`fam@group:trip#${date}`, 'Family', 'Trip to Boston', 0, 0, { ...allDay, date })
    const same = [{ a: seriesKey(eve), b: 'fam@group:trip', same: true }]
    const merged = mergeEvents([eve, day, trip('2026-12-24'), trip('2026-12-25')], same)
    expect(merged.map((e) => [e.date, e.title, e.copies?.length ?? 1])).toEqual([
      ['2026-12-24', 'Trip to Boston', 2],
      ['2026-12-25', 'Christmas Day', 1],
      ['2026-12-25', 'Trip to Boston', 1],
    ])
    // A choice saved under the old cut-off key ("en.usa") no longer matches anything.
    expect(mergeEvents([eve, trip('2026-12-24')], [{ a: 'en.usa', b: 'fam@group:trip', same: true }])).toHaveLength(2)
  })

  it('keeps a choice on a holiday for the next year’s', () => {
    const allDay = { allDay: true, start: 0, end: 0, time: 'All day' }
    const pair = (year: number) => [
      ev(`${HOLIDAYS}:${year}1225_g${year}#${year}-12-25`, 'Holidays', 'Christmas Day', 0, 0, {
        ...allDay,
        date: `${year}-12-25`,
      }),
      ev(`me@gmail.com:xmas_${year}1225#${year}-12-25`, 'Personal', 'Christmas at Mom’s', 0, 0, {
        ...allDay,
        date: `${year}-12-25`,
      }),
    ]
    const [hol, mine] = pair(2026)
    expect(mergeEvents(pair(2026), [])).toHaveLength(1)
    const apart = [{ a: seriesKey(hol), b: seriesKey(mine), same: false }]
    expect(mergeEvents(pair(2026), apart)).toHaveLength(2)
    expect(mergeEvents(pair(2027), apart)).toHaveLength(2)
  })

  it('shows one event with the work title, the longer time and both calendars', () => {
    const out = mergeEvents([work, family, trash], [])
    expect(out).toHaveLength(2)
    const merged = out[0]
    expect(merged.title).toBe('Harbor Project Kickoff')
    expect(merged.calendar).toBe('Work')
    expect([merged.start, merged.end, merged.time]).toEqual([990, 1050, '4:30 – 5:30 PM'])
    expect(merged.where).toBe('Office')
    expect(merged.meetingUrl).toBe('https://teams.microsoft.com/l/meetup-join/x')
    expect(merged.link).toBe('https://calendar.google.com/e')
    expect(merged.copies?.map((c) => [c.calendar, c.title])).toEqual([
      ['Work', 'Harbor Project Kickoff'],
      ['Family', 'Brandon Kickoff'],
    ])
    expect(out[1]).toBe(trash)
  })

  it('prefers Personal over the shared Family calendar, and merges three copies', () => {
    const personal = ev('me@gmail.com:p1', 'Personal', 'Kickoff day', 990, 1020)
    expect(mergeEvents([family, personal], [])[0].title).toBe('Kickoff day')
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
    expect(mergeCandidates(work, [work, trash, family]).map((e) => e.title)).toEqual(['Brandon Kickoff', 'Trash Night'])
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
    expect([merged.calendar, merged.title, merged.description]).toEqual([
      'Family',
      "Grandma's birthday",
      'Bring the cake',
    ])
    expect(merged.copies?.map((c) => c.calendar)).toEqual(['Family', 'Birthdays'])
  })

  it('rank below every other calendar, Holidays last', () => {
    const xmas = [day('h#1', 'Holidays', 'Christmas Day'), day('b#1', 'Birthdays', 'Christmas birthday party')]
    expect(mergeEvents(xmas, [])[0].calendar).toBe('Birthdays')
    expect(mergeEvents([...xmas, day('p#1', 'Personal', 'Christmas')], [])[0].calendar).toBe('Personal')
  })
})

describe('events that run past midnight', () => {
  const at = (d: number, h: number) => new Date(2026, 10, d, h).toISOString()
  const rec = (id: string, calendar: string, title: string) => ({
    id,
    calendar,
    title,
    allDay: false,
    startsAt: at(14, 22),
    endsAt: at(15, 2),
  })

  it('keep each day’s part as one series', () => {
    const parts = toCalendarEvents([rec('outlook:LATE', 'Work', 'Launch night')])
    expect(parts.map((e) => seriesKey(e))).toEqual(['outlook:LATE', 'outlook:LATE'])
    const google = toCalendarEvents([rec('me@gmail.com:abc_20261115T030000Z', 'Family', 'Party')])
    expect(google.map((e) => seriesKey(e))).toEqual(['me@gmail.com:abc', 'me@gmail.com:abc'])
  })

  it('merge copies on every day, keeping each day’s time label and the whole span', () => {
    const parts = toCalendarEvents([
      rec('outlook:LATE', 'Work', 'Launch night'),
      rec('fam:launch', 'Family', 'Launch night'),
    ])
    const merged = mergeEvents(parts, [])
    expect(merged.map((e) => [e.date, e.time, e.copies?.length])).toEqual([
      ['2026-11-14', '10:00 PM – Sun 2:00 AM', 2],
      ['2026-11-15', 'Until 2:00 AM', 2],
    ])
    expect(merged.every((e) => e.span?.startsAt === at(14, 22))).toBe(true)
  })

  it('only merge later days’ parts automatically when the events really start together', () => {
    const other = { ...rec('fam:launch', 'Family', 'Launch night'), startsAt: at(14, 21) }
    const parts = toCalendarEvents([rec('outlook:LATE', 'Work', 'Launch night'), other])
    expect(
      mergeEvents(parts, [])
        .map((e) => e.date)
        .sort(),
    ).toEqual(['2026-11-14', '2026-11-14', '2026-11-15', '2026-11-15'])
    // Nor with a different event that happens to start at midnight.
    const midnight = {
      id: 'fam:m',
      calendar: 'Family',
      title: 'Launch night cleanup',
      allDay: false,
      startsAt: at(15, 0),
      endsAt: at(15, 1),
    }
    const mixed = toCalendarEvents([rec('outlook:LATE', 'Work', 'Launch night'), midnight])
    expect(mergeEvents(mixed, [])).toHaveLength(3)
  })

  it('give a merged part the whole merged time: earliest start to latest end', () => {
    const workEvent = { ...rec('outlook:LATE', 'Work', 'Launch night'), location: 'HQ', endsAt: at(15, 10) }
    const familyEvent = { ...rec('fam:launch', 'Family', 'Launch night party'), location: 'Home', endsAt: at(15, 11) }
    const merged = mergeEvents(toCalendarEvents([workEvent, familyEvent]), [])
    expect(merged.map((e) => [e.date, e.start, e.end, e.time, e.title, e.where])).toEqual([
      ['2026-11-14', 1320, 1440, '10:00 PM – Sun 11:00 AM', 'Launch night', 'HQ'],
      ['2026-11-15', 0, 660, 'Until 11:00 AM', 'Launch night', 'HQ'],
    ])
    expect(merged.every((e) => e.span?.startsAt === at(14, 22) && e.span?.endsAt === at(15, 11))).toBe(true)
    expect(upNext(merged, '2026-11-15', new Date(2026, 10, 15, 9))).toMatchObject({ now: true, minutes: 120 })
    // A one-day copy merged with a copy running past midnight.
    const short = { ...rec('outlook:S', 'Work', 'Launch night'), endsAt: at(14, 23) }
    const day1 = mergeEvents(toCalendarEvents([short, familyEvent]), []).filter((e) => e.date === '2026-11-14')
    expect(day1.map((e) => [e.end, e.time, e.span?.endsAt, e.copies?.length])).toEqual([
      [1440, '10:00 PM – Sun 11:00 AM', at(15, 11), 2],
    ])
  })

  it('merge every part when the copies start in the same minute', () => {
    const late = new Date(2026, 10, 14, 22, 0, 30).toISOString()
    const parts = toCalendarEvents([
      rec('outlook:LATE', 'Work', 'Launch night'),
      { ...rec('fam:launch', 'Family', 'Launch night'), startsAt: late },
    ])
    expect(mergeEvents(parts, []).map((e) => [e.date, e.copies?.length])).toEqual([
      ['2026-11-14', 2],
      ['2026-11-15', 2],
    ])
  })

  it('apply a "Same as…" choice to every part', () => {
    const parts = toCalendarEvents([
      rec('outlook:LATE', 'Work', 'Launch night'),
      rec('fam:other', 'Family', 'Something else'),
    ])
    expect(mergeEvents(parts, [])).toHaveLength(4)
    const merged = mergeEvents(parts, [{ a: 'outlook:LATE', b: 'fam:other', same: true }])
    expect(merged.map((e) => e.date)).toEqual(['2026-11-14', '2026-11-15'])
  })

  describe('offer "Same as…" for every day at once', () => {
    // Saturday 2 PM to Monday 11 AM.
    const trip = { ...rec('me@gmail.com:trip', 'Personal', 'Camping'), startsAt: at(14, 14), endsAt: at(16, 11) }
    const one = (id: string, calendar: string, title: string, day: number, hour: number) => ({
      ...rec(id, calendar, title),
      startsAt: at(day, hour),
      endsAt: at(day, hour + 1),
    })
    const partsOf = (list: CalendarEvent[]) => list.filter((e) => seriesKey(e) === 'me@gmail.com:trip')

    it('finds events on later days, once per series, that the event runs through', () => {
      const list = toCalendarEvents([
        trip,
        one('outlook:early', 'Work', 'Before it starts', 14, 9),
        one('outlook:hike:20261115T100000', 'Work', 'Hike', 15, 10),
        one('outlook:hike:20261116T100000', 'Work', 'Hike', 16, 10),
        one('me@gmail.com:gym', 'Personal', 'Same calendar', 15, 12),
        one('fam:pack', 'Family', 'Pack up', 16, 9),
      ])
      expect(mergeChoices(partsOf(list), list).map((e) => [e.date, e.title])).toEqual([
        ['2026-11-15', 'Hike'],
        ['2026-11-16', 'Pack up'],
      ])
    })

    it('leaves a one-day event’s choices as they were', () => {
      expect(mergeChoices([work], [work, trash, family])).toEqual([family, trash])
    })

    it('saves a choice that holds on every day, whichever copy leads that day', () => {
      const records = [
        trip,
        // Leads the merged event on its first day only.
        { ...one('outlook:off', 'Work', 'Camping', 14, 14) },
        { ...rec('fam:woods', 'Family', 'Woods'), startsAt: at(14, 15), endsAt: at(16, 10) },
      ]
      const list = mergeEvents(toCalendarEvents(records), [])
      const parts = list.filter((e) => (e.copies ?? [e]).some((c) => c.id.startsWith('me@gmail.com:trip')))
      expect(parts.map((e) => e.calendar)).toEqual(['Work', 'Personal', 'Personal'])
      const [woods] = mergeChoices(parts, list)
      expect(woods.title).toBe('Woods')
      const merged = mergeEvents(toCalendarEvents(records), sameRules(parts, woods))
      expect(merged.map((e) => [e.date, e.copies?.length])).toEqual([
        ['2026-11-14', 3],
        ['2026-11-15', 2],
        ['2026-11-16', 2],
      ])
    })
  })
})
