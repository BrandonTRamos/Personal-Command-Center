import { describe, expect, it } from 'vitest'
import type { Order } from '../../../src/data/types'
import { maintenanceSeed } from '../../../src/lib/maintenanceSeed'
import { checkWaiting } from '../../../src/lib/waiting'
import { bookingPatch } from '../../../src/lib/booking'
import { settingsForRun } from '../../../src/lib/notificationSettings'
import type { AppRecord, DeployJob } from '../aws-monitor/amplify'
import {
  badgeCount,
  DEFAULT_SETTINGS,
  localNow,
  orderNote,
  plan,
  type PlanAnswer,
  type PlanFindings,
  type PlanInput,
} from './plan'

const tz = 'America/New_York'
const at = (iso: string) => new Date(iso)
const base = (now: Date, extra: Partial<PlanInput> = {}): PlanInput => ({
  now,
  timeZone: tz,
  settings: DEFAULT_SETTINGS,
  appUrl: 'https://app',
  sent: new Set(),
  brief: { count: 2, first: 'Daycare pickup overlaps your call.' },
  tasksDueToday: 3,
  events: [],
  briefings: [],
  tasks: [],
  orders: [],
  ...extra,
})
// 12:00 in New York, after the morning brief's window.
const noon = at('2026-10-21T16:00:00Z')
const ev = (id: string, startsAt: string, extra = {}) => ({
  id,
  title: `Event ${id}`,
  location: 'Zoom',
  allDay: false,
  startsAt,
  ...extra,
})

describe('localNow', () => {
  it('gives the local date and minutes', () => {
    expect(localNow(at('2026-10-21T11:32:00Z'), tz)).toEqual({ date: '2026-10-21', minutes: 7 * 60 + 32 })
    // Still the 21st in New York.
    expect(localNow(at('2026-10-22T03:30:00Z'), tz)).toEqual({ date: '2026-10-21', minutes: 23 * 60 + 30 })
  })
})

describe('morning brief', () => {
  it('goes out at 7:30 local, once a day, within 4 hours', () => {
    expect(plan(base(at('2026-10-21T11:25:00Z')))).toHaveLength(0)
    const notes = plan(base(at('2026-10-21T11:32:00Z')))
    expect(notes.map((n) => [n.key, n.body])).toEqual([
      ['brief:2026-10-21', '2 things need you: Daycare pickup overlaps your call. · 3 tasks due today'],
    ])
    expect(plan(base(at('2026-10-21T11:37:00Z'), { sent: new Set(['brief:2026-10-21']) }))).toHaveLength(0)
    expect(plan(base(at('2026-10-21T15:35:00Z')))).toHaveLength(0) // 11:35, past the catch-up
  })

  it('words counts and the all-clear', () => {
    const body = (extra: Partial<PlanInput>) => plan(base(at('2026-10-21T11:32:00Z'), extra))[0].body
    expect(body({ brief: { count: 0 }, tasksDueToday: 0 })).toBe(
      'All clear: nothing in your brief and no tasks due today.',
    )
    expect(body({ brief: { count: 1, first: 'x' }, tasksDueToday: 1 })).toBe('1 thing needs you: x · 1 task due today')
  })

  it("names today's birthdays first, but not holidays or other days' birthdays", () => {
    const body = (extra: Partial<PlanInput>) => plan(base(at('2026-10-21T11:32:00Z'), extra))[0].body
    const day = (id: string, title: string, calendar: string, startsAt = '2026-10-21') => ({
      id,
      title,
      allDay: true,
      startsAt,
      calendar,
    })
    const mom = day('b1', 'Mom’s birthday', 'Birthdays')
    expect(
      body({
        events: [mom, day('h1', 'Veterans Day', 'Holidays'), day('b0', 'Jo’s birthday', 'Birthdays', '2026-10-22')],
      }),
    ).toBe('🎂 Mom’s birthday · 2 things need you: Daycare pickup overlaps your call. · 3 tasks due today')
    const four = ['Mom', 'Jake', 'Ana', 'Lee'].map((n, i) => day(`b${i}`, `${n}’s birthday`, 'Birthdays'))
    expect(body({ events: four, brief: { count: 0 }, tasksDueToday: 0 })).toBe(
      '🎂 Mom’s birthday, Jake’s birthday +2 more',
    )
    // The same birthday from two sources is named once; a birthday doesn't get a timed reminder.
    expect(
      plan(
        base(at('2026-10-21T11:32:00Z'), {
          events: [mom, { ...mom, id: 'b2' }],
          tasksDueToday: 0,
          brief: { count: 0 },
        }),
      ),
    ).toEqual([expect.objectContaining({ body: '🎂 Mom’s birthday' })])
  })

  it('follows the settings', () => {
    expect(
      plan(base(at('2026-10-21T11:32:00Z'), { settings: { ...DEFAULT_SETTINGS, briefEnabled: false } })),
    ).toHaveLength(0)
    const evening = { ...DEFAULT_SETTINGS, briefTime: '18:00' }
    expect(plan(base(at('2026-10-21T21:55:00Z'), { settings: evening }))).toHaveLength(0) // 17:55
    expect(plan(base(at('2026-10-21T22:02:00Z'), { settings: evening }))[0].key).toBe('brief:2026-10-21')
  })

  it('still goes out at the chosen time after an earlier run failed to read the settings', () => {
    // A 7:30 run that couldn't read the settings ends before planning, so nothing is recorded as sent.
    const settings = settingsForRun({ data: { ...DEFAULT_SETTINGS, briefTime: '09:00' } })
    expect(() => settingsForRun({ data: null, errors: [{ message: 'Network error' }] })).toThrow()
    expect(plan(base(at('2026-10-21T12:55:00Z'), { settings }))).toHaveLength(0) // 8:55
    expect(plan(base(at('2026-10-21T13:02:00Z'), { settings, sent: new Set() }))[0].key).toBe('brief:2026-10-21') // 9:02
  })
})

