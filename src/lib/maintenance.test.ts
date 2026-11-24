import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import {
  maintenanceSeed, maintenanceGroups, regularTasks, maintenanceSchedule,
  maintenanceSuccessor, maintenanceSections, clearableCompletedTasks,
  maintenanceHistory, maintenanceStatus, maintenanceDueWithin, maintenanceStatusLabel, maintenanceOpenTarget, anchorFillDue,
} from './maintenance'
import { tasksOn } from './dayView'
import { isOverdue } from './tasks'
import { waitingGroups, waitingLabel } from './waiting'

const today = '2026-11-08'
const job = (patch: Partial<Task> = {}): Task => ({ ...maintenanceSeed(today)[0], ...patch })

describe('maintenance import and selection', () => {
  it('orders service history across families newest first, including archived jobs', () => {
    const a = job({ done: true, doneAt: '2026-10-01', maintenanceArchived: true })
    const b = { ...maintenanceSeed(today)[1], done: true, doneAt: '2026-11-01' }
    expect(maintenanceHistory([a, b]).map(t => t.id)).toEqual([b.id, a.id])
  })
  it('preserves all 27 unique source rows, instructions and notes; only seasonal jobs get a date', () => {
    const seed = maintenanceSeed('2026-11-20')
    expect(seed).toHaveLength(27)
    expect(new Set(seed.map(t => t.id)).size).toBe(27)
    expect(seed.every(t => t.id === t.maintenanceId && !t.done && t.description)).toBe(true)
    expect(seed.filter(t => t.maintenanceFrequency === 'Spring').map(t => t.due)).toEqual(Array(5).fill('2027-04-01'))
    expect(seed.filter(t => t.maintenanceFrequency === 'Fall').map(t => t.due)).toEqual(Array(5).fill('2027-10-01'))
    expect(seed.filter(t => !['Spring', 'Fall'].includes(t.maintenanceFrequency!)).every(t => t.due === null)).toBe(true)
    expect(seed.filter(t => t.maintenanceArea === 'Gutters')).toHaveLength(2)
    expect(seed.find(t => t.maintenanceFrequency === 'Every few years')?.repeat).toBeUndefined()
    expect(seed.find(t => t.maintenanceArea === 'Fireplace / chimney')?.notes).toContain('Skip this')
  })

  it('groups by identity, keeps history, and uses the retained root archive state', () => {
    const root = job({ done: true, doneAt: '2026-10-08', maintenanceArchived: true })
    const next = { ...root, id: 'next', title: 'A new title', done: false, due: today, repeatOf: root.id }
    const group = maintenanceGroups([next, root])[0]
    expect(group).toMatchObject({ id: root.id, current: next, history: [root], archived: true })
    expect(regularTasks([root, next])).toEqual([])
  })

  it('shares scheduled occurrence IDs with Tasks without an undated backlog or retained-history clutter', () => {
    const ordinary: Task = { id: 'ordinary', title: 'Buy milk', done: false, due: null }
    const due = job({ due: today })
    const history = { ...due, id: 'old', done: true, doneAt: '2026-10-08' }
    const undated = maintenanceSeed(today).slice(1).filter(t => !t.due)
    expect(regularTasks([...undated, due, history, ordinary]).map(t => t.id)).toEqual([due.id, ordinary.id])
    expect(clearableCompletedTasks([history, { ...ordinary, done: true }]).map(t => t.id)).toEqual(['ordinary'])
  })

  it('groups actual overdue/today/upcoming dates; imported seasonal jobs are coming up, the rest need scheduling', () => {
    const imported = maintenanceSections(maintenanceSeed('2026-11-20'), '2026-11-20')
    expect([imported.overdue.length, imported.today.length, imported.coming.length, imported.needsScheduling.length]).toEqual([0, 0, 10, 17])
    const rows = maintenanceSeed(today).slice(0, 3).map((t, i) => ({ ...t, due: ['2026-11-07', today, '2026-11-20'][i] }))
    const sections = maintenanceSections(rows, today)
    expect([sections.overdue.length, sections.today.length, sections.coming.length]).toEqual([1, 1, 1])
  })
})

