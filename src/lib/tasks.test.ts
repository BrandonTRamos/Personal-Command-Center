import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import {
  addedByLabel,
  addedLabel,
  afterDelete,
  deleteTaskMessage,
  cleanCategory,
  doneLabel,
  dueLabel,
  groupOf,
  isOverdue,
  lateLabel,
  lateDue,
  oneDayLater,
  matchCategory,
  matchesSearch,
  matchesTaskFilter,
  movableOverdueTasks,
  restorableRescued,
  detailNote,
  rowDue,
  sameTaskFilter,
  taskFilterChips,
  nextOf,
  occurrenceAfter,
  rowNote,
  skipNext,
  sortCompleted,
  sortTasks,
  taskCategories,
  taskList,
  taskMeta,
  taskNotes,
} from './tasks'

// Thursday, Oct 22, 2026, mid-morning.
const now = new Date(2026, 9, 22, 10, 0)
const task = (o: Partial<Task>): Task => ({ id: 't', title: 'T', due: null, done: false, ...o })

describe('taskList', () => {
  const tasks = [
    task({ id: 'tomorrow', due: '2026-10-23' }),
    task({ id: 'done', done: true, waitingSince: '2026-10-01' }),
    task({ id: 'today', due: '2026-10-22', dueTime: '09:00' }),
    task({ id: 'waiting', due: '2026-09-01', waitingSince: '2026-10-01', followUp: '2026-10-22' }),
    task({ id: 'past', due: '2026-10-21' }),
  ]
  it('counts all tasks before filtering and groups only the visible rows', () => {
    const list = taskList(tasks, now, 'upcoming', (t) => t.id !== 'today')
    expect(list.late).toBe(2)
    expect(list.followUps).toBe(1)
    expect(list.pool).toHaveLength(3)
    expect(list.groups.map((g) => g.name)).toEqual(['Late', 'Tomorrow'])
    expect(taskList(tasks, now, 'waiting', () => true).groups).toEqual([{ name: 'Follow up', items: [tasks[3]] }])
    expect(taskList(tasks, now, 'done', () => true).groups).toEqual([{ name: 'Done', items: [tasks[1]] }])
  })

  it('puts every late task in Late, in the arranged order, and leaves the rest of today in Today', () => {
    const list = taskList(
      [
        task({ id: 'past', due: '2026-10-21', sortOrder: 1 }),
        task({ id: 'missed', due: '2026-10-22', dueTime: '09:00', sortOrder: 0 }),
        task({ id: 'at the time', due: '2026-10-22', dueTime: '10:00' }),
        task({ id: 'tonight', due: '2026-10-22', dueTime: '18:00' }),
        task({ id: 'any time', due: '2026-10-22' }),
        task({ id: 'waiting', due: '2026-10-21', waitingSince: '2026-10-01' }),
        task({ id: 'done', due: '2026-10-21', done: true }),
      ],
      now,
      'upcoming',
      () => true,
    )
    expect(list.groups.map((g) => [g.name, g.items.map((t) => t.id)])).toEqual([
      ['Late', ['missed', 'past']],
      ['Today', ['at the time', 'tonight', 'any time']],
    ])
    expect(list.late).toBe(2)
  })
})

describe('groupOf', () => {
  it.each([
    ['2026-10-20', 'Late'],
    ['2026-10-22', 'Today'],
    ['2026-10-23', 'Tomorrow'],
    ['2026-10-24', 'This weekend'],
    ['2026-10-25', 'This weekend'],
    ['2026-10-26', 'Next week'],
    ['2026-11-01', 'Next week'],
    ['2026-11-02', 'Later'],
    [null, 'Later'],
  ] as const)('on a Thursday, puts a task due %s under %s', (due, group) => {
    expect(groupOf(task({ due }), now)).toBe(group)
  })

  it.each([
    // Monday: Wednesday to Friday are this week.
    [new Date(2026, 9, 19, 9), '2026-10-21', 'This week'],
    [new Date(2026, 9, 19, 9), '2026-10-23', 'This week'],
    [new Date(2026, 9, 19, 9), '2026-10-24', 'This weekend'],
    [new Date(2026, 9, 19, 9), '2026-10-26', 'Next week'],
    // Friday: Saturday is tomorrow, Sunday still this weekend.
    [new Date(2026, 9, 23, 9), '2026-10-25', 'This weekend'],
    [new Date(2026, 9, 23, 9), '2026-11-01', 'Next week'],
    // Saturday: the weekend is today and tomorrow, so Monday on is next week.
    [new Date(2026, 9, 24, 9), '2026-10-26', 'Next week'],
    [new Date(2026, 9, 24, 9), '2026-11-01', 'Next week'],
    [new Date(2026, 9, 24, 9), '2026-11-02', 'Later'],
    // Sunday: the week ahead is this week, and its weekend this weekend.
    [new Date(2026, 9, 25, 9), '2026-10-27', 'This week'],
    [new Date(2026, 9, 25, 9), '2026-10-31', 'This weekend'],
    [new Date(2026, 9, 25, 9), '2026-11-08', 'Next week'],
    [new Date(2026, 9, 25, 9), '2026-11-09', 'Later'],
  ] as const)('on %s, puts a task due %s under %s', (day, due, group) => {
    expect(groupOf(task({ due }), day)).toBe(group)
  })
})

