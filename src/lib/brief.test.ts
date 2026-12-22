import { describe, expect, it } from 'vitest'
import type { Decision, Summary } from '../data/types'
import { snoozedLabel, snoozeOptions, taskFromSummary, undoFields, undoneItem } from './briefActions'
import {
  reconcileDecisions,
  briefForToday,
  briefDayFilter,
  decisionCleanupFilter,
  doneOnBriefDay,
  nextDecisionChange,
  onBriefDay,
  showingNow,
} from './briefDay'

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

  it('counts only cleared items on that day’s brief', () => {
    const items = [
      { date: '2026-10-22', completedAt: '2026-10-22T13:00:00.000Z' }, // done today
      { date: '2026-10-21', snoozedUntil: '2026-10-22T12:00:00.000Z', completedAt: '2026-10-22T14:00:00.000Z' }, // snoozed into today, then done
      { date: '2026-10-22' }, // still open
      { date: '2026-10-22', snoozedUntil: '2026-10-23T12:00:00.000Z' }, // snoozed to tomorrow, not done
      { date: '2026-10-21', snoozedUntil: '2026-10-22T02:00:00.000Z', completedAt: '2026-10-22T02:30:00.000Z' }, // yesterday's (10 PM NY)
    ]
    expect(doneOnBriefDay(items, '2026-10-22', ny)).toBe(2)
  })
})

it('mixes questions with ordinary items by creation time and counts each visible question once', () => {
  const now = new Date('2026-10-22T15:00:00Z')
  const item = { date: '2026-10-22', source: 'Helper', text: 'Mail arrived' }
  const question = {
    id: 'visit',
    source: 'House agent',
    text: 'When?',
    choices: [
      { id: 'am', label: 'Morning' },
      { id: 'pm', label: 'Afternoon' },
    ],
    createdAt: '2026-10-22T13:00:00.000Z',
    expiresAt: '2026-10-22T17:00:00.000Z',
  }
  const summaries = [
    { ...item, id: 'new', createdAt: '2026-10-22T14:00:00.000Z' },
    { ...item, id: 'done', completedAt: '2026-10-22T12:00:00.000Z' },
    { ...item, id: 'old', createdAt: '2026-10-22T12:00:00.000Z' },
  ]
  const { brief, doneCount } = briefForToday(summaries, [question], now)
  expect(brief.map((row) => row.id)).toEqual(['old', 'visit', 'new'])
  expect(doneCount).toBe(1)
  expect(briefForToday([summaries[1]], [question], now)).toEqual({ brief: [question], updates: [], doneCount: 1 })
})

it('splits updates from what needs Brandon, each oldest first', () => {
  const now = new Date('2026-10-22T15:00:00Z')
  const at = (hour: number) => `2026-10-22T${hour}:00:00.000Z`
  const item = { date: '2026-10-22', source: 'Helper', text: 'Mail arrived' }
  const update = { ...item, kind: 'update' as const }
  const question = { id: 'visit', source: 'House agent', text: 'When?', choices: [], expiresAt: at(17) }
  const ids = (summaries: Summary[], questions: Decision[] = []) => {
    const { brief, updates, doneCount } = briefForToday(summaries, questions, now)
    return [brief.map((b) => b.id), updates.map((u) => u.id), doneCount]
  }
  const summaries: Summary[] = [
    { ...update, id: 'late update', createdAt: at(14) },
    { ...item, id: 'mail', createdAt: at(13) },
    { ...update, id: 'early update', createdAt: at(10) },
    { ...update, id: 'asleep', createdAt: at(10), snoozedUntil: at(16) },
    { ...update, id: 'woken', date: '2026-10-21', createdAt: '2026-10-21T12:00:00.000Z', snoozedUntil: at(12) },
    { ...update, id: 'read', createdAt: at(10), completedAt: at(12) },
    { ...item, id: 'done', createdAt: at(10), completedAt: at(12) },
  ]
  expect(ids(summaries, [{ ...question, createdAt: at(12) }])).toEqual([
    ['visit', 'mail'],
    ['woken', 'early update', 'late update'],
    2,
  ])
  // All clear, with an update left.
  expect(ids([summaries[0], summaries[6]])).toEqual([[], ['late update'], 1])
})

