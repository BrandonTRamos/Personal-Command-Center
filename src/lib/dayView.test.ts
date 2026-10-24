import { describe, expect, it } from 'vitest'
import type { CalendarEvent, Task } from '../data/types'
import { dayPhrase, dayTitle, eventsOn, shownDay, tasksOn } from './dayView'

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

  it('lists open tasks due on the day', () => {
    const tasks = [
      task({ id: 'today', due: '2026-10-24' }),
      task({ id: 'tomorrow', due: '2026-10-25' }),
      task({ id: 'done', due: '2026-10-25', done: true }),
      task({ id: 'undated' }),
    ]
    expect(tasksOn(tasks, shownDay(now, 0)).map((t) => t.id)).toEqual(['today'])
    expect(tasksOn(tasks, shownDay(now, 1)).map((t) => t.id)).toEqual(['tomorrow'])
  })
})