describe('labels', () => {
  it('words the due date', () => {
    expect(dueLabel(task({ due: null }), now)).toBe('No date')
    expect(dueLabel(task({ due: '2026-10-22' }), now)).toBe('Today')
    expect(dueLabel(task({ due: '2026-10-20' }), now)).toBe('Tue, Oct 20')
    expect(dueLabel(task({ due: '2026-11-05' }), now)).toBe('Nov 5')
  })

  it('words when it was completed', () => {
    expect(doneLabel(task({ done: true }), now)).toBe('—')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-22' }), now)).toBe('Today')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-21' }), now)).toBe('Yesterday')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-19' }), now)).toBe('Mon')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-16' }), now)).toBe('Fri')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-15' }), now)).toBe('Oct 15')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-01' }), now)).toBe('Oct 1')
    expect(doneLabel(task({ done: true, doneAt: '2025-12-30' }), now)).toBe('Dec 30, 2025')
  })

  it('words the completed line under the title, switching to the date where the desktop column does', () => {
    const line = (doneAt?: string) => taskMeta(task({ done: true, doneAt }), now)
    expect(line()).toBe('Completed')
    expect(line('2026-10-22')).toBe('Completed today')
    expect(line('2026-10-21')).toBe('Completed yesterday')
    expect(line('2026-10-19')).toBe('Completed Mon')
    expect(line('2026-10-16')).toBe('Completed Fri')
    // A week or more ago the weekday would read as this week, so it gives the date.
    expect(line('2026-10-15')).toBe('Completed Oct 15')
    expect(line('2026-10-05')).toBe('Completed Oct 5')
    expect(line('2025-12-30')).toBe('Completed Dec 30, 2025')
  })

  it('keeps the weekday across New Year and gives the date for a completion day still to come', () => {
    const jan2 = new Date(2027, 0, 2, 10, 0)
    expect(taskMeta(task({ done: true, doneAt: '2026-12-30' }), jan2)).toBe('Completed Wed')
    expect(taskMeta(task({ done: true, doneAt: '2026-12-26' }), jan2)).toBe('Completed Dec 26, 2026')
    expect(doneLabel(task({ done: true, doneAt: '2026-10-24' }), now)).toBe('Oct 24')
  })

  it('picks the line under the title', () => {
    expect(taskMeta(task({ done: true, doneAt: '2026-10-22' }), now)).toBe('Completed today')
    expect(taskMeta(task({ note: '3 emails', due: '2026-10-22' }), now)).toBe('3 emails')
    expect(taskMeta(task({}), now)).toBe('No due date')
    expect(taskMeta(task({ due: '2026-10-20' }), now)).toBe('Due Tue, Oct 20')
    expect(taskMeta(task({ due: '2026-10-23' }), now)).toBe('Fri, Oct 23')
  })

  it('says when it was added', () => {
    expect(addedLabel(task({ createdAt: new Date(2026, 9, 22, 14, 15).toISOString() }), now)).toBe('Today, 2:15 PM')
    expect(addedLabel(task({ createdAt: new Date(2026, 9, 21, 9, 3).toISOString() }), now)).toBe('Yesterday, 9:03 AM')
    expect(addedLabel(task({ createdAt: new Date(2025, 11, 30, 16, 40).toISOString() }), now)).toBe(
      'Dec 30, 2025, 4:40 PM',
    )
    expect(addedLabel(task({}), now)).toBe('')
  })

  it('says who added it, and when if known', () => {
    const createdAt = new Date(2026, 9, 21, 9, 3).toISOString()
    expect(addedByLabel(task({ createdAt }), now)).toBe('Added Yesterday, 9:03 AM by you')
    expect(addedByLabel(task({ createdAt, source: 'Inbox agent' }), now)).toBe(
      'Added Yesterday, 9:03 AM by Inbox agent',
    )
    expect(addedByLabel(task({ source: 'Inbox agent' }), now)).toBe('Added by Inbox agent')
  })
})