describe('opening a Job from a notification', () => {
  it('opens its current occurrence by Job id or any occurrence id, else its latest entry; nothing for an unknown id', () => {
    const root = job({ done: true, doneAt: '2026-10-08' })
    const next = { ...root, id: 'next', done: false, due: today, repeatOf: root.id }
    expect(maintenanceOpenTarget(maintenanceGroups([root, next]), root.id)).toBe('next')
    expect(maintenanceOpenTarget(maintenanceGroups([root, next]), 'next')).toBe('next')
    expect(maintenanceOpenTarget(maintenanceGroups([root]), root.id)).toBe(root.id)
    expect(maintenanceOpenTarget(maintenanceGroups([root, next]), 'missing')).toBeNull()
  })
})

describe('maintenance scheduling', () => {
  it('keeps blank initial dates despite a known recurrence', () => {
    expect(maintenanceSchedule(job(), { due: null }, today)).toMatchObject({ due: null, repeat: 'FREQ=MONTHLY', repeatFrom: 'done' })
  })

  it('uses completion-based intervals with month-end and leap-year clamping', () => {
    expect(maintenanceSchedule(job(), { due: null, lastDone: '2026-01-31' }, today).due).toBe('2026-02-28')
    const yearly = job({ maintenanceFrequency: 'Yearly', repeat: undefined })
    expect(maintenanceSchedule(yearly, { due: null, lastDone: '2024-02-29' }, today).due).toBe('2025-02-28')
    expect(maintenanceSchedule(job(), { due: '2026-12-01', lastDone: '2026-10-08' }, today).due).toBe('2026-12-01')
    expect(() => maintenanceSchedule(job(), { due: null, lastDone: '2027-01-01' }, today)).toThrow(/future/i)
    expect(() => maintenanceSchedule(job(), { due: '2026-02-30' }, today)).toThrow(/date/i)
  })

  it('requires an exact positive whole interval for multi-year automation', () => {
    const t = job({ maintenanceFrequency: 'Every few years', repeat: undefined })
    expect(maintenanceSchedule(t, { due: '2026-12-01' }, today).repeat).toBeUndefined()
    expect(maintenanceSchedule(t, { due: null, interval: 3, lastDone: '2024-10-01' }, today)).toMatchObject({ due: '2027-10-01', repeat: 'FREQ=YEARLY;INTERVAL=3', repeatFrom: 'done' })
    for (const interval of [0, -1, 1.5, 1000]) expect(() => maintenanceSchedule(t, { due: null, interval }, today)).toThrow(/interval/i)
  })

  it('clears multi-year automation when the interval is explicitly removed', () => {
    const t = job({ maintenanceFrequency: 'Every few years', repeat: 'FREQ=YEARLY;INTERVAL=3' })
    expect(maintenanceSchedule(t, { due: '2027-10-01', interval: null }, today).repeat).toBeUndefined()
    expect(() => maintenanceSchedule(job(), { due: null, interval: null }, today)).toThrow(/interval/i)
  })

  it('keeps seasonal anchors after late completion and deferral', () => {
    const fall = job({ maintenanceFrequency: 'Fall', repeat: undefined })
    const schedule = maintenanceSchedule(fall, { due: '2026-11-15' }, today)
    expect(schedule.repeatFrom).toBe('due')
    const moved = { ...fall, ...schedule, due: '2027-01-15', done: true, doneAt: '2027-01-16' }
    expect(maintenanceSuccessor(moved, '2027-01-16').due).toBe('2027-11-15')
    expect(maintenanceSchedule({ ...fall, ...schedule }, { due: '2027-01-15' }, today).repeat).toBe(schedule.repeat)
    expect(() => maintenanceSchedule(fall, { due: '2026-07-01' }, today)).toThrow(/fall/i)
  })

  it('gives never-done seasonal jobs a default anchor and the next anchor day on or after today', () => {
    const spring = job({ maintenanceFrequency: 'Spring', repeat: undefined })
    const fall = job({ maintenanceFrequency: 'Fall', repeat: undefined })
    expect(maintenanceSchedule(spring, { due: null }, '2026-11-20')).toEqual({ due: '2027-04-01', repeat: 'FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=1', repeatFrom: 'due' })
    expect(maintenanceSchedule(fall, { due: null }, '2026-11-20')).toEqual({ due: '2027-10-01', repeat: 'FREQ=YEARLY;BYMONTH=10;BYMONTHDAY=1', repeatFrom: 'due' })
    expect(maintenanceSchedule(spring, { due: null }, '2027-04-01').due).toBe('2027-04-01')
    expect(maintenanceSchedule(spring, { due: null }, '2027-04-02').due).toBe('2028-04-01')
    expect(maintenanceSchedule(fall, { due: null }, '2026-09-30').due).toBe('2026-10-01')
  })

  it('never lets the default replace a chosen anchor or due date', () => {
    const spring = job({ maintenanceFrequency: 'Spring', repeat: undefined })
    expect(maintenanceSchedule(spring, { due: '2027-05-10' }, '2026-11-20')).toMatchObject({ due: '2027-05-10', repeat: 'FREQ=YEARLY;BYMONTH=5;BYMONTHDAY=10' })
    expect(maintenanceSchedule(spring, { due: null, anchor: '2027-03-15' }, '2026-11-20')).toMatchObject({ due: '2027-03-15', repeat: 'FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=15' })
    const anchored = job({ maintenanceFrequency: 'Fall', repeat: 'FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=15', repeatFrom: 'due' })
    expect(maintenanceSchedule(anchored, { due: null }, '2026-11-20')).toEqual({ due: '2027-09-15', repeat: 'FREQ=YEARLY;BYMONTH=9;BYMONTHDAY=15', repeatFrom: 'due' })
  })

  it('leaves never-done jobs that are not seasonal without a date', () => {
    for (const maintenanceFrequency of ['Monthly', 'Every 3 months', 'Yearly', 'Every few years'])
      expect(maintenanceSchedule(job({ maintenanceFrequency, repeat: undefined }), { due: null }, '2026-11-20').due).toBeNull()
    expect(maintenanceSchedule(job({ maintenanceFrequency: 'Every few years', repeat: undefined }), { due: null }, '2026-11-20').repeat).toBeUndefined()
  })

  it('schedules the next default-anchored occurrence on the same anchor the following year', () => {
    const spring = job({ maintenanceFrequency: 'Spring', repeat: undefined })
    const scheduled = { ...spring, ...maintenanceSchedule(spring, { due: null }, '2026-11-20') }
    expect(maintenanceSuccessor({ ...scheduled, done: true, doneAt: '2027-04-06' }, '2027-04-06').due).toBe('2028-04-01')
  })

  describe('a seasonal job comes due once per season', () => {
    const FALL = 'FREQ=YEARLY;BYMONTH=10;BYMONTHDAY=1'
    const SPRING = 'FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=1'
    const fall = (due: string | null) => job({ maintenanceFrequency: 'Fall', repeat: FALL, repeatFrom: 'due', due })
    const spring = (due: string | null) => job({ maintenanceFrequency: 'Spring', repeat: SPRING, repeatFrom: 'due', due })
    const next = (task: Task, completedOn: string) => maintenanceSuccessor({ ...task, done: true, doneAt: completedOn }, completedOn)

    it('booked before the Anchor day and completed on the appointment: next year', () => {
      const booked = { ...fall('2027-09-20'), bookingState: 'booked' as const, dueTime: '09:00' }
      expect(next(booked, '2027-09-20').due).toBe('2028-10-01')
    })

    it('due date edited to before the Anchor day and completed on time or a few days late: next year', () => {
      expect(next(spring('2028-03-20'), '2028-03-20').due).toBe('2029-04-01')
      expect(next(spring('2028-03-20'), '2028-03-22').due).toBe('2029-04-01')
      expect(next(fall('2027-09-10'), '2027-09-14').due).toBe('2028-10-01')
    })

    it('unmoved and completed early, on the day or late: next year', () => {
      expect(next(fall('2027-10-01'), '2027-09-15').due).toBe('2028-10-01')
      expect(next(spring('2028-04-01'), '2028-04-01').due).toBe('2029-04-01')
      expect(next(spring('2028-04-01'), '2028-05-20').due).toBe('2029-04-01')
    })

    it('postponed or booked past the Anchor day and completed: next year', () => {
      expect(next(fall('2027-10-20'), '2027-10-20').due).toBe('2028-10-01')
      const booked = { ...spring('2028-04-12'), bookingState: 'booked' as const, dueTime: '10:00' }
      expect(next(booked, '2028-04-12').due).toBe('2029-04-01')
    })

    it('postponed more than half a year and completed: the next Anchor still ahead, not a year later', () => {
      // Spring (Apr 1, 2026) postponed to Oct 2, 2026 is still the 2026 season.
      expect(next(spring('2026-10-02'), '2026-10-02').due).toBe('2027-04-01')
      expect(next(spring('2026-12-15'), '2026-12-20').due).toBe('2027-04-01')
      // Fall (Oct 1, 2026) postponed to Jun 1, 2027.
      expect(next(fall('2027-06-01'), '2027-06-01').due).toBe('2027-10-01')
      expect(next(fall('2027-04-10'), '2027-04-12').due).toBe('2027-10-01')
      // Postponed a day past the Anchor and done before it: still that season (the Anchor a year earlier isn't it).
      expect(next(spring('2027-04-02'), '2027-03-30').due).toBe('2028-04-01')
    })

    it('moved up to 90 days before the Anchor day: that season, so next year', () => {
      expect(next(fall('2027-07-03'), '2027-07-03').due).toBe('2028-10-01')
      expect(next(spring('2028-01-02'), '2028-01-05').due).toBe('2029-04-01')
    })

    it('completed more than a year late: the next Anchor that has not passed, so it is not overdue', () => {
      expect(next(fall('2027-10-01'), '2028-11-15').due).toBe('2029-10-01')
      expect(next(spring('2028-04-01'), '2029-03-10').due).toBe('2029-04-01')
    })

    it('keeps the Anchor, the rule and the successor id', () => {
      const t = fall('2027-09-20')
      const s = next(t, '2027-09-20')
      expect([s.repeat, s.repeatFrom, s.id]).toEqual([FALL, 'due', maintenanceSuccessor(t, '2027-09-20').id])
    })

    it('with no due date, the next Anchor after the completion day, as before', () => {
      expect(next(fall(null), '2027-09-20').due).toBe('2027-10-01')
      expect(next(spring(null), '2028-04-02').due).toBe('2029-04-01')
    })
  })

  it('creates deterministic successors with metadata, including an undated unconfigured job', () => {
    const t = job({ repeat: 'FREQ=MONTHLY', repeatFrom: 'done', due: today, done: true, doneAt: today })
    const a = maintenanceSuccessor(t, today)
    expect(a.id).toBe(maintenanceSuccessor(t, today).id)
    expect(a).toMatchObject({ due: '2026-12-08', done: false, repeatOf: t.id, maintenanceId: t.maintenanceId, maintenanceWho: 'DIY' })
    const unknown = { ...t, repeat: undefined, maintenanceFrequency: 'Every few years' }
    expect(maintenanceSuccessor(unknown, today)).toMatchObject({ due: null, done: false, maintenanceId: t.maintenanceId })
  })
})

