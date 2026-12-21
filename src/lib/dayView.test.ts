import { describe, expect, it } from 'vitest'
import type { CalendarEvent, Task } from '../data/types'
import { dayPhrase, dayProgress, dayStepperModel, dayTitle, eventsOn, shownDay, tasksOn } from './dayView'
import { taskList } from './tasks'

// Saturday, Oct 24, 2026, 2 PM.
const now = new Date(2026, 9, 24, 14, 0)

const event = (o: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e',
  date: '2026-10-24',
  time: '',
  allDay: false,
  start: 0,
  end: 0,
  title: 'E',
  where: '',
  calendar: 'Work',
  ...o,
})
const task = (o: Partial<Task>): Task => ({ id: 't', title: 'T', due: null, done: false, ...o })

describe('day view', () => {
  it('names the shown day', () => {
    expect([-2, -1, 0, 1, 2].map((n) => dayTitle(shownDay(now, n), now))).toEqual([
      'Thu, Oct 22',
      'Yesterday',
      'Today',
      'Tomorrow',
      'Mon, Oct 26',
    ])
    expect(dayPhrase(shownDay(now, 1), now)).toBe('tomorrow')
    expect(dayPhrase(shownDay(now, 9), now)).toBe('on Mon, Nov 2')
  })

  it("shows today's events still to come, and every event on other days", () => {
    const events = [
      event({ id: 'later', start: 15 * 60, end: 16 * 60 }),
      event({ id: 'ended', start: 9 * 60, end: 10 * 60 }),
      event({ id: 'allday', allDay: true }),
      event({ id: 'tomorrow', date: '2026-10-25', start: 8 * 60, end: 9 * 60 }),
      event({ id: 'tomorrow-early', date: '2026-10-25', start: 7 * 60, end: 7 * 60 + 30 }),
    ]
    expect(eventsOn(events, shownDay(now, 0), now).map((e) => e.id)).toEqual(['allday', 'later'])
    expect(eventsOn(events, shownDay(now, 1), now).map((e) => e.id)).toEqual(['tomorrow-early', 'tomorrow'])
  })

  it('counts the selected queue, overdue work and only completions dated that day', () => {
    const late = task({ due: '2026-10-23' })
    const waiting = task({ waitingSince: '2026-10-20T12:00:00Z', followUp: '2026-10-22' })
    const tomorrow = task({ due: '2026-10-25' })
    const tasks = [
      waiting,
      tomorrow,
      late,
      task({ waitingSince: '2026-10-20T12:00:00Z' }),
      task({ done: true, doneAt: '2026-10-24' }),
      task({ done: true }),
      task({ done: true, doneAt: '2026-10-23' }),
    ]
    expect(dayProgress(tasks, now, now)).toEqual({ shown: [late, waiting], overdue: 1, done: 1, total: 3 })
    expect(dayProgress(tasks, shownDay(now, 1), now)).toEqual({ shown: [tomorrow], overdue: 0, done: 0, total: 1 })
  })

  it('gives Today the same late count as Tasks, apart from the tasks still due', () => {
    const at940 = new Date(2026, 9, 24, 9, 40)
    const tasks = [
      task({ id: 'days', due: '2026-10-22' }),
      task({ id: 'missed', due: '2026-10-24', dueTime: '08:00' }),
      task({ id: 'any time', due: '2026-10-24' }),
      task({ id: 'tonight', due: '2026-10-24', dueTime: '18:00' }),
      task({ id: 'follow up', due: '2026-10-20', waitingSince: '2026-10-20T12:00:00Z', followUp: '2026-10-24' }),
      task({ id: 'done', due: '2026-10-22', done: true, doneAt: '2026-10-24' }),
    ]
    const { shown, overdue } = dayProgress(tasks, at940, at940)
    expect(overdue).toBe(2)
    expect(shown.length - overdue).toBe(3)
    expect(taskList(tasks, at940, 'upcoming', () => true).late).toBe(2)
  })

  it('lists open tasks due on the day', () => {
    const tasks = [
      task({ id: 'today', due: '2026-10-24' }),
      task({ id: 'tomorrow', due: '2026-10-25' }),
      task({ id: 'done', due: '2026-10-25', done: true }),
      task({ id: 'undated' }),
      task({ id: 'waiting', due: '2026-10-24', waitingSince: '2026-10-20T12:00:00Z' }),
    ]
    expect(tasksOn(tasks, shownDay(now, 0), now).map((t) => t.id)).toEqual(['today'])
    expect(tasksOn(tasks, shownDay(now, 1), now).map((t) => t.id)).toEqual(['tomorrow'])
  })

  it('includes overdue open tasks only when viewing today', () => {
    const tasks = [
      task({ id: 'overdue', due: '2026-10-22' }),
      task({ id: 'yesterday', due: '2026-10-23' }),
      task({ id: 'today', due: '2026-10-24' }),
      task({ id: 'tomorrow', due: '2026-10-25' }),
      task({ id: 'done', due: '2026-10-22', done: true }),
      task({ id: 'waiting', due: '2026-10-22', waitingSince: '2026-10-20T12:00:00Z' }),
      task({ id: 'undated' }),
    ]
    expect(tasksOn(tasks, shownDay(now, 0), now).map((t) => t.id)).toEqual(['overdue', 'yesterday', 'today'])
    expect(tasksOn(tasks, shownDay(now, -1), now).map((t) => t.id)).toEqual(['yesterday'])
    expect(tasksOn(tasks, shownDay(now, 1), now).map((t) => t.id)).toEqual(['tomorrow'])
  })

  it('brings back waiting tasks on their follow-up day, and overdue follow-ups on today', () => {
    const since = '2026-10-20T12:00:00Z'
    const tasks = [
      task({ id: 'late', waitingSince: since, followUp: '2026-10-22' }),
      task({ id: 'today', waitingSince: since, followUp: '2026-10-24' }),
      task({ id: 'tomorrow', waitingSince: since, followUp: '2026-10-25' }),
      task({ id: 'done', waitingSince: since, followUp: '2026-10-24', done: true }),
    ]
    expect(tasksOn(tasks, shownDay(now, 0), now).map((t) => t.id)).toEqual(['late', 'today'])
    expect(tasksOn(tasks, shownDay(now, 1), now).map((t) => t.id)).toEqual(['tomorrow'])
    expect(tasksOn(tasks, shownDay(now, -2), now).map((t) => t.id)).toEqual(['late'])
  })
})