describe('sortCompleted', () => {
  const ids = (list: Task[]) => list.map((t) => t.id)

  it('puts the latest completion day first, whatever order the rows arrive in', () => {
    const list = [
      task({ id: 'month', done: true, doneAt: '2026-09-20' }),
      task({ id: 'today', done: true, doneAt: '2026-10-22' }),
      task({ id: 'week', done: true, doneAt: '2026-10-15' }),
    ]
    expect(ids(sortCompleted(list))).toEqual(['today', 'week', 'month'])
  })

  it('orders tasks finished on the same day by when they last changed, newest first', () => {
    const list = [
      task({ id: 'morning', done: true, doneAt: '2026-10-22', updatedAt: '2026-10-22T13:00:00.000Z' }),
      task({ id: 'evening', done: true, doneAt: '2026-10-22', updatedAt: '2026-10-22T23:30:00.000Z' }),
      task({ id: 'noon', done: true, doneAt: '2026-10-22', updatedAt: '2026-10-22T16:00:00.000Z' }),
    ]
    expect(ids(sortCompleted(list))).toEqual(['evening', 'noon', 'morning'])
  })

  it('puts tasks with no completion day last', () => {
    const list = [
      task({ id: 'unknown', done: true, updatedAt: '2026-10-22T23:59:00.000Z' }),
      task({ id: 'old', done: true, doneAt: '2026-01-02' }),
      task({ id: 'recent', done: true, doneAt: '2026-10-21' }),
    ]
    expect(ids(sortCompleted(list))).toEqual(['recent', 'old', 'unknown'])
  })

  it('gives the same order however the rows arrive, so it is stable across launches and late loads', () => {
    const list = [
      task({ id: 'a', done: true, doneAt: '2026-10-20' }),
      task({ id: 'b', done: true, doneAt: '2026-10-20' }),
      task({ id: 'c', done: true, doneAt: '2026-10-22', updatedAt: '2026-10-22T12:00:00.000Z' }),
      task({ id: 'd', done: true }),
      task({ id: 'e', done: true }),
    ]
    const first = ids(sortCompleted(list))
    expect(ids(sortCompleted([...list].reverse()))).toEqual(first)
    // An older completion loading later slots in by date, not at the bottom.
    const late = task({ id: 'late', done: true, doneAt: '2026-10-21' })
    expect(ids(sortCompleted([...list, late]))).toEqual(['c', 'late', ...first.slice(1)])
  })

  it('does not change the list it is given', () => {
    const list = [
      task({ id: 'x', done: true, doneAt: '2026-10-01' }),
      task({ id: 'y', done: true, doneAt: '2026-10-02' }),
    ]
    sortCompleted(list)
    expect(ids(list)).toEqual(['x', 'y'])
  })
})

describe('sortTasks', () => {
  it('orders by priority, then due date (undated last), then age', () => {
    const tasks = [
      task({ id: 'undated', priority: 'high' }),
      task({ id: 'low', priority: 'low', due: '2026-10-20' }),
      task({ id: 'later', due: '2026-10-25' }),
      task({ id: 'newer', due: '2026-10-23', createdAt: '2026-10-22T10:00:00Z' }),
      task({ id: 'older', due: '2026-10-23', createdAt: '2026-10-21T10:00:00Z' }),
      task({ id: 'urgent', priority: 'high', due: '2026-10-24' }),
    ]
    expect(sortTasks(tasks).map((t) => t.id)).toEqual(['urgent', 'undated', 'older', 'newer', 'later', 'low'])
  })

  it('puts tasks the user arranged first, in their order, and the rest after in the usual order', () => {
    const tasks = [
      task({ id: 'new-high', priority: 'high', due: '2026-10-22' }),
      task({ id: 'second', sortOrder: 1, due: '2026-10-22', dueTime: '08:00' }),
      task({ id: 'new-low', priority: 'low', due: '2026-10-22' }),
      task({ id: 'first', sortOrder: 0, priority: 'low', due: '2026-10-22' }),
      task({ id: 'third', sortOrder: 2.5, due: '2026-10-22' }),
    ]
    expect(sortTasks(tasks).map((t) => t.id)).toEqual(['first', 'second', 'third', 'new-high', 'new-low'])
  })
})

describe('repeating tasks', () => {
  it('works out the next occurrence and copies the task into it', () => {
    const t = task({
      id: 'r1',
      title: 'Take vitamins',
      due: '2026-10-22',
      repeat: 'FREQ=DAILY',
      source: 'Grokbot',
      notes: 'left behind',
    })
    const next = nextOf(t, '2026-10-22')
    expect(next).toEqual({ due: '2026-10-23', repeat: 'FREQ=DAILY' })
    expect(occurrenceAfter(t, next!)).toEqual({
      title: 'Take vitamins',
      note: undefined,
      source: 'Grokbot',
      description: undefined,
      priority: 'normal',
      due: '2026-10-23',
      repeat: 'FREQ=DAILY',
      repeatFrom: 'due',
      repeatOf: 'r1',
      done: false,
    })
  })

  it('has no next for one-off tasks, finished series or unreadable rules', () => {
    expect(nextOf(task({ due: '2026-10-22' }), '2026-10-22')).toBeNull()
    expect(nextOf(task({ due: '2026-10-22', repeat: 'FREQ=DAILY;COUNT=1' }), '2026-10-22')).toBeNull()
    expect(nextOf(task({ due: '2026-10-22', repeat: 'not a rule' }), '2026-10-22')).toBeNull()
  })
})