describe('event reminders', () => {
  it('reminds timed events within the lead time, once per start time', () => {
    const notes = plan(
      base(noon, {
        events: [
          ev('a', '2026-10-21T12:12:00-04:00'), // 12 min away
          ev('b', '2026-10-21T12:30:00-04:00'), // 30 min away: not yet
          ev('c', '2026-10-21T11:50:00-04:00'), // already started
          ev('d', '2026-10-21', { allDay: true }),
          ev('e', '2026-10-21T16:10:00Z'), // 10 min away, written in UTC
        ],
      }),
    )
    expect(notes.map((n) => n.key)).toEqual(['event:a:2026-10-21T12:12:00-04:00', 'event:e:2026-10-21T16:10:00Z'])
    expect([notes[0].title, notes[0].body]).toEqual(['Event a in 12 min', '12:12 PM · Zoom'])
  })

  it('reminds a moved event again', () => {
    const sent = new Set(['event:a:2026-10-21T12:12:00-04:00'])
    expect(plan(base(noon, { events: [ev('a', '2026-10-21T12:12:00-04:00')], sent }))).toHaveLength(0)
    expect(plan(base(noon, { events: [ev('a', '2026-10-21T12:14:00-04:00')], sent }))).toHaveLength(1)
  })

  it('follows the settings', () => {
    const off = { ...DEFAULT_SETTINGS, remindersEnabled: false }
    expect(plan(base(noon, { settings: off, events: [ev('a', '2026-10-21T12:12:00-04:00')] }))).toHaveLength(0)
    const hour = { ...DEFAULT_SETTINGS, reminderMinutes: 60 }
    const events = [ev('b', '2026-10-21T12:30:00-04:00'), ev('f', '2026-10-21T13:20:00-04:00')]
    expect(plan(base(noon, { settings: hour, events })).map((n) => n.title)).toEqual(['Event b in 30 min'])
  })
})

describe('new briefings', () => {
  const pub = (id: string, iso: string) => ({ id, title: `Briefing ${id}`, source: 'Grokbot', publishedAt: iso })
  const fresh = [pub('a', '2026-10-21T15:58:00Z'), pub('old', '2026-10-21T14:30:00Z')]
  const briefingNotes = (extra: Partial<PlanInput>) =>
    plan(base(noon, extra)).filter((n) => n.key.startsWith('briefing:'))

  it('only when turned on, only recent ones, once each, opening the briefing', () => {
    expect(briefingNotes({ briefings: fresh })).toHaveLength(0)
    const settings = { ...DEFAULT_SETTINGS, briefingsEnabled: true }
    expect(briefingNotes({ settings, briefings: fresh })).toEqual([
      {
        key: 'briefing:a',
        title: 'Briefing a',
        body: 'New briefing from Grokbot',
        url: 'https://app/?briefing=a',
        tag: 'briefing:a',
      },
    ])
    expect(briefingNotes({ settings, briefings: fresh, sent: new Set(['briefing:a']) })).toHaveLength(0)
  })
})