it('keeps questions overnight through the spring clock change and expires only unresolved ones', () => {
  const question = {
    id: 'visit',
    source: 'House agent',
    text: 'When?',
    choices: [
      { id: 'am', label: 'Morning' },
      { id: 'skip', label: 'Skip' },
    ],
    createdAt: '2026-03-07T23:55:00-05:00',
    expiresAt: '2026-03-08T03:00:00.000-04:00',
  }
  const saved = [
    question,
    { ...question, id: 'skip', choiceId: 'skip', answeredAt: '2026-03-07T23:59:00-05:00' },
    { ...question, id: 'dismiss', dismissedAt: '2026-03-08T00:00:00-05:00' },
  ]
  const at = (time: string) => briefForToday([], saved, new Date(time))
  expect(at('2026-03-08T00:00:00-05:00')).toEqual({ brief: [question], updates: [], doneCount: 1 })
  expect(at('2026-03-08T01:59:59.999-05:00')).toEqual({ brief: [question], updates: [], doneCount: 1 })
  expect(at(question.expiresAt)).toEqual({ brief: [], updates: [], doneCount: 1 })
  expect(at('2026-03-09T00:00:00-04:00')).toEqual({ brief: [], updates: [], doneCount: 0 })
})

it('keeps decisions created exactly 90 days ago through the fall clock change', () => {
  // Midnight UTC daily run. Only older creations should lose their retry protection.
  expect(decisionCleanupFilter(Date.parse('2027-01-18T00:00:00Z'), 90)).toEqual({
    createdAt: { lt: '2026-10-20T00:00:00.000Z' },
  })
})