describe('categories', () => {
  it('tidies what was typed', () => {
    expect(cleanCategory('  Home   repairs ')).toBe('Home repairs')
    expect(cleanCategory('   ')).toBeUndefined()
    expect(cleanCategory(null)).toBeUndefined()
    expect(cleanCategory('x'.repeat(50))).toHaveLength(40)
  })

  it('lists each category once, first spelling wins, sorted', () => {
    expect(
      taskCategories([{ category: 'home' }, { category: 'Errands' }, { category: 'Home' }, {}, { category: ' ' }]),
    ).toEqual(['Errands', 'home'])
  })

  it('reuses an existing spelling that differs only in case', () => {
    expect(matchCategory(' HOME ', ['Errands', 'Home'])).toBe('Home')
    expect(matchCategory('Garden', ['Home'])).toBe('Garden')
    expect(matchCategory('', ['Home'])).toBeUndefined()
  })

  it('carries the category to the next occurrence', () => {
    const t = task({ id: 'r', due: '2026-10-22', repeat: 'FREQ=DAILY', category: 'Health' })
    expect(occurrenceAfter(t, { due: '2026-10-23', repeat: 'FREQ=DAILY' }).category).toBe('Health')
  })

  it('keeps the place the user dragged a repeating task to', () => {
    const t = task({ id: 'r1', due: '2026-10-22', repeat: 'FREQ=DAILY', sortOrder: 2 })
    expect(occurrenceAfter(t, { due: '2026-10-23', repeat: 'FREQ=DAILY' }).sortOrder).toBe(2)
  })
})

describe('matchesSearch', () => {
  const t = task({
    title: 'Renew car registration',
    description: 'Online at the DMV',
    notes: 'Fee is about $120',
    category: 'Errands',
    source: 'Inbox agent',
    priority: 'high',
    due: '2026-10-23',
    repeat: 'FREQ=YEARLY',
  })

  it.each([
    ['', true],
    ['renew', true],
    ['DMV', true],
    ['$120', true],
    ['errands', true],
    ['inbox', true],
    ['high', true],
    ['every year', true],
    ['fri', true],
    ['car dmv', true],
    ['car grocery', false],
    ['you', false],
  ])('"%s" → %s', (query, expected) => {
    expect(matchesSearch(t, query, now)).toBe(expected)
  })

  it('finds your own tasks by "you" and undated ones by "no date"', () => {
    expect(matchesSearch(task({ title: 'x' }), 'you no date', now)).toBe(true)
  })
})

describe('due times', () => {
  it('shows the time after the date', () => {
    expect(dueLabel(task({ due: '2026-10-22', dueTime: '17:30' }), now)).toBe('Today · 5:30 PM')
    expect(taskMeta(task({ due: '2026-10-23', dueTime: '09:00' }), now)).toBe('Fri, Oct 23 · 9 AM')
    expect(taskMeta(task({ note: '3 emails', due: '2026-10-23', dueTime: '09:00' }), now)).toBe('3 emails · 9 AM')
  })

  it('puts the time at the right of a row, and the day when no heading or note says it', () => {
    const due = (o: Partial<Task>) => rowDue(task(o), now)
    expect(due({ due: '2026-10-22', dueTime: '18:00' })).toEqual({ heard: 'Thu, Oct 22', shown: '6 PM' })
    expect(due({ due: '2026-10-23' })).toEqual({ heard: 'Fri, Oct 23', shown: '' })
    expect(due({ due: '2026-10-26', dueTime: '09:00' })).toEqual({ heard: '', shown: 'Mon, Oct 26 · 9 AM' })
    expect(due({ note: '3 emails', due: '2026-10-22', dueTime: '18:00' })).toEqual({ heard: '', shown: '6 PM' })
  })

  it('only reads out a note that says no more than the time beside it', () => {
    const row = (o: Partial<Task>) => [rowDue(task(o), now), detailNote(task(o), now)]
    const tonight = { note: 'Tonight', due: '2026-10-22' }
    expect(row({ ...tonight, dueTime: '18:00' })).toEqual([{ heard: 'Tonight', shown: '6 PM' }, ''])
    // Without a time, on another day or once late, nothing else says it.
    expect(row(tonight)).toEqual([null, 'Tonight'])
    expect(row({ ...tonight, due: '2026-10-23', dueTime: '18:00' })).toEqual([{ heard: '', shown: '6 PM' }, 'Tonight'])
    expect(detailNote(task({ ...tonight, dueTime: '08:00' }), now)).toBe('Tonight')
    expect(detailNote(task({ note: '3 emails tonight', due: '2026-10-22', dueTime: '18:00' }), now)).toBe(
      '3 emails tonight',
    )
  })

  it('puts nothing at the right without a due date, or when a note stands for the day', () => {
    expect(rowDue(task({}), now)).toBeNull()
    expect(rowDue(task({ note: '3 emails', due: '2026-10-22' }), now)).toBeNull()
    expect(rowDue(task({ due: '2026-10-22', dueTime: '18:00', done: true }), now)).toBeNull()
    expect(rowDue(task({ due: '2026-10-22', waitingSince: '2026-10-01' }), now)).toBeNull()
  })

  it('puts timed tasks first on a day, earliest first', () => {
    const list = [
      task({ id: 'none', due: '2026-10-22' }),
      task({ id: 'late', due: '2026-10-22', dueTime: '18:00' }),
      task({ id: 'early', due: '2026-10-22', dueTime: '08:00' }),
    ]
    expect(sortTasks(list).map((t) => t.id)).toEqual(['early', 'late', 'none'])
  })

  it('counts a task due earlier today as overdue once its time passes', () => {
    // now is 10:00 on Oct 22
    expect(isOverdue(task({ due: '2026-10-22', dueTime: '09:30' }), now)).toBe(true)
    expect(isOverdue(task({ due: '2026-10-22', dueTime: '10:00' }), now)).toBe(false)
    expect(isOverdue(task({ due: '2026-10-22', dueTime: '10:00' }), new Date(2026, 9, 22, 10, 1))).toBe(true)
    expect(isOverdue(task({ due: '2026-10-22', dueTime: '11:00' }), now)).toBe(false)
    expect(isOverdue(task({ due: '2026-10-22' }), now)).toBe(false)
    expect(isOverdue(task({ due: '2026-10-22', dueTime: '09:30', done: true }), now)).toBe(false)
  })

  it('finds tasks by their reminder', () => {
    expect(matchesSearch(task({ due: '2026-10-22', dueTime: '17:00', remindBefore: 15 }), 'reminder 15 min', now)).toBe(
      true,
    )
  })

  it('carries the time and reminder to the next occurrence', () => {
    const t = task({ id: 'r', due: '2026-10-22', dueTime: '08:00', remindBefore: 10, repeat: 'FREQ=DAILY' })
    expect(occurrenceAfter(t, { due: '2026-10-23', repeat: 'FREQ=DAILY' })).toMatchObject({
      due: '2026-10-23',
      dueTime: '08:00',
      remindBefore: 10,
    })
  })
})