describe('badgeCount', () => {
  it('counts what agents added since the app was last open', () => {
    const items = {
      brief: [{ createdAt: '2026-10-22T11:59:00.000Z' }, { createdAt: '2026-10-22T12:05:00.000Z' }],
      tasks: [
        { createdAt: '2026-10-22T12:10:00.000Z', source: 'Grokbot' }, // new from an agent
        { createdAt: '2026-10-22T12:10:00.000Z', source: null }, // the user's own
        { createdAt: '2026-10-22T11:00:00.000Z', source: 'Grokbot' }, // before
      ],
      briefings: [
        { publishedAt: '2026-10-22T12:30:00.000Z', readAt: null }, // new and unread
        { publishedAt: '2026-10-22T12:31:00.000Z', readAt: '2026-10-22T12:40:00.000Z' }, // read elsewhere
        { publishedAt: '2026-10-22T09:00:00.000Z', readAt: null }, // before
      ],
    }
    expect(badgeCount('2026-10-22T12:00:00.000Z', items)).toBe(3)
    expect(badgeCount('2026-10-22T13:00:00.000Z', items)).toBe(0)
  })
})

describe('task reminders', () => {
  // Due at 17:00 New York time on Oct 21 (21:00 UTC).
  const task = (extra = {}) => ({ id: 't1', title: 'Pay rent', due: '2026-10-21', dueTime: '17:00', ...extra })
  const keys = (now: string, tasks: ReturnType<typeof task>[], sent: string[] = []) =>
    plan(base(at(now), { tasks, sent: new Set(sent) }))
      .filter((n) => n.key.startsWith('task:'))
      .map((n) => [n.key, n.title, n.body])

  it('goes out at the lead time, on the run nearest it', () => {
    const t = task({ remindBefore: 15 }) // 16:45 local = 20:45 UTC
    expect(keys('2026-10-21T20:40:00Z', [t])).toEqual([]) // 16:40, too early
    expect(keys('2026-10-21T20:43:00Z', [t])).toEqual([
      ['task:t1:2026-10-21T17:00:15', 'Pay rent', 'Due today at 5 PM'],
    ])
    expect(keys('2026-10-21T20:47:00Z', [t], ['task:t1:2026-10-21T17:00:15'])).toEqual([]) // once
    expect(keys('2026-10-21T21:50:00Z', [t])).toEqual([]) // over an hour late: skipped
  })

  it('handles "at the time", a set time that day, and the day before', () => {
    expect(keys('2026-10-21T21:00:00Z', [task({ remindBefore: 0 })])).toHaveLength(1)
    expect(keys('2026-10-21T12:00:00Z', [task({ remindAt: '08:00' })])).toEqual([
      ['task:t1:2026-10-21T17:00:08:00', 'Pay rent', 'Due today at 5 PM'],
    ])
    expect(keys('2026-10-20T21:00:00Z', [task({ remindBefore: 1440 })])).toEqual([
      ['task:t1:2026-10-21T17:00:1440', 'Pay rent', 'Due tomorrow at 5 PM'],
    ])
  })

  it('needs a due time and a reminder, and re-arms when the time changes', () => {
    expect(keys('2026-10-21T21:00:00Z', [task()])).toEqual([])
    expect(keys('2026-10-21T21:00:00Z', [task({ dueTime: undefined, remindBefore: 0 })])).toEqual([])
    const moved = task({ dueTime: '17:30', remindBefore: 30 })
    expect(keys('2026-10-21T21:00:00Z', [moved], ['task:t1:2026-10-21T17:00:30'])).toHaveLength(1)
  })
})

