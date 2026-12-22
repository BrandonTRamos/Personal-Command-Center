import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import { draftOf, followTask } from './taskDraft'

const today = '2026-12-11'
const task: Task = { id: 't1', title: 'Renew car registration', due: '2026-12-09', done: false }

describe('followTask', () => {
  it('shows a new due date without losing what was typed', () => {
    const before = draftOf(task, today)
    const typed = { ...before, title: 'Renew both cars', notes: 'Bring the card' }
    const next = followTask(typed, before, draftOf({ ...task, due: today, dueTime: '15:00' }, today))
    expect(next).toMatchObject({ title: 'Renew both cars', notes: 'Bring the card', due: today, time: '15:00' })
  })

  it('keeps an unsaved due date when the task moves', () => {
    const before = draftOf(task, today)
    const next = followTask({ ...before, due: '2026-12-20' }, before, draftOf({ ...task, due: today }, today))
    expect(next.due).toBe('2026-12-20')
  })

  it('takes on a move to Waiting, and back to open', () => {
    const open = draftOf(task, today)
    const waiting = draftOf(
      { ...task, waitingSince: '2026-12-11T09:00:00Z', waitingOn: 'Dana', followUp: '2026-12-14' },
      today,
    )
    expect(followTask(open, open, waiting)).toMatchObject({ waiting: true, waitingOn: 'Dana', followUp: '2026-12-14' })
    expect(followTask(waiting, waiting, open)).toMatchObject({ waiting: false, waitingOn: '', followUp: '' })
  })

  it('returns the same draft when the task has not changed, so nothing redraws', () => {
    const before = draftOf(task, today)
    const typed = { ...before, repeat: { ...before.repeat, choice: 'daily' as const } }
    expect(followTask(typed, before, draftOf({ ...task }, today))).toBe(typed)
  })

  it('follows a changed repeat and reminder', () => {
    const before = draftOf(task, today)
    const after = draftOf({ ...task, dueTime: '08:00', remindBefore: 30, repeat: 'FREQ=DAILY' }, today)
    const next = followTask({ ...before, category: 'Car' }, before, after)
    expect(next.repeat.choice).toBe('daily')
    expect(next.reminder).toEqual({ kind: 'before', minutes: 30 })
    expect(next.category).toBe('Car')
  })
})