describe('late wording', () => {
  it.each([
    ['2026-10-21', undefined, '1 day late', 'due Wednesday, October 21'],
    ['2026-10-20', '17:30', '2 days late', 'due Tuesday, October 20 at 5:30 PM'],
    ['2025-12-31', undefined, '295 days late', 'due Wednesday, December 31, 2025'],
    ['2026-10-22', '08:00', 'since 8 AM', 'due Thursday, October 22 at 8 AM'],
  ])('a task due %s at %s is %s', (due, dueTime, label, full) => {
    expect(lateLabel(task({ due, dueTime }), now)).toBe(label)
    expect(lateDue(task({ due, dueTime }), now)).toBe(full)
  })

  it('says nothing for a task that is not late', () => {
    expect(lateLabel(task({ due: '2026-10-22' }), now)).toBe('')
    expect(lateLabel(task({}), now)).toBe('')
    expect(lateLabel(task({ due: '2026-10-20', done: true }), now)).toBe('')
    expect(lateLabel(task({ due: '2026-10-20', waitingSince: '2026-10-19' }), now)).toBe('')
  })

  it('finds late tasks by late, overdue or how late they are', () => {
    const late = task({ title: 'Renew', due: '2026-10-20' })
    for (const query of ['late', 'overdue', 'renew 2 days late']) expect(matchesSearch(late, query, now)).toBe(true)
    expect(matchesSearch(task({ title: 'Renew', due: '2026-10-23' }), 'late', now)).toBe(false)
    expect(matchesSearch({ ...late, done: true }, 'overdue', now)).toBe(false)
  })
})

describe('taskNotes', () => {
  it("is the description, with a House Job's notes after it", () => {
    expect(taskNotes({ description: 'Replace the furnace filter.', notes: 'Size is on the old one.' })).toBe(
      'Replace the furnace filter.\n\nSize is on the old one.',
    )
    expect(taskNotes({ description: '  Only this  ' })).toBe('Only this')
    expect(taskNotes({ notes: 'Only notes' })).toBe('Only notes')
    expect(taskNotes({ description: ' ', notes: null })).toBe('')
  })
})

describe('waiting tasks', () => {
  const waiting = task({
    title: 'Fence quote',
    due: '2026-10-20',
    waitingSince: new Date(2026, 9, 19, 9).toISOString(),
    waitingOn: 'Ace Fencing',
    followUp: '2026-10-23',
  })

  it("aren't overdue, and say who they're waiting on", () => {
    expect(isOverdue(waiting, now)).toBe(false)
    expect(taskMeta(waiting, now)).toBe('Waiting on Ace Fencing · 3 days · Due Tue, Oct 20')
  })

  it('can be searched for', () => {
    expect(matchesSearch(waiting, 'waiting ace', now)).toBe(true)
    expect(matchesSearch(waiting, 'follow up tomorrow', now)).toBe(true)
    expect(matchesSearch(task({ title: 'x' }), 'waiting', now)).toBe(false)
  })

  it('start the next occurrence of a repeating task open', () => {
    const next = occurrenceAfter({ ...waiting, repeat: 'FREQ=WEEKLY' }, { due: '2026-10-27', repeat: 'FREQ=WEEKLY' })
    expect(next).not.toHaveProperty('waitingSince')
    expect(next).not.toHaveProperty('followUp')
  })
})

