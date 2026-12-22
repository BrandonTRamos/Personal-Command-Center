import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import { weekTasks } from './weekTasks'

// Wednesday, December 9, 2026, 9:40 AM, in the week of Monday the 7th.
const now = new Date(2026, 11, 9, 9, 40)
const WEEK = Array.from({ length: 7 }, (_, i) => `2026-12-${String(i + 7).padStart(2, '0')}`)
const task = (o: Partial<Task>): Task => ({ id: 't', title: 'T', due: null, done: false, ...o })
const none = { due: 0, late: 0 }

describe('weekTasks', () => {
  it('counts open tasks on the day they are due, and nothing on the others', () => {
    const tasks = [
      task({ due: '2026-12-10' }),
      task({ due: '2026-12-10', dueTime: '08:00' }),
      task({ due: '2026-12-13' }),
      task({ due: '2026-12-11', done: true, doneAt: '2026-12-09' }),
      task({ due: '2026-12-14' }),
      task({}),
    ]
    expect(weekTasks(tasks, WEEK, now)).toEqual([
      none,
      none,
      none,
      { due: 2, late: 0 },
      none,
      none,
      { due: 1, late: 0 },
    ])
  })

  it('counts every late task today, apart from the ones still due', () => {
    const tasks = [
      task({ due: '2026-11-30' }),
      task({ due: '2026-12-09', dueTime: '08:00' }),
      task({ due: '2026-12-09', dueTime: '18:00' }),
      task({ due: '2026-12-09' }),
    ]
    expect(weekTasks(tasks, WEEK, now)[2]).toEqual({ due: 2, late: 2 })
  })

  it('shows a task from earlier this week on its day too, with the late count only on today', () => {
    const counts = weekTasks([task({ due: '2026-12-07' })], WEEK, now)
    expect(counts.slice(0, 3)).toEqual([{ due: 1, late: 0 }, none, { due: 0, late: 1 }])
  })

  it('counts a waiting task on its follow-up day, never as late', () => {
    const since = '2026-12-01T12:00:00Z'
    const tasks = [
      task({ due: '2026-12-08', waitingSince: since, followUp: '2026-12-11' }),
      task({ due: '2026-12-10', waitingSince: since }),
      task({ due: '2026-12-01', waitingSince: since, followUp: '2026-12-04' }),
    ]
    expect(weekTasks(tasks, WEEK, now)).toEqual([
      none,
      none,
      { due: 1, late: 0 },
      none,
      { due: 1, late: 0 },
      none,
      none,
    ])
  })

  it('has no late count in another week', () => {
    expect(weekTasks([task({ due: '2026-12-07' })], ['2026-12-14', '2026-12-15'], now)).toEqual([none, none])
  })
})
