import { describe, expect, it } from 'vitest'
import type { Task } from '../../../src/data/types'
import { TODAY, table } from './testTable'

const meds: Task = {
  id: 't1',
  title: 'Medication',
  due: TODAY,
  done: false,
  repeat: 'FREQ=DAILY',
  repeatFrom: 'due',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}
const occurrences = (rows: Map<string, Task>) => [...rows.values()].filter((t) => t.repeatOf === 't1')

describe('repeating task series', () => {
  it('a normal complete makes the next occurrence and records it', async () => {
    const t = table(meds)
    await t.handle(t.toggle('t1'))
    const [next] = occurrences(t.rows)
    expect(next).toMatchObject({ title: 'Medication', due: '2026-11-16', done: false })
    expect(t.rows.get('t1')).toMatchObject({ done: true, nextId: next.id })
  })

  it.each([
    ['2026-11-14', '2026-11-15'],
    ['2026-11-12', '2026-11-13'],
  ])('completing an overdue daily task due %s schedules the next day, %s', async (due, nextDue) => {
    const t = table({ ...meds, due })
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows)).toMatchObject([{ due: nextDue, done: false }])
  })

  it('a daily task set to repeat after completion counts from the day it was completed', async () => {
    const t = table({ ...meds, due: '2026-11-14', repeatFrom: 'done' })
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows)).toMatchObject([{ due: '2026-11-16', done: false }])
  })

  it('an after-completion rule saved with a weekday comes back a week after completion, not on that weekday', async () => {
    // Saved before the fix as every week on Saturday; due Sat Nov 21 and completed Sun Nov 15
    const t = table({ ...meds, due: '2026-11-21', repeat: 'FREQ=WEEKLY;BYDAY=SA', repeatFrom: 'done' })
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows)).toMatchObject([{ due: '2026-11-22', done: false }])
  })

  it('a normal Undo takes the next occurrence back', async () => {
    const t = table(meds)
    await t.handle(t.toggle('t1'))
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows)).toEqual([])
    expect(t.rows.get('t1')).toMatchObject({ done: false, nextId: undefined })
  })

  it('an Undo saved before the next occurrence is recorded leaves the task as it was, and it repeats again', async () => {
    const t = table(meds)
    // Complete, then Undo straight away: both are saved before the function has handled the completion.
    const completed = t.toggle('t1')
    const undone = t.toggle('t1')
    await t.handle(completed)
    await t.handle(undone)
    expect(occurrences(t.rows)).toEqual([])
    expect(t.rows.get('t1')).toMatchObject({ done: false, nextId: undefined })

    // Completed again later: the series carries on.
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows)).toHaveLength(1)
    expect(t.rows.get('t1')?.nextId).toBe(occurrences(t.rows)[0].id)
  })

  it('complete, Undo and complete again in quick succession ends with one next occurrence', async () => {
    const t = table(meds)
    const records = [t.toggle('t1'), t.toggle('t1'), t.toggle('t1')]
    for (const r of records) await t.handle(r)
    expect(occurrences(t.rows)).toHaveLength(1)
    expect(t.rows.get('t1')).toMatchObject({ done: true, nextId: occurrences(t.rows)[0].id })
  })

  it('completing a task whose recorded next occurrence no longer exists makes a new one', async () => {
    // A series already stuck by the old behaviour: open, pointing at a deleted occurrence.
    const t = table({ ...meds, nextId: 'gone' })
    await t.handle(t.toggle('t1'))
    const [next] = occurrences(t.rows)
    expect(next).toMatchObject({ due: '2026-11-16', done: false })
    expect(t.rows.get('t1')?.nextId).toBe(next.id)
  })

  it('completing a task whose recorded next occurrence still exists adds no second one', async () => {
    const existing: Task = { ...meds, id: 'n1', due: '2026-11-16', repeatOf: 't1' }
    const t = table({ ...meds, nextId: 'n1' }, existing)
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows).map((o) => o.id)).toEqual(['n1'])
    expect(t.rows.get('t1')?.nextId).toBe('n1')
  })

  it('adopts a next occurrence that exists without being recorded', async () => {
    const t = table(meds)
    const completed = t.toggle('t1')
    t.rows.set('old', { ...meds, id: 'old', due: '2026-11-16', repeatOf: 't1' })
    await t.handle(completed)
    expect(occurrences(t.rows).map((o) => o.id)).toEqual(['old'])
    expect(t.rows.get('t1')?.nextId).toBe('old')
  })

  it('an Undo keeps a next occurrence that was edited, but clears the link', async () => {
    const t = table(meds)
    await t.handle(t.toggle('t1'))
    const [next] = occurrences(t.rows)
    t.rows.set(next.id, { ...next, title: 'Meds', updatedAt: '2026-11-15T13:00:00.000Z' })
    await t.handle(t.toggle('t1'))
    expect(occurrences(t.rows).map((o) => o.id)).toEqual([next.id])
    expect(t.rows.get('t1')?.nextId).toBeUndefined()
  })
})