describe('oneDayLater', () => {
  it('moves today, overdue and undated tasks to tomorrow, and later ones a day past their date', () => {
    // now is Thu, Oct 22
    expect(oneDayLater(task({ due: '2026-10-22' }), now)).toEqual({ label: 'Tomorrow', due: '2026-10-23' })
    expect(oneDayLater(task({ due: '2026-10-19' }), now)).toEqual({ label: 'Tomorrow', due: '2026-10-23' })
    expect(oneDayLater(task({}), now)).toEqual({ label: 'Tomorrow', due: '2026-10-23' })
    expect(oneDayLater(task({ due: '2026-10-23' }), now)).toEqual({ label: 'Next day', due: '2026-10-24' })
    expect(oneDayLater(task({ due: '2026-10-31' }), now)).toEqual({ label: 'Next day', due: '2026-11-01' })
  })
})

describe('afterDelete', () => {
  const plants: Task = {
    id: 'w2',
    title: 'Water plants',
    due: '2026-11-14',
    done: false,
    repeat: 'FREQ=WEEKLY;BYDAY=SA',
    repeatFrom: 'due',
    repeatOf: 'w1',
    waitingSince: '2026-11-10',
    waitingOn: 'Sam',
    followUp: '2026-11-13',
  }
  it('is the same row as the next occurrence: next date, open, still in its series', () => {
    expect(afterDelete(plants, '2026-11-15')).toMatchObject({
      id: 'w2',
      title: 'Water plants',
      due: '2026-11-21',
      done: false,
      repeatOf: 'w1',
      waitingSince: undefined,
      waitingOn: undefined,
      followUp: undefined,
    })
    expect(afterDelete({ ...plants, repeat: 'FREQ=WEEKLY;COUNT=3' }, '2026-11-15')?.repeat).toBe('FREQ=WEEKLY;COUNT=2')
  })
  it('moves an after-completion occurrence one interval past the later of today and its due date, so always later', () => {
    const early = { ...plants, repeatFrom: 'done' as const }
    // Completing counts from the day it was done; deleting or skipping never brings it nearer.
    expect(nextOf(early, '2026-11-12')?.due).toBe('2026-11-19')
    expect(afterDelete(early, '2026-11-12')?.due).toBe('2026-11-21')
    expect(skipNext(early, '2026-11-12')?.due).toBe('2026-11-21')
    expect(afterDelete(early, '2026-11-17')?.due).toBe('2026-11-24')
    expect(skipNext(early, '2026-11-17')?.due).toBe('2026-11-24')
  })
  it('skips an after-completion occurrence due later, never leaving it put or moving it earlier', () => {
    const weekly = task({ due: '2026-11-30', repeat: 'FREQ=WEEKLY;BYDAY=MO', repeatFrom: 'done' })
    expect(skipNext(weekly, '2026-11-23')?.due).toBe('2026-12-07')
    const monthly = task({ due: '2026-12-23', repeat: 'FREQ=MONTHLY;BYMONTHDAY=23', repeatFrom: 'done' })
    expect(skipNext(monthly, '2026-11-01')?.due).toBe('2027-01-23')
    expect(afterDelete(monthly, '2026-11-01')?.due).toBe('2027-01-23')
    // Fixed schedules are unchanged.
    const fixed = task({ due: '2026-11-30', repeat: 'FREQ=WEEKLY;BYDAY=MO', repeatFrom: 'due' })
    expect(skipNext(fixed, '2026-11-23')?.due).toBe('2026-12-07')
    expect(skipNext(task({}), '2026-11-23')).toBeNull()
  })
  it('is nothing (removed) for a completed, one-off or maintenance task, or an ended series', () => {
    expect(afterDelete({ ...plants, done: true }, '2026-11-15')).toBeNull()
    expect(afterDelete({ ...plants, repeat: undefined }, '2026-11-15')).toBeNull()
    expect(afterDelete({ ...plants, maintenanceId: 'w1' }, '2026-11-15')).toBeNull()
    expect(afterDelete({ ...plants, repeat: 'FREQ=WEEKLY;COUNT=1' }, '2026-11-15')).toBeNull()
  })
})

describe('deleteTaskMessage', () => {
  const referenceTime = new Date(2026, 10, 15, 10, 0) // Sun, Nov 15
  const plants: Task = {
    id: 'w1',
    title: 'Water plants',
    due: '2026-11-14',
    done: false,
    repeat: 'FREQ=WEEKLY;BYDAY=SA',
    repeatFrom: 'due',
  }
  it('says a repeating task carries on, when, and how to stop it instead', () => {
    expect(deleteTaskMessage(plants, referenceTime)).toBe(
      '“Water plants” will be removed, and the next one will come up on Sat, Nov 21. To stop it repeating, set Repeat to Never instead.',
    )
  })
  it('says a one-off task, or the last of a series, is gone for good', () => {
    const gone = "“Water plants” will be permanently removed. This can't be undone."
    expect(deleteTaskMessage({ ...plants, repeat: undefined }, referenceTime)).toBe(gone)
    expect(deleteTaskMessage({ ...plants, repeat: 'FREQ=WEEKLY;COUNT=1' }, referenceTime)).toBe(gone)
  })
})