describe('waiting tasks', () => {
  const waiting = (extra = {}) => ({
    id: 'w1',
    title: 'Fence quote',
    due: '2026-10-21',
    dueTime: '17:00',
    remindBefore: 0,
    waitingSince: '2026-10-18T14:00:00Z',
    waitingOn: 'Ace Fencing',
    followUp: '2026-10-21',
    ...extra,
  })
  const notes = (now: string, tasks: ReturnType<typeof waiting>[], sent: string[] = []) =>
    plan(base(at(now), { tasks, sent: new Set(sent) }))
      .filter((n) => n.key.startsWith('task:') || n.key.startsWith('followup:'))
      .map((n) => [n.key, n.title, n.body])

  it('pauses the due-time reminder', () => {
    expect(notes('2026-10-21T21:00:00Z', [waiting({ followUp: null })])).toEqual([])
  })

  it('sends one follow-up at the morning brief time on the follow-up day', () => {
    // 7:30 New York = 11:30 UTC.
    expect(notes('2026-10-21T11:00:00Z', [waiting()])).toEqual([])
    expect(notes('2026-10-21T11:31:00Z', [waiting()])).toEqual([
      ['followup:w1:2026-10-21', 'Follow up: Fence quote', 'Waiting on Ace Fencing for 3 days'],
    ])
    expect(notes('2026-10-21T11:36:00Z', [waiting()], ['followup:w1:2026-10-21'])).toEqual([])
    // Even with the brief itself turned off.
    const off = plan(
      base(at('2026-10-21T11:31:00Z'), { tasks: [waiting()], settings: { ...DEFAULT_SETTINGS, briefEnabled: false } }),
    )
    expect(off.map((n) => n.key)).toEqual(['followup:w1:2026-10-21'])
    // Not on other days, and not once it's back to open.
    expect(notes('2026-10-20T11:31:00Z', [waiting()])).toEqual([])
    expect(notes('2026-10-21T11:31:00Z', [waiting({ waitingSince: null, dueTime: null })])).toEqual([])
    expect(notes('2026-10-21T11:31:00Z', [waiting({ waitingOn: null, waitingSince: '2026-10-21T10:00:00Z' })])).toEqual(
      [['followup:w1:2026-10-21', 'Follow up: Fence quote', 'Waiting since today']],
    )
  })
})

describe('a House job waiting on someone', () => {
  it('gets the same follow-up push as any waiting task, due date or not', () => {
    const [dated, undated] = maintenanceSeed('2026-10-01')
    const waiting = (job: typeof dated, due: string | null) => ({
      ...job,
      due,
      ...checkWaiting({ on: 'Lawn Doctor', followUp: '2026-10-21' }, {}, new Date('2026-10-18T14:00:00Z')),
    })
    const notes = plan(
      base(at('2026-10-21T11:31:00Z'), { tasks: [waiting(dated, '2026-10-15'), waiting(undated, null)] }),
    )
      .filter((n) => n.key.startsWith('followup:'))
      .map((n) => [n.title, n.body])
    expect(notes).toEqual([
      [`Follow up: ${dated.title}`, 'Waiting on Lawn Doctor for 3 days'],
      [`Follow up: ${undated.title}`, 'Waiting on Lawn Doctor for 3 days'],
    ])
  })
})

describe('order updates', () => {
  // Noon in New York on Wed, Oct 21.
  const order = (o: Partial<Order> = {}): Order => ({
    id: 'o1',
    item: 'Running shoes',
    store: 'Nike',
    status: 'out_for_delivery',
    statusAt: '2026-10-21T15:50:00Z',
    statusBy: 'Inbox agent',
    createdAt: '2026-10-18T12:00:00Z',
    ...o,
  })
  const notes = (orders: Order[], extra: Partial<PlanInput> = {}) =>
    plan(base(noon, { brief: { count: 0 }, tasksDueToday: 0, orders, ...extra }))

  it('pushes an agent’s status change, opening Orders', () => {
    expect(notes([order()])).toEqual([
      {
        key: 'order:o1:out_for_delivery:2026-10-21T15:50:00Z',
        title: 'Out for delivery: Running shoes',
        body: 'Nike · Arriving today',
        url: 'https://app/?page=orders',
        tag: 'order:o1',
      },
    ])
  })

  it('skips the user’s own changes, old ones, sent ones and all of them when turned off', () => {
    expect(notes([order({ statusBy: undefined })])).toHaveLength(0)
    expect(notes([order({ statusAt: '2026-10-21T14:30:00Z' })])).toHaveLength(0)
    expect(notes([order()], { sent: new Set(['order:o1:out_for_delivery:2026-10-21T15:50:00Z']) })).toHaveLength(0)
    expect(notes([order()], { settings: { ...DEFAULT_SETTINGS, ordersEnabled: false } })).toHaveLength(0)
  })

  it('pushes a change back to an earlier status again', () => {
    const sent = new Set(['order:o1:shipped:2026-10-21T14:00:00Z'])
    expect(notes([order({ status: 'shipped', statusAt: '2026-10-21T15:55:00Z' })], { sent })).toHaveLength(1)
  })

  it('words new orders, arrival dates in the app’s day, and done orders', () => {
    const today = '2026-10-21'
    const added = order({ status: 'shipped', eta: '2026-10-22', createdAt: '2026-10-21T15:50:01Z' })
    expect(orderNote(added, today)).toEqual({
      title: 'New order: Running shoes',
      body: 'Shipped · Nike · Arrives tomorrow',
    })
    expect(orderNote(order({ status: 'delayed', eta: '2026-10-24' }), today).body).toBe(
      'Nike · Now expected Sat, Oct 24 · in 3 days',
    )
    expect(orderNote(order({ status: 'arrived' }), today)).toEqual({ title: 'Arrived: Running shoes', body: 'Nike' })
    expect(orderNote(order({ status: 'cancelled', store: undefined }), today)).toEqual({
      title: 'Cancelled: Running shoes',
      body: 'Updated by Inbox agent',
    })
  })
})