describe('day stepper', () => {
  it('on today, offers Today (chosen) and Tomorrow, with a next-day step', () => {
    expect(dayStepperModel(now, 0)).toEqual({
      prevOffset: null,
      nextOffset: 1,
      pills: [
        { label: 'Today', offset: 0, active: true },
        { label: 'Tomorrow · Sun', offset: 1, active: false },
      ],
    })
  })

  it('on tomorrow, keeps both pills with Tomorrow chosen', () => {
    expect(dayStepperModel(now, 1)).toEqual({
      prevOffset: null,
      nextOffset: 2,
      pills: [
        { label: 'Today', offset: 0, active: false },
        { label: 'Tomorrow · Sun', offset: 1, active: true },
      ],
    })
  })

  it('past tomorrow, shows Today, a step back, and the chosen day by date', () => {
    expect(dayStepperModel(now, 2)).toEqual({
      prevOffset: 1,
      nextOffset: 3,
      pills: [
        { label: 'Today', offset: 0, active: false },
        { label: 'Mon · Oct 26', offset: 2, active: true },
      ],
    })
    expect(dayStepperModel(now, 7)).toEqual({
      prevOffset: 6,
      nextOffset: 8,
      pills: [
        { label: 'Today', offset: 0, active: false },
        { label: 'Sat · Oct 31', offset: 7, active: true },
      ],
    })
  })

  it('on yesterday, puts it before Today with a step further back and none forward', () => {
    expect(dayStepperModel(now, -1)).toEqual({
      prevOffset: -2,
      nextOffset: null,
      pills: [
        { label: 'Yesterday · Fri', offset: -1, active: true },
        { label: 'Today', offset: 0, active: false },
      ],
    })
  })

  it('before yesterday, names the day by date with steps both ways', () => {
    expect(dayStepperModel(now, -3)).toEqual({
      prevOffset: -4,
      nextOffset: -2,
      pills: [
        { label: 'Wed · Oct 21', offset: -3, active: true },
        { label: 'Today', offset: 0, active: false },
      ],
    })
  })
})