describe('quick filter chips', () => {
  it('offers no chips when no task has a category or High priority', () => {
    expect(taskFilterChips([])).toEqual([])
    expect(taskFilterChips([task({}), task({ priority: 'low' }), task({ priority: 'normal', category: ' ' })])).toEqual(
      [],
    )
  })

  it('offers All, High, then each category once in alphabetical order', () => {
    const chips = taskFilterChips([
      task({ category: 'home' }),
      task({ priority: 'high', category: 'Errands' }),
      task({ category: 'Home' }),
      task({}),
    ])
    expect(chips).toEqual([
      { id: 'all', label: 'All', filter: null },
      { id: 'priority:high', label: 'High', filter: { kind: 'priority', value: 'high' }, tone: 'high' },
      { id: 'cat:errands', label: 'Errands', filter: { kind: 'category', value: 'Errands' } },
      { id: 'cat:home', label: 'home', filter: { kind: 'category', value: 'home' } },
    ])
  })

  it('leaves out High when no task is High priority, and categories when none are in use', () => {
    expect(taskFilterChips([task({ category: 'Family' })]).map((c) => c.label)).toEqual(['All', 'Family'])
    expect(taskFilterChips([task({ priority: 'high' })]).map((c) => c.label)).toEqual(['All', 'High'])
  })

  it('keeps the active chip once nothing is left under it, so it can still be seen and cleared', () => {
    const high = { kind: 'priority', value: 'high' } as const
    expect(taskFilterChips([], high).map((c) => c.label)).toEqual(['All', 'High'])
    expect(taskFilterChips([task({ category: 'Home' })], high).map((c) => c.label)).toEqual(['All', 'High', 'Home'])
    const garden = { kind: 'category', value: 'Garden' } as const
    expect(taskFilterChips([], garden).map((c) => c.label)).toEqual(['All', 'Garden'])
    expect(
      taskFilterChips([task({ category: 'Home' }), task({ category: 'Errands' })], garden).map((c) => c.label),
    ).toEqual(['All', 'Errands', 'Garden', 'Home'])
  })

  it('adds no second chip for an active category still in use in another case', () => {
    const chips = taskFilterChips([task({ category: 'Home' })], { kind: 'category', value: 'home' })
    expect(chips.map((c) => c.label)).toEqual(['All', 'Home'])
  })
})

describe('matchesTaskFilter', () => {
  it('matches every task with no filter', () => {
    expect(matchesTaskFilter(task({}), null)).toBe(true)
    expect(matchesTaskFilter(task({ priority: 'low', category: 'Home' }), null)).toBe(true)
  })

  it('High matches only High-priority tasks', () => {
    const high = { kind: 'priority', value: 'high' } as const
    expect(matchesTaskFilter(task({ priority: 'high' }), high)).toBe(true)
    expect(matchesTaskFilter(task({ priority: 'normal' }), high)).toBe(false)
    expect(matchesTaskFilter(task({}), high)).toBe(false)
  })

  it('a category matches it in any case or spacing, and nothing else', () => {
    const home = { kind: 'category', value: 'Home' } as const
    expect(matchesTaskFilter(task({ category: 'Home' }), home)).toBe(true)
    expect(matchesTaskFilter(task({ category: ' home ' }), home)).toBe(true)
    expect(matchesTaskFilter(task({ category: 'Errands' }), home)).toBe(false)
    expect(matchesTaskFilter(task({}), home)).toBe(false)
  })

  it('an empty category matches nothing, not the uncategorised tasks', () => {
    expect(matchesTaskFilter(task({}), { kind: 'category', value: '' })).toBe(false)
    expect(matchesTaskFilter(task({ category: ' ' }), { kind: 'category', value: '  ' })).toBe(false)
  })
})

describe('sameTaskFilter', () => {
  const high = { kind: 'priority', value: 'high' } as const
  it('tells which chip is the active one', () => {
    expect(sameTaskFilter(null, null)).toBe(true)
    expect(sameTaskFilter(high, { kind: 'priority', value: 'high' })).toBe(true)
    expect(sameTaskFilter({ kind: 'category', value: 'Home' }, { kind: 'category', value: 'home' })).toBe(true)
    expect(sameTaskFilter(null, high)).toBe(false)
    expect(sameTaskFilter(high, null)).toBe(false)
    expect(sameTaskFilter({ kind: 'category', value: 'Home' }, { kind: 'category', value: 'Family' })).toBe(false)
    expect(sameTaskFilter(high, { kind: 'category', value: 'high' })).toBe(false)
  })
  it('compares categories as they are matched, ignoring spacing too', () => {
    expect(
      sameTaskFilter({ kind: 'category', value: ' Home  Office ' }, { kind: 'category', value: 'home office' }),
    ).toBe(true)
  })
})