describe('maintenance status', () => {
  const on = '2026-11-20'
  const status = (due: string | null) => maintenanceStatus(maintenanceGroups([job({ due })])[0], on)

  it('reads one status from the open occurrence’s due date', () => {
    expect(status('2026-11-19')).toEqual({ status: 'overdue', daysUntilDue: null, daysOverdue: 1 })
    expect(status(on)).toEqual({ status: 'due_today', daysUntilDue: 0, daysOverdue: null })
    expect(status('2026-11-21')).toEqual({ status: 'due_soon', daysUntilDue: 1, daysOverdue: null })
    expect(status('2026-12-04')).toEqual({ status: 'due_soon', daysUntilDue: 14, daysOverdue: null })
    expect(status('2026-12-05')).toEqual({ status: 'later', daysUntilDue: 15, daysOverdue: null })
    expect(status(null)).toEqual({ status: 'needs_scheduling', daysUntilDue: null, daysOverdue: null })
  })

  it('counts whole days across a daylight-saving change and a new year', () => {
    expect(maintenanceStatus(maintenanceGroups([job({ due: '2027-01-02' })])[0], '2026-12-31').daysUntilDue).toBe(2)
    expect(maintenanceStatus(maintenanceGroups([job({ due: '2026-10-30' })])[0], '2026-11-02').daysOverdue).toBe(3)
  })

  it('labels each status for the job details', () => {
    expect(['2026-11-17', '2026-11-19', on, '2026-11-21', '2026-12-04', '2026-12-05', null].map(due => maintenanceStatusLabel(status(due))))
      .toEqual(['Overdue · 3 days', 'Overdue · 1 day', 'Due today', 'Due soon · tomorrow', 'Due soon · in 14 days', 'Later · in 15 days', 'Needs scheduling'])
  })

  it('has no due-date status while the next occurrence waits on a retry', () => {
    const done = job({ done: true, doneAt: '2026-11-01' })
    expect(maintenanceStatus(maintenanceGroups([done])[0], on)).toEqual({ status: null, daysUntilDue: null, daysOverdue: null })
  })
})

