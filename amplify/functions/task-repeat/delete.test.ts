import { describe, expect, it } from 'vitest'
import type { Task } from '../../../src/data/types'
import { repairSeries } from './repair'
import { TODAY, table } from './testTable'

// Water plants, every Saturday. TODAY is Sun 2026-11-15, so the current one (Sat 14th) is a day overdue.
const plants: Task = {
  id: 'w1', title: 'Water plants', due: '2026-11-14', done: false, repeat: 'FREQ=WEEKLY;BYDAY=SA', repeatFrom: 'due',
  category: 'Home', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
}
const open = (rows: Map<string, Task>) => [...rows.values()].filter(t => !t.done)

describe('deleting the current occurrence of a repeating task', () => {
  it('the first occurrence (nothing completed before it): a future one appears', async () => {
    const t = table(plants)
    await t.handle(t.del('w1'))
    const [next, ...extra] = open(t.rows)
    expect(extra).toEqual([])
    expect(next).toMatchObject({ title: 'Water plants', category: 'Home', due: '2026-11-21', done: false, repeat: plants.repeat })
    expect(next.id).not.toBe('w1')
  })

  it('a later occurrence: a future one appears and the completed one before it points at it', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1')) // Completed: the 21st is made.
    const [current] = open(t.rows)
    expect(current.due).toBe('2026-11-21')
    await t.handle(t.del(current.id))
    const [next, ...extra] = open(t.rows)
    expect(extra).toEqual([])
    expect(next).toMatchObject({ title: 'Water plants', due: '2026-11-28', repeatOf: 'w1' })
    expect(t.rows.get('w1')?.nextId).toBe(next.id)
  })

  it('deleting the replacement too carries on again', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.handle(t.del(open(t.rows)[0].id))
    await t.handle(t.del(open(t.rows)[0].id))
    const [next, ...extra] = open(t.rows)
    expect(extra).toEqual([])
    expect(next.due).toBe('2026-12-05')
    expect(t.rows.get('w1')?.nextId).toBe(next.id)
  })

  it('handling the same deletion twice (a stream retry) makes one replacement', async () => {
    const t = table(plants)
    const record = t.del('w1')
    await t.handle(record)
    await t.handle(record)
    expect(open(t.rows)).toHaveLength(1)
  })

  it('a series that has ended stays ended', async () => {
    const t = table({ ...plants, repeat: 'FREQ=WEEKLY;BYDAY=SA;COUNT=1' }, { ...plants, id: 'w2', repeat: 'FREQ=WEEKLY;BYDAY=SA;UNTIL=20261120T000000Z' })
    await t.handle(t.del('w1'))
    await t.handle(t.del('w2'))
    expect(t.rows.size).toBe(0)
  })

  it('deleting a completed occurrence in the middle of a series adds nothing', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    const middle = open(t.rows)[0].id
    await t.handle(t.toggle(middle)) // Completed too: the 28th is made.
    await t.handle(t.del(middle))
    expect(open(t.rows).map(o => o.due)).toEqual(['2026-11-28'])
    await repairSeries(t.store, [...t.rows.values()], TODAY)
    expect(open(t.rows)).toHaveLength(1)
  })

  it("an Undo taking back the next occurrence doesn't count as deleting it", async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.handle(t.toggle('w1')) // Undo: the 21st is taken back.
    for (const r of t.removals) await t.handle(r)
    expect(open(t.rows).map(o => o.id)).toEqual(['w1'])
  })

  it("complete, Undo and complete again, with the Undo's deletion arriving last, leaves one open occurrence", async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.handle(t.toggle('w1'))
    await t.handle(t.toggle('w1'))
    for (const r of t.removals) await t.handle(r)
    expect(open(t.rows)).toHaveLength(1)
    expect(t.rows.get('w1')?.nextId).toBe(open(t.rows)[0].id)
  })

  it('unchecking the completed one before it takes the replacement back, as an Undo does', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.handle(t.del(open(t.rows)[0].id))
    await t.handle(t.toggle('w1'))
    for (const r of t.removals) await t.handle(r)
    expect(open(t.rows).map(o => o.id)).toEqual(['w1'])
  })

  it('leaves home maintenance to its own path', async () => {
    const t = table({ ...plants, maintenanceId: 'w1' })
    await t.handle(t.del('w1'))
    expect(t.rows.size).toBe(0)
  })

  it('the daily repair adds nothing after a deletion was carried on', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.handle(t.del(open(t.rows)[0].id))
    await repairSeries(t.store, [...t.rows.values()], TODAY)
    expect(open(t.rows)).toHaveLength(1)
  })
})