describe('research and follow-up answers', () => {
  const findings = (over: Partial<PlanFindings> = {}): PlanFindings => ({
    id: 'n1',
    title: 'Whole-house humidifier',
    text: 'Aprilaire 600 vs 700?',
    findings: '\nThe 700 is fan-powered and fits up to 4,200 sq ft.\nMore detail.',
    researchSource: 'Research agent',
    researchedAt: '2026-10-21T15:50:00Z',
    ...over,
  })
  const answer = (over: Partial<PlanAnswer> = {}): PlanAnswer => ({
    id: 'f1',
    note: { id: 'n1', text: 'Aprilaire 600 vs 700?' },
    answer: 'Yes, the 600 is quieter.',
    answeredBy: 'Research agent',
    answeredAt: '2026-10-21T15:55:00Z',
    ...over,
  })
  const notes = (research: PlanInput['research'], extra: Partial<PlanInput> = {}) =>
    plan(base(noon, { brief: { count: 0 }, tasksDueToday: 0, research, ...extra }))

  it('pushes findings and answers posted in the last hour, opening the note', () => {
    expect(notes({ findings: [findings()], answers: [answer()] })).toEqual([
      {
        key: 'research:n1:2026-10-21T15:50:00Z',
        title: 'Research ready: Whole-house humidifier',
        body: 'Research agent: The 700 is fan-powered and fits up to 4,200 sq ft.',
        url: 'https://app/?note=n1',
        tag: 'note:n1',
      },
      {
        key: 'answer:f1:2026-10-21T15:55:00Z',
        title: 'Answer ready: Aprilaire 600 vs 700?',
        body: 'Research agent: Yes, the 600 is quieter.',
        url: 'https://app/?note=n1',
        tag: 'note:n1',
      },
    ])
  })

  it('skips old, already sent, task and switched-off ones', () => {
    expect(notes({ findings: [findings({ researchedAt: '2026-10-21T14:30:00Z' })], answers: [] })).toHaveLength(0)
    expect(
      notes({
        findings: [findings({ taskId: 't1' })],
        answers: [answer({ note: { id: 'n1', text: 'x', taskId: 't1' } })],
      }),
    ).toHaveLength(0)
    expect(
      notes({ findings: [findings()], answers: [] }, { sent: new Set(['research:n1:2026-10-21T15:50:00Z']) }),
    ).toHaveLength(0)
    expect(
      notes(
        { findings: [findings()], answers: [answer()] },
        { settings: { ...DEFAULT_SETTINGS, researchEnabled: false } },
      ),
    ).toHaveLength(0)
  })

  it('shortens a long first line', () => {
    const [note] = notes({ findings: [], answers: [answer({ answer: 'x'.repeat(200), answeredBy: undefined })] })
    expect(note.body).toBe(`An agent: ${'x'.repeat(119)}…`)
  })
})