describe('maintenance due within', () => {
  const on = '2026-11-20'
  const seed = maintenanceSeed(on)
  const rows = [
    { ...seed[0], due: '2026-11-10' },
    { ...seed[1], due: on },
    { ...seed[2], due: '2026-11-27' },
    { ...seed[3], due: '2026-12-04' },
    { ...seed[4], due: '2026-12-05' },
    { ...seed[5], due: null },
    { ...seed[6], due: '2026-11-01', maintenanceArchived: true },
    { ...seed[7], due: null, maintenanceArchived: true },
    { ...seed[8], done: true, doneAt: '2026-11-01' },
  ]
  const ids = (days: number) => maintenanceDueWithin(maintenanceGroups(rows), on, days).map(g => g.id).sort()

  it('keeps overdue, due today, due within the days, needs scheduling and pending retries, never archived or later', () => {
    expect(ids(14)).toEqual([0, 1, 2, 3, 5, 8].map(i => seed[i].id).sort())
    expect(ids(7)).toEqual([0, 1, 2, 5, 8].map(i => seed[i].id).sort())
    expect(ids(0)).toEqual([0, 1, 5, 8].map(i => seed[i].id).sort())
    expect(ids(365)).toEqual([0, 1, 2, 3, 4, 5, 8].map(i => seed[i].id).sort())
  })
})

