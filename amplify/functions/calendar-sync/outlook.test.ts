import { describe, expect, it } from 'vitest'
import {
  cleanDescription,
  feedUrl,
  floatingToInstant,
  ianaZone,
  outlookEvents,
  parseIcs,
  unescapeText,
} from './outlook'

// Shaped like a real Outlook (Microsoft 365) published calendar: CRLF, Windows zone names, folded lines.
const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Eastern Standard Time',
  'BEGIN:STANDARD',
  'DTSTART:16010101T020000',
  'TZOFFSETFROM:-0400',
  'TZOFFSETTO:-0500',
  'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11',
  'END:STANDARD',
  'BEGIN:DAYLIGHT',
  'DTSTART:16010101T020000',
  'TZOFFSETFROM:-0500',
  'TZOFFSETTO:-0400',
  'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3',
  'END:DAYLIGHT',
  'END:VTIMEZONE',
]

function feed(...events: string[][]): string {
  return [
    'BEGIN:VCALENDAR',
    'METHOD:PUBLISH',
    'PRODID:Microsoft Exchange Server 2010',
    'VERSION:2.0',
    'X-WR-CALNAME:Calendar',
    ...VTIMEZONE,
    ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\r\n')
}

const window = {
  calendar: 'Work' as const,
  timeMin: '2026-10-24T12:00:00.000Z',
  timeMax: '2027-02-05T12:00:00.000Z',
  fallbackZone: 'America/New_York',
}

describe('reading the file', () => {
  it('unfolds lines, reads parameters and unescapes text', () => {
    const root = parseIcs(
      'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Budget\\, Q4 \r\n review\r\nDTSTART;TZID="Eastern Standard Time":20261110T090000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n',
    )
    const ev = root.children[0].children[0]
    expect(ev.props.find((p) => p.name === 'SUMMARY')?.value).toBe('Budget\\, Q4 review')
    expect(ev.props.find((p) => p.name === 'DTSTART')).toEqual({
      name: 'DTSTART',
      params: { TZID: 'Eastern Standard Time' },
      value: '20261110T090000',
    })
    expect(unescapeText('a\\nb\\; c\\\\d')).toBe('a\nb; c\\d')
  })

  it('maps Windows zone names', () => {
    expect(ianaZone('Eastern Standard Time', 'UTC')).toBe('America/New_York')
    expect(ianaZone('(UTC-06:00) Central Time (US & Canada)', 'UTC')).toBe('America/Chicago')
    expect(ianaZone('Europe/Dublin', 'UTC')).toBe('Europe/Dublin')
    expect(ianaZone('Somewhere Odd', 'America/New_York')).toBe('America/New_York')
    expect(ianaZone(undefined, 'America/New_York')).toBe('America/New_York')
  })

  it('turns wall-clock times into instants across daylight saving', () => {
    expect(new Date(floatingToInstant(Date.UTC(2026, 9, 30, 9), 'America/New_York')).toISOString()).toBe(
      '2026-10-30T13:00:00.000Z',
    )
    expect(new Date(floatingToInstant(Date.UTC(2026, 10, 2, 9), 'America/New_York')).toISOString()).toBe(
      '2026-11-02T14:00:00.000Z',
    )
  })

  it('accepts webcal links and treats an unset secret as no feed', () => {
    expect(feedUrl('webcal://outlook.office365.com/x.ics')).toBe('https://outlook.office365.com/x.ics')
    expect(feedUrl(' https://outlook.office365.com/x.ics ')).toBe('https://outlook.office365.com/x.ics')
    expect(feedUrl('<value will be resolved during runtime>')).toBeNull()
    expect(feedUrl(undefined)).toBeNull()
  })
})

describe('outlookEvents', () => {
  it('reads a one-off meeting with a Teams link, keeping the Work calendar', () => {
    const events = outlookEvents(
      feed([
        'UID:040000008200E00074C5B7101A82E0080000000001',
        'SUMMARY:Design review',
        'DTSTART;TZID=Eastern Standard Time:20261110T140000',
        'DTEND;TZID=Eastern Standard Time:20261110T150000',
        'LOCATION:Microsoft Teams Meeting',
        'LAST-MODIFIED:20261101T120000Z',
        'DTSTAMP:20261107T120000Z',
        'DESCRIPTION:Agenda: mocks\\n\\n________________________________________________________________________________\\nMicrosoft Teams meeting\\nJoin on your computer\\, mobile app or room device\\nClick here to join the meeting<https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0?context=x>\\n',
      ]),
      window,
    )
    expect(events).toEqual([
      {
        id: 'outlook:040000008200E00074C5B7101A82E0080000000001',
        calendar: 'Work',
        title: 'Design review',
        location: 'Microsoft Teams Meeting',
        allDay: false,
        startsAt: '2026-11-10T19:00:00.000Z',
        endsAt: '2026-11-10T20:00:00.000Z',
        link: null,
        updated: '20261101T120000Z',
        description: 'Agenda: mocks',
        meetingUrl: 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0?context=x',
      },
    ])
  })

  it('reads all-day events, including midnight-to-midnight ones flagged all-day', () => {
    const events = outlookEvents(
      feed(
        ['UID:a', 'SUMMARY:Offsite', 'DTSTART;VALUE=DATE:20261112', 'DTEND;VALUE=DATE:20261114'],
        [
          'UID:b',
          'SUMMARY:Holiday',
          'DTSTART;TZID=Eastern Standard Time:20261126T000000',
          'DTEND;TZID=Eastern Standard Time:20261127T000000',
          'X-MICROSOFT-CDO-ALLDAYEVENT:TRUE',
        ],
      ),
      window,
    )
    expect(events.map((e) => [e.title, e.allDay, e.startsAt, e.endsAt])).toEqual([
      ['Offsite', true, '2026-11-12', '2026-11-14'],
      ['Holiday', true, '2026-11-26', '2026-11-27'],
    ])
  })

  it('expands a weekly series in local time, skipping excluded days and applying moved or cancelled ones', () => {
    const series = [
      'UID:standup',
      'SUMMARY:Team standup',
      'DTSTART;TZID=Eastern Standard Time:20261026T093000',
      'DTEND;TZID=Eastern Standard Time:20261026T094500',
      'RRULE:FREQ=WEEKLY;UNTIL=20261124T143000Z;INTERVAL=1;BYDAY=MO,TU;WKST=SU',
      'EXDATE;TZID=Eastern Standard Time:20261102T093000',
    ]
    const moved = [
      'UID:standup',
      'RECURRENCE-ID;TZID=Eastern Standard Time:20261110T093000',
      'SUMMARY:Team standup (moved)',
      'DTSTART;TZID=Eastern Standard Time:20261110T110000',
      'DTEND;TZID=Eastern Standard Time:20261110T111500',
    ]
    const cancelled = [
      'UID:standup',
      'RECURRENCE-ID;TZID=Eastern Standard Time:20261117T093000',
      'STATUS:CANCELLED',
      'SUMMARY:Team standup',
      'DTSTART;TZID=Eastern Standard Time:20261117T093000',
    ]
    const events = outlookEvents(feed(series, moved, cancelled), window)
    expect(events.map((e) => [e.id, e.title, e.startsAt])).toEqual([
      ['outlook:standup:20261026T093000', 'Team standup', '2026-10-26T13:30:00.000Z'],
      ['outlook:standup:20261027T093000', 'Team standup', '2026-10-27T13:30:00.000Z'],
      // Nov 2 excluded; clocks changed Nov 1, so 9:30 is now 14:30 UTC.
      ['outlook:standup:20261103T093000', 'Team standup', '2026-11-03T14:30:00.000Z'],
      ['outlook:standup:20261109T093000', 'Team standup', '2026-11-09T14:30:00.000Z'],
      ['outlook:standup:20261110T093000', 'Team standup (moved)', '2026-11-10T16:00:00.000Z'],
      ['outlook:standup:20261116T093000', 'Team standup', '2026-11-16T14:30:00.000Z'],
      // Nov 17 cancelled; UNTIL (Nov 24 9:30 local) is the last one.
      ['outlook:standup:20261123T093000', 'Team standup', '2026-11-23T14:30:00.000Z'],
      ['outlook:standup:20261124T093000', 'Team standup', '2026-11-24T14:30:00.000Z'],
    ])
  })

  it('keeps only what overlaps the sync window and expands monthly and yearly rules', () => {
    const events = outlookEvents(
      feed(
        ['UID:old', 'SUMMARY:Long ago', 'DTSTART:20250101T150000Z', 'DTEND:20250101T160000Z'],
        ['UID:far', 'SUMMARY:Far off', 'DTSTART:20270601T150000Z', 'DTEND:20270601T160000Z'],
        [
          'UID:m',
          'SUMMARY:Monthly 1:1',
          'DTSTART;TZID=Pacific Standard Time:20260105T080000',
          'DURATION:PT30M',
          'RRULE:FREQ=MONTHLY;BYDAY=1MO',
        ],
        [
          'UID:y',
          'SUMMARY:Anniversary',
          'DTSTART;VALUE=DATE:20201215',
          'DTEND;VALUE=DATE:20201216',
          'RRULE:FREQ=YEARLY',
        ],
      ),
      window,
    )
    expect(events.map((e) => [e.title, e.startsAt, e.endsAt])).toEqual([
      ['Monthly 1:1', '2026-11-02T16:00:00.000Z', '2026-11-02T16:30:00.000Z'],
      ['Monthly 1:1', '2026-12-07T16:00:00.000Z', '2026-12-07T16:30:00.000Z'],
      ['Monthly 1:1', '2027-01-04T16:00:00.000Z', '2027-01-04T16:30:00.000Z'],
      ['Monthly 1:1', '2027-02-01T16:00:00.000Z', '2027-02-01T16:30:00.000Z'],
      ['Anniversary', '2026-12-15', '2026-12-16'],
    ])
  })

  it('skips cancelled meetings left on the calendar and gives duplicate ids a suffix', () => {
    const events = outlookEvents(
      feed(
        ['UID:c', 'SUMMARY:Canceled: Vendor call', 'DTSTART:20261110T150000Z', 'DTEND:20261110T160000Z'],
        ['UID:d', 'SUMMARY:Lunch', 'DTSTART:20261110T170000Z', 'DTEND:20261110T180000Z'],
        ['UID:d', 'SUMMARY:Lunch again', 'DTSTART:20261111T170000Z', 'DTEND:20261111T180000Z'],
        ['UID:e', 'DTSTART:20261112T170000Z'],
      ),
      window,
    )
    expect(events.map((e) => [e.id, e.title, e.endsAt])).toEqual([
      ['outlook:d', 'Lunch', '2026-11-10T18:00:00.000Z'],
      ['outlook:d~2', 'Lunch again', '2026-11-11T18:00:00.000Z'],
      ['outlook:e', '(No title)', '2026-11-12T17:00:00.000Z'],
    ])
  })

  it('cleans descriptions without a Teams block untouched', () => {
    expect(cleanDescription('Line one  \n\n\n\nLine two')).toBe('Line one\n\nLine two')
  })

  it('preserves exact wall-clock instants across spring-forward and fall-back DST transition days', () => {
    const events = outlookEvents(
      feed(
        [
          'UID:dst-spring',
          'SUMMARY:Morning check',
          'DTSTART;TZID=Eastern Standard Time:20260307T090000',
          'DTEND;TZID=Eastern Standard Time:20260307T100000',
          'RRULE:FREQ=DAILY;COUNT=3',
        ],
        [
          'UID:dst-fall',
          'SUMMARY:Night check',
          'DTSTART;TZID=Eastern Standard Time:20261101T003000',
          'DTEND;TZID=Eastern Standard Time:20261101T033000',
        ],
      ),
      {
        calendar: 'Work',
        timeMin: '2026-03-01T00:00:00Z',
        timeMax: '2026-11-10T00:00:00Z',
        fallbackZone: 'America/New_York',
      },
    )
    expect(events.map((e) => [e.title, e.startsAt, e.endsAt])).toEqual([
      ['Morning check', '2026-03-07T14:00:00.000Z', '2026-03-07T15:00:00.000Z'],
      ['Morning check', '2026-03-08T13:00:00.000Z', '2026-03-08T14:00:00.000Z'],
      ['Morning check', '2026-03-09T13:00:00.000Z', '2026-03-09T14:00:00.000Z'],
      ['Night check', '2026-11-01T04:30:00.000Z', '2026-11-01T08:30:00.000Z'],
    ])
  })
})