describe('House bookings', () => {
  // Noon in New York on Fri, Nov 20, 2026.
  const now = at('2026-11-20T17:00:00Z')
  const vendors = [
    { id: 'v1', name: 'Lawn Doctor', createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z' },
  ]
  const [job] = maintenanceSeed('2026-10-01')
  const booked = (
    by: string | undefined,
    when = at('2026-11-20T16:50:00Z'),
    change: Partial<{ date: string; time: string; vendorId: string | null }> = {},
  ) => ({
    ...job,
    ...bookingPatch(
      job,
      { state: 'booked', date: '2026-11-24', time: '09:00', vendorId: 'v1', ...change },
      { today: '2026-11-20', now: when, by, vendors },
    ),
  })
  const notes = (tasks: PlanInput['tasks'], extra: Partial<PlanInput> = {}) =>
    plan(base(now, { brief: { count: 0 }, tasksDueToday: 0, tasks, vendors, ...extra })).filter((n) =>
      n.key.startsWith('booked:'),
    )

  it('pushes an agent’s booking with the Job, the Vendor and the appointment, opening that Job in House', () => {
    expect(notes([booked('House agent')])).toEqual([
      {
        key: `booked:${job.id}:2026-11-20T16:50:00.000Z`,
        title: `Booked: ${job.title}`,
        body: 'Lawn Doctor · Tue, Nov 24, 9:00 AM',
        url: `https://app/?house=${job.maintenanceId}`,
        tag: `booked:${job.maintenanceId}`,
      },
    ])
  })

  it('pushes each booking once, and a rebooking to a new time again, replacing the earlier notification', () => {
    const first = notes([booked('House agent')])
    expect(notes([booked('House agent')], { sent: new Set(first.map((n) => n.key)) })).toHaveLength(0)
    const rebooked = notes([booked('House agent', at('2026-11-20T16:58:00Z'), { time: '13:30' })], {
      sent: new Set(first.map((n) => n.key)),
    })
    expect(rebooked.map((n) => [n.body, n.tag])).toEqual([['Lawn Doctor · Tue, Nov 24, 1:30 PM', first[0].tag]])
  })

  it('sends nothing for Brandon’s own booking, To book, a cleared booking or one older than an hour', () => {
    expect(notes([booked(undefined)])).toHaveLength(0)
    const toBook = {
      ...job,
      ...bookingPatch(
        job,
        { state: 'to_book', vendorId: 'v1' },
        { today: '2026-11-20', now: at('2026-11-20T16:50:00Z'), by: 'House agent', vendors },
      ),
    }
    expect(notes([toBook])).toHaveLength(0)
    expect(
      notes([
        {
          ...booked('House agent'),
          ...bookingPatch(job, { state: 'clear' }, { today: '2026-11-20', now, by: 'House agent', vendors }),
        },
      ]),
    ).toHaveLength(0)
    expect(notes([booked('House agent', at('2026-11-20T15:59:00Z'))])).toHaveLength(0)
    expect(notes([booked('House agent', at('2026-11-20T16:01:00Z'))])).toHaveLength(1)
  })

  it('sends nothing with the Bookings switch off', () => {
    expect(notes([booked('House agent')], { settings: { ...DEFAULT_SETTINGS, bookingsEnabled: false } })).toHaveLength(
      0,
    )
    expect(DEFAULT_SETTINGS.bookingsEnabled).toBe(true)
  })

  it('names the appointment alone with no Vendor, and the year when it isn’t this year', () => {
    expect(notes([booked('House agent', undefined, { vendorId: null })]).map((n) => n.body)).toEqual([
      'Tue, Nov 24, 9:00 AM',
    ])
    expect(notes([booked('House agent', undefined, { date: '2027-01-05', time: '08:05' })]).map((n) => n.body)).toEqual(
      ['Lawn Doctor · Tue, Jan 5, 2027, 8:05 AM'],
    )
  })

  it('words the day in the app’s timezone, not the server’s UTC', () => {
    // 9:30 PM on Dec 31 in New York is already 2027 in UTC: a Jan 2 appointment is next year's, so it names the year.
    const late = at('2027-01-01T02:30:00Z')
    const newYear = booked('House agent', at('2027-01-01T02:20:00Z'), { date: '2027-01-02', time: '10:00' })
    expect(
      plan(base(late, { brief: { count: 0 }, tasksDueToday: 0, tasks: [newYear], vendors }))
        .filter((n) => n.key.startsWith('booked:'))
        .map((n) => n.body),
    ).toEqual(['Lawn Doctor · Sat, Jan 2, 2027, 10:00 AM'])
  })
})

describe('failed builds', () => {
  // Noon in New York on Thu, Nov 26, 2026.
  const now = at('2026-11-26T17:00:00Z')
  const job = (
    id: string,
    status: string,
    endedAt: string | null = '2026-11-26T16:50:00.000Z',
    extra: Partial<DeployJob> = {},
  ): DeployJob => ({
    id,
    status,
    commitId: 'abc123',
    commitMessage: `Merge pull request #${id} from someone/t3/branch-${id}`,
    startedAt: endedAt,
    endedAt,
    jobType: 'RELEASE',
    ...extra,
  })
  const app = (jobs: DeployJob[], branches: AppRecord['branches'] = []): AppRecord => ({
    id: 'app1',
    region: 'us-east-1',
    name: 'Command Center',
    repository: null,
    defaultDomain: 'app1.amplifyapp.com',
    productionBranch: 'main',
    jobs,
    branches,
  })
  const notes = (apps: AppRecord[], extra: Partial<PlanInput> = {}) =>
    plan(base(now, { brief: { count: 0 }, tasksDueToday: 0, apps, ...extra })).filter((n) => n.key.startsWith('build:'))

  it('pushes a failed production build with its branch, commit and build number, opening the AWS page', () => {
    expect(notes([app([job('58', 'FAILED'), job('57', 'SUCCEED')])])).toEqual([
      {
        key: 'build:app1:main:58',
        title: 'Build failed: Command Center',
        body: 'main · PR #58 · t3/branch-58 · Build #58',
        url: 'https://app/?page=aws',
        tag: 'build:app1:main',
      },
    ])
  })

  it('pushes each failure once, and a newer failure again, replacing the earlier notification', () => {
    const first = notes([app([job('58', 'FAILED')])])
    expect(notes([app([job('58', 'FAILED')])], { sent: new Set(first.map((n) => n.key)) })).toHaveLength(0)
    const again = notes([app([job('59', 'FAILED'), job('58', 'FAILED')])], { sent: new Set(first.map((n) => n.key)) })
    expect(again.map((n) => [n.key, n.tag])).toEqual([['build:app1:main:59', first[0].tag]])
  })

  it('sends nothing for builds that passed, are still running, or failed before a later successful deploy', () => {
    expect(notes([app([job('58', 'SUCCEED'), job('57', 'FAILED')])])).toHaveLength(0)
    expect(notes([app([job('58', 'RUNNING', null), job('57', 'SUCCEED')])])).toHaveLength(0)
    expect(notes([app([job('58', 'CANCELLED')])])).toHaveLength(0)
    // A running deploy after a failure doesn't hide the failure.
    expect(notes([app([job('59', 'RUNNING', null), job('58', 'FAILED')])]).map((n) => n.key)).toEqual([
      'build:app1:main:58',
    ])
  })

  it('pushes a failure within 12 hours, but not an older one', () => {
    expect(notes([app([job('58', 'FAILED', '2026-11-26T05:01:00.000Z')])])).toHaveLength(1)
    expect(notes([app([job('58', 'FAILED', '2026-11-26T04:59:00.000Z')])])).toHaveLength(0)
    // No end time recorded: goes by when it started.
    expect(notes([app([job('58', 'FAILED', null, { startedAt: '2026-11-26T16:40:00.000Z' })])])).toHaveLength(1)
    expect(notes([app([job('58', 'FAILED', null)])])).toHaveLength(0)
  })

  it("pushes other branches' latest failed build, tagged per branch", () => {
    const branches = [
      {
        name: 'dev',
        stage: 'DEVELOPMENT',
        latest: job('12', 'FAILED', undefined, { jobType: 'MANUAL', commitMessage: null }),
      },
      { name: 'pr-63', stage: 'PULL_REQUEST', latest: job('3', 'SUCCEED') },
      { name: 'old', stage: null, latest: null },
    ]
    expect(notes([app([job('58', 'SUCCEED')], branches)]).map((n) => [n.key, n.body, n.tag])).toEqual([
      ['build:app1:dev:12', 'dev · Manual deploy · Build #12', 'build:app1:dev'],
    ])
  })

  it('sends nothing with the Failed builds switch off', () => {
    expect(
      notes([app([job('58', 'FAILED')])], { settings: { ...DEFAULT_SETTINGS, buildsEnabled: false } }),
    ).toHaveLength(0)
    expect(DEFAULT_SETTINGS.buildsEnabled).toBe(true)
  })
})