describe('a House job waiting on someone', () => {
  // Today is Fri, Nov 20, 2026; the job is due Nov 18 (overdue) and waits on Lawn Doctor until Mon, Nov 23.
  const now = new Date('2026-11-20T10:00:00')
  const waiting = job({ due: '2026-11-18', waitingSince: '2026-11-17T15:00:00Z', waitingOn: 'Lawn Doctor', followUp: '2026-11-23' })
  const onToday = (tasks: Task[], day: Date) => tasksOn(regularTasks(tasks), day, now).map(t => t.id)

  it('is off Today and Tasks\' Upcoming, never overdue, and back on Today on its follow-up day tagged Follow up', () => {
    expect(regularTasks([waiting]).map(t => t.id)).toEqual([waiting.id])
    expect(onToday([waiting], now)).toEqual([])
    expect(isOverdue(waiting, now)).toBe(false)
    const followUpDay = new Date('2026-11-23T08:00:00')
    expect(tasksOn(regularTasks([waiting]), followUpDay, followUpDay).map(t => t.id)).toEqual([waiting.id])
    expect(waitingGroups(regularTasks([waiting]), '2026-11-23')[0].items.map(t => t.id)).toEqual([waiting.id])
  })
  it('still shows in House Upcoming under its due date, with its waiting line', () => {
    expect(maintenanceSections([waiting], '2026-11-20').overdue.map(g => g.current?.id)).toEqual([waiting.id])
    expect(waitingLabel(waiting, now)).toBe('Waiting on Lawn Doctor · 3 days')
  })
  it('with no due date it is on the Waiting tab and comes back on its follow-up day too', () => {
    const undated = job({ due: null, waitingSince: '2026-11-17T15:00:00Z', waitingOn: 'Roofer', followUp: '2026-11-20' })
    expect(onToday([undated], now)).toEqual([undated.id])
    expect(regularTasks([job({ due: null })])).toEqual([])
    // An archived one stays in House only.
    expect(regularTasks([{ ...undated, maintenanceArchived: true }])).toEqual([])
  })
})

describe('when House fills in default Anchors', () => {
  it('fills rows it has not tried yet', () => {
    expect(anchorFillDue(['a', 'b'], new Set(), false)).toBe(true)
  })
  it('waits while a fill is running, so two fills never write the same rows', () => {
    expect(anchorFillDue(['b', 'c'], new Set(['a', 'b', 'c']), true)).toBe(false)
    expect(anchorFillDue(['d'], new Set(['a']), true)).toBe(false)
  })
  it('does not start again as the rows it already tried get their dates', () => {
    expect(anchorFillDue(['c'], new Set(['a', 'b', 'c']), false)).toBe(false)
  })
  it('does nothing with no rows to fill', () => {
    expect(anchorFillDue([], new Set(), false)).toBe(false)
  })
  it('fills a row that appears later', () => {
    expect(anchorFillDue(['c', 'd'], new Set(['a', 'b', 'c']), false)).toBe(true)
  })
})
