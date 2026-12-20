import { describe, expect, it } from 'vitest'
import {
  ago,
  carriedOver,
  fromOutlook,
  lastRunOf,
  spanLabel,
  syncLabel,
  syncNowLabel,
  syncPillLabel,
  syncRowLabel,
  timeRange,
  toCalendarEvents,
  toSyncState,
  type SyncState,
} from './events'

const rec = (o: object) => ({ id: 'x', calendar: 'Work', title: 'T', allDay: false, startsAt: '', endsAt: '', ...o })
/** Local time on Oct 20, 2026 (or another day). */
const local = (h: number, m = 0, d = 20) => new Date(2026, 9, d, h, m).toISOString()

describe('timeRange', () => {
  it('matches the app’s time format', () => {
    expect(timeRange(840, 885)).toBe('2:00 – 2:45 PM')
    expect(timeRange(660, 720)).toBe('11:00 AM – 12:00 PM')
    expect(timeRange(1050, 1050)).toBe('5:30 PM')
    expect(timeRange(1410, 1440)).toBe('11:30 PM – 12:00 AM')
  })
})

describe('toCalendarEvents', () => {
  it('maps timed events, giving zero-length ones 30 minutes', () => {
    let [e] = toCalendarEvents([rec({ startsAt: local(14), endsAt: local(14, 45) })])
    expect([e.date, e.start, e.end, e.time, e.allDay]).toEqual(['2026-10-20', 840, 885, '2:00 – 2:45 PM', false])
    ;[e] = toCalendarEvents([rec({ startsAt: local(17, 30), endsAt: local(17, 30) })])
    expect([e.start, e.end, e.time]).toEqual([1050, 1080, '5:30 PM'])
  })

  it('shows an overnight event on both days it covers', () => {
    const parts = toCalendarEvents([rec({ id: 'late', startsAt: local(22), endsAt: local(2, 0, 21) })])
    expect(parts.map((e) => [e.date, e.start, e.end, e.time])).toEqual([
      ['2026-10-20', 1320, 1440, '10:00 PM – Wed 2:00 AM'],
      ['2026-10-21', 0, 120, 'Until 2:00 AM'],
    ])
    expect(new Set(parts.map((e) => e.id)).size).toBe(2)
    expect(parts.every((e) => e.span?.startsAt === local(22) && e.span?.endsAt === local(2, 0, 21))).toBe(true)
  })

  it('spreads a three-day timed event across every day it covers', () => {
    const parts = toCalendarEvents([rec({ id: 'trip', startsAt: local(15, 0, 18), endsAt: local(11, 0, 20) })])
    expect(parts.map((e) => [e.date, e.start, e.end, e.time])).toEqual([
      ['2026-10-18', 900, 1440, '3:00 PM – Tue 11:00 AM'],
      ['2026-10-19', 0, 1440, 'Until Tue 11:00 AM'],
      ['2026-10-20', 0, 660, 'Until 11:00 AM'],
    ])
  })

  it('adds no empty part when an event ends exactly at midnight', () => {
    const parts = toCalendarEvents([rec({ startsAt: local(23), endsAt: local(0, 0, 21) })])
    expect(parts.map((e) => [e.date, e.start, e.end, e.time, e.span])).toEqual([
      ['2026-10-20', 1380, 1440, '11:00 PM – 12:00 AM', undefined],
    ])
    expect(parts[0].id).toBe('x')
    const two = toCalendarEvents([rec({ startsAt: local(20, 0, 18), endsAt: local(0, 0, 20) })])
    expect(two.map((e) => [e.date, e.start, e.end, e.time])).toEqual([
      ['2026-10-18', 1200, 1440, '8:00 PM – Tue 12:00 AM'],
      ['2026-10-19', 0, 1440, 'Until 12:00 AM'],
    ])
  })

  it('gives the details the whole time and marks the parts carried over from an earlier day', () => {
    const parts = toCalendarEvents([rec({ startsAt: local(15, 0, 18), endsAt: local(11, 0, 20) })])
    expect(spanLabel(parts[1].span!)).toBe('Sun, Oct 18, 3:00 PM – Tue, Oct 20, 11:00 AM')
    expect(parts.map(carriedOver)).toEqual([false, true, true])
    expect(carriedOver(toCalendarEvents([rec({ startsAt: local(14), endsAt: local(15) })])[0])).toBe(false)
  })

  it('caps very long timed events', () => {
    expect(toCalendarEvents([rec({ startsAt: local(9), endsAt: new Date(2030, 0, 1).toISOString() })])).toHaveLength(31)
  })

  it('expands all-day events per day (end exclusive)', () => {
    const days = toCalendarEvents([
      rec({
        id: 'v',
        allDay: true,
        startsAt: '2026-10-24',
        endsAt: '2026-10-27',
        calendar: 'Holidays',
        location: null,
      }),
    ])
    expect(days.map((d) => d.date)).toEqual(['2026-10-24', '2026-10-25', '2026-10-26'])
    expect(days[0]).toMatchObject({ time: 'All day', allDay: true, start: 0, end: 0, calendar: 'Holidays', where: '' })
    expect(new Set(days.map((d) => d.id)).size).toBe(3)
  })

  it('keeps the five calendars and files anything else under Personal', () => {
    const names = ['Work', 'Family', 'Personal', 'Birthdays', 'Holidays', 'Vacation']
    const days = toCalendarEvents(
      names.map((calendar) =>
        rec({ id: calendar, allDay: true, startsAt: '2026-10-24', endsAt: '2026-10-25', calendar }),
      ),
    )
    expect(days.map((d) => d.calendar)).toEqual(['Work', 'Family', 'Personal', 'Birthdays', 'Holidays', 'Personal'])
  })

  it('caps very long all-day events and skips bad data', () => {
    expect(toCalendarEvents([rec({ allDay: true, startsAt: '2026-01-01', endsAt: '2030-01-01' })])).toHaveLength(31)
    expect(toCalendarEvents([rec({ startsAt: 'garbage', endsAt: 'garbage' })])).toHaveLength(0)
  })
})