describe('movableOverdueTasks', () => {
  const late = '2026-10-19'
  const today = '2026-10-22'
  it('skips tasks already due today, even past their time', () => {
    const missed = task({ id: 'm', due: today, dueTime: '08:00' })
    expect(movableOverdueTasks([missed, task({ id: 'a', due: late })], today).map((t) => t.id)).toEqual(['a'])
    expect(movableOverdueTasks([missed], today)).toEqual([])
  })
  it('keeps ordinary overdue tasks and House jobs that are not booked', () => {
    const plain = task({ id: 'a', due: late })
    const toBook = task({ id: 'b', due: late, maintenanceId: 'b', bookingState: 'to_book' })
    const job = task({ id: 'c', due: late, maintenanceId: 'c' })
    expect(movableOverdueTasks([plain, toBook, job], today).map((t) => t.id)).toEqual(['a', 'b', 'c'])
  })
  it('leaves out Booked House jobs, so a bulk move never clears an appointment', () => {
    const booked = task({ id: 'b', due: late, dueTime: '09:00', maintenanceId: 'b', bookingState: 'booked' })
    expect(movableOverdueTasks([task({ id: 'a', due: late }), booked], today).map((t) => t.id)).toEqual(['a'])
  })
  it('leaves out waiting, completed and undated tasks', () => {
    const waiting = task({ id: 'w', due: late, waitingSince: '2026-10-15T12:00:00.000Z' })
    const done = task({ id: 'd', due: late, done: true })
    const undated = task({ id: 'u', due: null })
    expect(movableOverdueTasks([waiting, done, undated], today)).toEqual([])
  })
})

describe('restorableRescued', () => {
  const to = '2026-10-22'
  const moved = [
    { id: 'a', due: '2026-10-19' },
    { id: 'b', due: '2026-10-20' },
  ]
  it('puts back the old due date of each task still open on the day it was moved to', () => {
    const tasks = [task({ id: 'a', due: to }), task({ id: 'b', due: to })]
    expect(restorableRescued(moved, tasks, to)).toEqual(moved)
  })
  it('skips a task completed, moved again or deleted since', () => {
    expect(restorableRescued(moved, [task({ id: 'a', due: to, done: true }), task({ id: 'x', due: to })], to)).toEqual(
      [],
    )
    expect(restorableRescued(moved, [task({ id: 'a', due: '2026-10-23' }), task({ id: 'b', due: to })], to)).toEqual([
      moved[1],
    ])
  })
  it('skips a task set to waiting, or a House job booked for that day, since', () => {
    const waiting = task({ id: 'a', due: to, waitingSince: '2026-10-22T14:00:00.000Z' })
    const booked = task({ id: 'b', due: to, dueTime: '09:00', maintenanceId: 'b', bookingState: 'booked' })
    expect(restorableRescued(moved, [waiting, booked], to)).toEqual([])
  })
})

describe('taskList and Sunday weekend boundaries', () => {
  it('groups Sunday tasks so the coming weekend is next Sat/Sun and preserves group ordering', () => {
    const sunday = new Date(2026, 9, 25, 10, 0) // Sun Oct 25, 2026
    const items = [
      task({ id: 'ov', title: 'Overdue', due: '2026-10-24' }),
      task({ id: 'td', title: 'Today', due: '2026-10-25' }),
      task({ id: 'tm', title: 'Tomorrow', due: '2026-10-26' }),
      task({ id: 'tw', title: 'Fri', due: '2026-10-30' }),
      task({ id: 'we1', title: 'Sat', due: '2026-10-31' }),
      task({ id: 'we2', title: 'Sun', due: '2026-11-01' }),
      task({ id: 'nw', title: 'Next Sun', due: '2026-11-08' }),
      task({ id: 'lt', title: 'Later', due: '2026-11-09' }),
    ]
    const list = taskList(items, sunday, 'upcoming', () => true)
    expect(list.groups.map((g) => [g.name, g.items.map((t) => t.id)])).toEqual([
      ['Late', ['ov']],
      ['Today', ['td']],
      ['Tomorrow', ['tm']],
      ['This week', ['tw']],
      ['This weekend', ['we1', 'we2']],
      ['Next week', ['nw']],
      ['Later', ['lt']],
    ])
    expect([list.open.length, list.late]).toEqual([8, 1])
  })
})

describe('rowNote', () => {
  it('shows the first line of the notes that says something', () => {
    expect(rowNote(task({ description: '\n  Renew online.  \n\nFee is $120.', note: 'Soon' }))).toBe('Renew online.')
  })

  it('falls back to the agent’s short note, then nothing', () => {
    expect(rowNote(task({ note: '3 emails', description: '  ' }))).toBe('3 emails')
    expect(rowNote(task({}))).toBe('')
  })
})
