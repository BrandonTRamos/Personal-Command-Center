import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import { draftOf, editForm, followForm, followTask, openForm, savedForm, savingForm } from './taskDraft'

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

describe('saving the panel’s form', () => {
  const before = draftOf(task, today)
  const patched = draftOf({ ...task, title: 'Renew both cars', category: 'Car' }, today)
  const saving = savingForm(editForm(openForm(before), { title: 'Renew both cars ', category: 'car' }))

  it('isn’t saved until the save goes through, then shows the task as saved', () => {
    const optimistic = followForm(saving, patched)
    expect(optimistic.status).toBe('saving')
    const done = followForm(savedForm(optimistic, true), patched)
    expect(done.status).toBe('saved')
    expect(done.draft).toMatchObject({ title: 'Renew both cars', category: 'Car' })
  })

  it('keeps the edits unsaved when the save fails and the task goes back', () => {
    // Typed exactly as saved, so the shown task and the draft agree while it saves.
    const exact = savingForm(editForm(openForm(before), { title: 'Renew both cars', category: 'Car' }))
    const failed = savedForm(followForm(exact, patched), false)
    const rolledBack = followForm(failed, draftOf({ ...task }, today))
    expect(rolledBack.status).toBe('editing')
    expect(rolledBack.draft).toMatchObject({ title: 'Renew both cars', category: 'Car' })
    // Still an edit: a later change to the task leaves it alone.
    expect(followForm(rolledBack, draftOf({ ...task, due: today }, today)).draft).toMatchObject({
      title: 'Renew both cars',
      due: today,
    })
  })

  it('keeps what is typed during a save, and doesn’t call it saved', () => {
    const typing = editForm(followForm(saving, patched), { notes: 'Bring the card' })
    expect(typing.status).toBe('saving')
    const done = followForm(savedForm(typing, true), patched)
    expect(done.status).toBe('editing')
    expect(done.draft).toMatchObject({ title: 'Renew both cars', notes: 'Bring the card' })
  })

  it('takes changes made from the list during a save once it is over', () => {
    const moved = draftOf({ ...task, title: 'Renew both cars', category: 'Car', due: today }, today)
    expect(followForm(savedForm(followForm(saving, moved), true), moved).draft.due).toBe(today)
  })

  it('stops saying saved after another edit', () => {
    expect(editForm(savedForm(saving, true), { notes: 'x' }).status).toBe('editing')
  })
})