describe('sync status', () => {
  const now = new Date('2026-10-20T12:00:00Z')

  it('says how long ago', () => {
    expect(ago(new Date('2026-10-20T11:59:30Z'), now)).toBe('just now')
    expect(ago(new Date('2026-10-20T11:56:00Z'), now)).toBe('4 min ago')
    expect(ago(new Date('2026-10-20T08:00:00Z'), now)).toBe('4 hr ago')
    expect(ago(new Date('2026-10-18T12:00:00Z'), now)).toBe('2 days ago')
  })

  it('labels each state', () => {
    expect(syncLabel({ kind: 'demo' }, now).tone).toBe('idle')
    expect(syncLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T11:59:30Z') }, now).text).toBe(
      'Synced with Google Calendar · just now',
    )
    expect(syncLabel({ kind: 'error', since: new Date('2026-10-20T10:00:00Z'), message: 'm' }, now)).toEqual({
      text: 'Calendar sync failing · started 2 hr ago',
      tone: 'error',
    })
  })

  it('combines the Google and Outlook sync rows', () => {
    expect(toSyncState([])).toEqual({ kind: 'waiting' })
    expect(toSyncState([{ id: 'outlook', syncedAt: '2026-10-20T11:50:00Z' }])).toEqual({ kind: 'waiting' })
    expect(toSyncState([{ id: 'google', syncedAt: '2026-10-20T11:58:00Z', error: null }])).toEqual({
      kind: 'ok',
      syncedAt: new Date('2026-10-20T11:58:00Z'),
      outlook: false,
      lastRun: new Date('2026-10-20T11:58:00Z'),
    })
    const both = toSyncState([
      { id: 'google', syncedAt: '2026-10-20T11:58:00Z' },
      { id: 'outlook', syncedAt: '2026-10-20T11:50:00Z' },
    ])
    expect(syncLabel(both, now).text).toBe('Synced with Google and Outlook · 10 min ago')
    const outlookDown = toSyncState([
      { id: 'google', syncedAt: '2026-10-20T11:58:00Z' },
      { id: 'outlook', syncedAt: '2026-10-20T11:58:00Z', error: 'gone', failingSince: '2026-10-20T11:00:00Z' },
    ])
    expect(syncLabel(outlookDown, now)).toEqual({ text: 'Outlook sync failing · started 1 hr ago', tone: 'error' })
  })

  it('tells Outlook events apart', () => {
    expect(fromOutlook({ id: 'outlook:abc:20261110T090000#2026-11-10' })).toBe(true)
    expect(fromOutlook({ id: 'me@gmail.com:abc' })).toBe(false)
  })

  it('tracks a Sync now press', () => {
    const before = toSyncState([
      { id: 'google', syncedAt: '2026-10-20T11:50:00Z' },
      { id: 'outlook', syncedAt: '2026-10-20T11:50:01Z', error: 'x' },
    ])
    expect(lastRunOf(before)).toBe(new Date('2026-10-20T11:50:00Z').getTime())
    // Google done, Outlook not yet: the run hasn't finished.
    const half = toSyncState([
      { id: 'google', syncedAt: '2026-10-20T11:59:00Z' },
      { id: 'outlook', syncedAt: '2026-10-20T11:50:01Z' },
    ])
    expect(lastRunOf(half)).toBe(new Date('2026-10-20T11:50:01Z').getTime())
    expect(lastRunOf({ kind: 'demo' })).toBe(0)
    expect(syncNowLabel(before, now, { syncing: true, failed: false }).text).toBe('Syncing calendars…')
    expect(syncNowLabel(before, now, { syncing: false, failed: true }).tone).toBe('error')
    expect(syncNowLabel(before, now, { syncing: false, failed: false })).toEqual(syncLabel(before, now))
  })

  it('formats syncing and failed pill states', () => {
    const ok: SyncState = { kind: 'ok', syncedAt: new Date('2026-10-20T11:58:00Z'), outlook: true }
    expect(syncPillLabel(ok, now, { syncing: true, failed: false })).toEqual({
      text: 'Syncing…',
      tone: 'idle',
      label: 'Syncing calendars…',
    })
    expect(syncPillLabel(ok, now, { syncing: false, failed: true })).toEqual({
      text: 'Sync failed',
      tone: 'error',
      label: "Couldn't start a sync. Check your connection.",
    })
  })

  it('formats error, waiting, and demo pill states', () => {
    const idle = { syncing: false, failed: false }
    expect(
      syncPillLabel(
        { kind: 'error', since: new Date('2026-10-20T11:00:00Z'), message: 'gone', source: 'outlook' },
        now,
        idle,
      ),
    ).toEqual({
      text: 'Sync error',
      tone: 'error',
      label: 'Outlook sync failing · started 1 hr ago',
    })
    expect(syncPillLabel({ kind: 'waiting' }, now, idle)).toEqual({
      text: 'Waiting',
      tone: 'idle',
      label: 'Waiting for first sync',
    })
    expect(syncPillLabel({ kind: 'demo' }, now, idle)).toEqual({
      text: 'Demo',
      tone: 'idle',
      label: 'Demo data, not synced',
    })
  })

  it('formats ok pill states across seconds, minutes, hours, and days', () => {
    const idle = { syncing: false, failed: false }
    expect(syncPillLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T11:59:30Z') }, now, idle)).toEqual({
      text: 'Synced now',
      tone: 'ok',
      label: 'Synced with Google Calendar · just now',
    })
    expect(syncPillLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T12:01:00Z') }, now, idle)).toEqual({
      text: 'Synced now',
      tone: 'ok',
      label: 'Synced with Google Calendar · just now',
    })
    expect(syncPillLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T11:58:00Z'), outlook: true }, now, idle)).toEqual(
      {
        text: 'Synced 2m',
        tone: 'ok',
        label: 'Synced with Google and Outlook · 2 min ago',
      },
    )
    expect(syncPillLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T09:00:00Z') }, now, idle)).toEqual({
      text: 'Synced 3h',
      tone: 'ok',
      label: 'Synced with Google Calendar · 3 hr ago',
    })
    expect(syncPillLabel({ kind: 'ok', syncedAt: new Date('2026-10-18T12:00:00Z') }, now, idle)).toEqual({
      text: 'Synced 2d',
      tone: 'ok',
      label: 'Synced with Google Calendar · 2 days ago',
    })
  })
})