describe('snooze', () => {
  const at = (h: number, m = 0) => new Date(2026, 9, 22, h, m)

  it('wakes once at 8 AM after the fall clock change and drops Snooze exactly one hour before expiry', () => {
    const now = new Date('2026-10-31T23:50:00-04:00')
    const deadline = new Date('2026-11-01T09:10:30.123-05:00')
    const [hour, tomorrow] = snoozeOptions(now, deadline)
    expect(hour.until.toISOString()).toBe('2026-11-01T04:50:00.000Z')
    expect(tomorrow.until.toISOString()).toBe('2026-11-01T13:00:00.000Z')
    const question = {
      id: 'visit',
      source: 'House agent',
      text: 'Which visit?',
      createdAt: now.toISOString(),
      choices: [
        { id: 'am', label: 'Morning' },
        { id: 'pm', label: 'Afternoon' },
      ],
      expiresAt: deadline.toISOString(),
      snoozedUntil: tomorrow.until.toISOString(),
    }
    const view = (iso: string) => briefForToday([], [question], new Date(iso))
    const empty = { brief: [], updates: [], doneCount: 0 }
    expect(view('2026-11-01T04:00:00Z')).toEqual(empty)
    expect(view('2026-11-01T12:59:59.999Z')).toEqual(empty)
    expect(nextDecisionChange([question], now)).toBe(tomorrow.until.getTime())
    expect(view(question.snoozedUntil)).toEqual({ brief: [question], updates: [], doneCount: 0 })
    const cutoff = new Date('2026-11-01T13:10:30.123Z')
    expect(nextDecisionChange([question], tomorrow.until)).toBe(cutoff.getTime())
    expect(nextDecisionChange([question], cutoff)).toBe(deadline.getTime())
    expect(view(question.expiresAt)).toEqual(empty)
    expect(view('2026-11-02T13:00:00Z')).toEqual(empty)
  })

  it('offers only brief times strictly before the question deadline', () => {
    const times = (deadline: Date) => snoozeOptions(at(9), deadline).map((o) => o.shortLabel)
    expect(times(at(10))).toEqual([])
    expect(times(at(18))).toEqual(['1h'])
    expect(times(new Date(2026, 9, 23, 8))).toEqual(['1h', '6 PM'])
    expect(times(new Date(2026, 9, 23, 8, 0, 0, 1))).toEqual(['1h', '6 PM', 'Tomorrow 8 AM'])
  })

  it('offers "this evening" only while it is more than an hour off', () => {
    expect(snoozeOptions(at(9)).map((o) => o.label)).toEqual([
      'For an hour',
      'Until this evening (6 PM)',
      'Until tomorrow morning (8 AM)',
    ])
    expect(snoozeOptions(at(17, 30)).map((o) => o.label)).toEqual(['For an hour', 'Until tomorrow morning (8 AM)'])
    expect(snoozeOptions(at(9))[1].until.getHours()).toBe(18)
  })

  it('gives each choice a short chip label beside its full one', () => {
    expect(snoozeOptions(at(9)).map((o) => [o.shortLabel, o.label])).toEqual([
      ['1h', 'For an hour'],
      ['6 PM', 'Until this evening (6 PM)'],
      ['Tomorrow 8 AM', 'Until tomorrow morning (8 AM)'],
    ])
    expect(snoozeOptions(at(17, 30)).map((o) => o.shortLabel)).toEqual(['1h', 'Tomorrow 8 AM'])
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

describe('undo', () => {
  const at = '2026-10-22T15:00:00.000Z' // 11 AM in New York
  const fresh = { id: 's', date: '2026-10-22', source: 'Grokbot', text: 'Reply to Mike' }
  // Written yesterday, snoozed until 8 AM today, so it's on today's brief.
  const carried = { ...fresh, date: '2026-10-21', snoozedUntil: '2026-10-22T12:00:00.000Z' }
  const inAnHour = '2026-10-22T16:00:00.000Z'
  const onToday = (item: { date: string; snoozedUntil?: string; completedAt?: string }) =>
    onBriefDay(item, '2026-10-22', ny) && showingNow(item, at)

  it('puts back the earlier snooze of an item carried over from another day', () => {
    expect(onToday(carried)).toBe(true)
    const cleared = { kind: 'snooze' as const, item: carried, until: inAnHour }
    expect(undoFields(cleared)).toEqual({ snoozedUntil: '2026-10-22T12:00:00.000Z' })
    expect(undoneItem(cleared)).toEqual(carried)
    expect(onToday(undoneItem(cleared))).toBe(true)
  })

  it('clears the snooze of an item that had none', () => {
    const cleared = { kind: 'snooze' as const, item: fresh, until: inAnHour }
    expect(undoFields(cleared)).toEqual({ snoozedUntil: null })
    expect(undoneItem(cleared).snoozedUntil).toBeUndefined()
    expect(onToday(undoneItem(cleared))).toBe(true)
    // Demo mode merges it over the snoozed copy, so it has to clear the snooze, not just leave it out.
    const snoozed = { ...fresh, snoozedUntil: inAnHour }
    expect(onToday({ ...snoozed, ...undoneItem(cleared) })).toBe(true)
  })

  it('reopens a checked-off item or one made into a task', () => {
    for (const cleared of [
      { kind: 'done' as const, item: carried },
      { kind: 'task' as const, item: carried, taskId: 't' },
    ]) {
      expect(undoFields(cleared)).toEqual({ completedAt: null, taskId: null })
      expect(undoneItem(cleared)).toEqual({ ...carried, completedAt: undefined, taskId: undefined })
      expect(onToday(undoneItem(cleared))).toBe(true)
    }
  })
})

it('counts an explicit Skip once on the local answer day, even past expiry, independently of ordinary Undo', () => {
  const answered = {
    id: 'visit',
    source: 'House agent',
    text: 'When?',
    choices: [
      { id: 'am', label: 'Morning' },
      { id: 'skip', label: 'Skip' },
    ],
    createdAt: '2026-10-30T12:00:00.000Z',
    expiresAt: '2026-11-02T04:00:00.000Z',
    choiceId: 'skip',
    answeredAt: '2026-11-02T03:30:00.000Z',
  }
  const item = { id: 'mail', date: '2026-11-01', text: 'Mail', source: 'Helper' }
  const now = new Date('2026-11-02T03:31:00Z')
  expect(briefForToday([{ ...item, completedAt: now.toISOString() }], [answered], now)).toEqual({
    brief: [],
    updates: [],
    doneCount: 2,
  })
  expect(briefForToday([item], [answered], new Date('2026-11-02T04:59:59Z'))).toEqual({
    brief: [item],
    updates: [],
    doneCount: 1,
  })
  expect(briefForToday([], [answered], new Date('2026-11-02T05:00:00Z'))).toEqual({
    brief: [],
    updates: [],
    doneCount: 0,
  })
})

it('keeps the newest revision across delayed pages, missing rows and reuse after cleanup', () => {
  const now = new Date('2026-12-12T12:00:00Z')
  const original = {
    id: 'visit',
    source: 'Agent',
    text: 'Which day?',
    choices: [{ id: 'fri', label: 'Friday' }],
    createdAt: '2026-12-11T13:00:00Z',
    expiresAt: '2026-12-13T13:00:00Z',
  }
  const asleep = { ...original, revision: 1, snoozedUntil: '2026-12-12T14:00:00Z' }
  const done = { ...original, revision: 2, choiceId: 'fri', answeredAt: '2026-12-12T11:00:00Z' }
  const old = { ...done, createdAt: '2026-08-01T13:00:00Z', revision: 5 }
  const view = (previous: (typeof original)[], page: (typeof original)[]) =>
    briefForToday([], reconcileDecisions(previous, page), now)
  expect(view([asleep], [original])).toEqual({ brief: [], updates: [], doneCount: 0 })
  expect(view([done], [asleep, original])).toEqual({ brief: [], updates: [], doneCount: 1 })
  expect(view([done], [])).toEqual({ brief: [], updates: [], doneCount: 1 })
  expect(view([old], [original])).toEqual({ brief: [original], updates: [], doneCount: 0 })
  expect(view([original], [old])).toEqual({ brief: [original], updates: [], doneCount: 0 })
})

it('honors expiry reported by the server even if the device clock is behind or a late page says pending', () => {
  const now = new Date('2026-12-12T12:00:00Z')
  const question = {
    id: 'visit',
    source: 'Agent',
    text: 'When?',
    choices: [],
    revision: 1,
    createdAt: '2026-12-12T11:00:00Z',
    expiresAt: '2026-12-12T12:00:05Z',
  }
  const closed = reconcileDecisions([question], [{ ...question, expired: true }])
  expect(briefForToday([], reconcileDecisions(closed, [question]), now)).toEqual({
    brief: [],
    updates: [],
    doneCount: 0,
  })
})

it('drops the done count at local midnight between minute ticks, including a 25-hour day', () => {
  const dismissedAt = '2026-11-01T04:00:00Z'
  const question = {
    id: 'visit',
    source: 'Agent',
    text: 'When?',
    choices: [],
    dismissedAt,
    createdAt: '2026-10-31T12:00:00Z',
    expiresAt: '2026-11-01T18:00:00Z',
  }
  const before = new Date('2026-11-02T04:59:59.990Z')
  const next = nextDecisionChange([question], before)
  expect(briefForToday([], [question], before).doneCount).toBe(1)
  expect(next).toBe(Date.parse('2026-11-02T05:00:00Z'))
  expect(briefForToday([], [question], new Date(next)).doneCount).toBe(0)
})
