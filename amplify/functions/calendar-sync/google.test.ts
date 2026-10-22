import { describe, expect, it } from 'vitest'
import { alertDue, diffEvents, htmlToText, parseOverrides, pickCalendars, syncWindow, toStoredEvent } from './google'

describe('choosing calendars', () => {
  const cals = [
    { id: 'me@gmail.com', summary: 'me@gmail.com', accessRole: 'owner', primary: true },
    { id: 'fam@group', summary: 'Family', accessRole: 'writer' },
    { id: 'w1', summary: 'Work stuff', accessRole: 'owner' },
    { id: 'team', summary: 'Team Calendar', accessRole: 'writer' },
    { id: 'hol', summary: 'Holidays in United States', accessRole: 'reader' },
  ]

  it('parses CALENDAR_MAP', () => {
    expect(parseOverrides('')).toEqual({})
    expect(parseOverrides('{"Team":"Work"}')).toEqual({ team: 'Work' })
    expect(() => parseOverrides('{"Team":"Boss"}')).toThrow(/Work, Family or Personal/)
  })

  it('syncs owned and editable calendars, named by their titles', () => {
    expect(pickCalendars(cals).map((c) => [c.summary, c.name])).toEqual([
      ['me@gmail.com', 'Personal'],
      ['Family', 'Family'],
      ['Work stuff', 'Work'],
      ['Team Calendar', 'Personal'],
    ])
  })

  it('with CALENDAR_MAP, syncs only the listed calendars (by id or name)', () => {
    const only = pickCalendars(cals, parseOverrides('{"w1":"Work","Team Calendar":"Work","holidays in united states":"Personal"}'))
    expect(only.map((c) => [c.id, c.name])).toEqual([
      ['w1', 'Work'],
      ['team', 'Work'],
      ['hol', 'Personal'],
    ])
  })
})

describe('toStoredEvent', () => {
  const base = { id: 'e', start: { dateTime: '2026-10-21T10:00:00-04:00' }, end: { dateTime: '2026-10-21T11:00:00-04:00' } }

  it('converts timed and all-day events', () => {
    const timed = toStoredEvent('cal', 'Work', {
      id: 'e1',
      summary: ' Standup ',
      start: { dateTime: '2026-10-20T09:30:00-04:00' },
      end: { dateTime: '2026-10-20T09:45:00-04:00' },
      updated: 'u1',
      location: 'Zoom',
    })!
    expect(timed).toMatchObject({ id: 'cal:e1', title: 'Standup', allDay: false, location: 'Zoom' })
    const allDay = toStoredEvent('cal', 'Family', { id: 'e2', start: { date: '2026-10-24' }, end: { date: '2026-10-25' } })!
    expect(allDay).toMatchObject({ allDay: true, title: '(No title)', endsAt: '2026-10-25' })
  })

  it('skips cancelled, declined and dateless events', () => {
    expect(toStoredEvent('c', 'Work', { id: 'x', status: 'cancelled', start: { date: '2026-10-24' } })).toBeNull()
    const declined = { id: 'x', start: { date: '2026-10-24' }, attendees: [{ self: true, responseStatus: 'declined' }] }
    expect(toStoredEvent('c', 'Work', declined)).toBeNull()
    expect(toStoredEvent('c', 'Work', { id: 'x' })).toBeNull()
  })

  it('keeps the meeting link and the notes as plain text', () => {
    let e = toStoredEvent('c', 'Work', { ...base, hangoutLink: 'https://meet.google.com/abc-defg-hij', description: '<b>Hi</b>' })!
    expect([e.meetingUrl, e.description]).toEqual(['https://meet.google.com/abc-defg-hij', 'Hi'])
    const entryPoints = [
      { entryPointType: 'phone', uri: 'tel:+1' },
      { entryPointType: 'video', uri: 'https://zoom.us/j/9' },
    ]
    e = toStoredEvent('c', 'Work', { ...base, conferenceData: { entryPoints } })!
    expect([e.meetingUrl, e.description]).toEqual(['https://zoom.us/j/9', null])
  })
})

describe('htmlToText', () => {
  it('keeps links and line breaks, drops markup', () => {
    expect(htmlToText('Join: <a href="https://zoom.us/j/123">https://zoom.us/j/123</a><br>Passcode: 9 &amp; 9')).toBe(
      'Join: https://zoom.us/j/123\nPasscode: 9 & 9',
    )
    expect(htmlToText('<a href="https://docs.google.com/x">Agenda</a>')).toBe('Agenda (https://docs.google.com/x)')
    expect(htmlToText('<ul><li>One</li><li>Two</li></ul>')).toBe('• One\n• Two')
    expect(htmlToText('Plain text\nwith https://a.com')).toBe('Plain text\nwith https://a.com')
  })
})

describe('diffEvents', () => {
  const a = toStoredEvent('cal', 'Work', { id: 'a', start: { date: '2026-10-24' }, end: { date: '2026-10-25' }, updated: 'u1' })!
  const b = toStoredEvent('cal', 'Work', { id: 'b', start: { date: '2026-10-26' }, end: { date: '2026-10-27' } })!

  it('finds changed, new and removed events', () => {
    let d = diffEvents([a, b], [{ ...a, updated: 'u2' }, b])
    expect([d.create.length, d.update.length, d.remove.length]).toEqual([0, 1, 0])
    d = diffEvents([a], [b])
    expect([d.create.map((e) => e.id), d.update.length, d.remove.map((e) => e.id)]).toEqual([[b.id], 0, [a.id]])
    expect(diffEvents([a], [{ ...a, calendar: 'Family' }]).update).toHaveLength(1)
  })
})

describe('sync window and failure alert', () => {
  it('covers two weeks back to three months ahead', () => {
    expect(syncWindow(new Date('2026-10-20T12:00:00Z'))).toEqual({
      timeMin: '2026-10-06T12:00:00.000Z',
      timeMax: '2027-01-18T12:00:00.000Z',
    })
  })

  it('alerts after an hour of failures, once per streak', () => {
    const now = new Date('2026-10-21T12:00:00Z')
    expect(alertDue('2026-10-21T11:30:00Z', null, now)).toBe(false)
    expect(alertDue('2026-10-21T11:00:00Z', null, now)).toBe(true)
    expect(alertDue('2026-10-21T10:00:00Z', '2026-10-21T11:05:00Z', now)).toBe(false)
  })
})