describe('syncRowLabel', () => {
  const now = new Date('2026-10-20T12:00:00Z')
  const idle = { syncing: false, failed: false }

  it('says Up to date within a minute of a sync, else how long ago', () => {
    expect(syncRowLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T11:59:30Z') }, now, idle)).toEqual({
      text: 'Up to date',
      tone: 'ok',
      label: 'Synced with Google Calendar · just now',
    })
    expect(syncRowLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T11:58:00Z'), outlook: true }, now, idle)).toEqual({
      text: 'Synced 2m ago',
      tone: 'ok',
      label: 'Synced with Google and Outlook · 2 min ago',
    })
    expect(syncRowLabel({ kind: 'ok', syncedAt: new Date('2026-10-20T09:00:00Z') }, now, idle).text).toBe(
      'Synced 3h ago',
    )
    expect(syncRowLabel({ kind: 'ok', syncedAt: new Date('2026-10-18T12:00:00Z') }, now, idle).text).toBe(
      'Synced 2d ago',
    )
  })

  it('shows a sync under way and one that couldn’t start', () => {
    const ok: SyncState = { kind: 'ok', syncedAt: new Date('2026-10-20T11:58:00Z') }
    expect(syncRowLabel(ok, now, { syncing: true, failed: false })).toEqual({
      text: 'Syncing…',
      tone: 'idle',
      label: 'Syncing calendars…',
    })
    expect(syncRowLabel(ok, now, { syncing: false, failed: true })).toEqual({
      text: 'Sync failed',
      tone: 'error',
      label: "Couldn't start a sync. Check your connection.",
    })
  })

  it('names a failing sync, the first sync and demo data', () => {
    expect(
      syncRowLabel(
        { kind: 'error', since: new Date('2026-10-20T11:00:00Z'), message: 'gone', source: 'outlook' },
        now,
        idle,
      ),
    ).toEqual({
      text: 'Sync error',
      tone: 'error',
      label: 'Outlook sync failing · started 1 hr ago',
    })
    expect(syncRowLabel({ kind: 'waiting' }, now, idle).text).toBe('Waiting for first sync')
    expect(syncRowLabel({ kind: 'demo' }, now, idle)).toEqual({
      text: 'Demo data',
      tone: 'idle',
      label: 'Demo data, not synced',
    })
  })
})
