import { describe, expect, it } from 'vitest'
import type { Task } from '../../../src/data/types'
import { repairSeries } from './repair'
import { createNext } from './series'
import { TODAY, table } from './testTable'

// Water plants, every Saturday. TODAY is Sun 2026-11-15, so the current one (Sat 14th) is a day overdue.
const plants: Task = {
  id: 'w1', title: 'Water plants', due: '2026-11-14', done: false, repeat: 'FREQ=WEEKLY;BYDAY=SA', repeatFrom: 'due',
  category: 'Home', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
}
const open = (rows: Map<string, Task>) => [...rows.values()].filter(t => !t.done)

describe('deleting the current occurrence of a repeating task', () => {
  it('the first occurrence (nothing completed before it): it goes, and the next one comes up', async () => {
    const t = table(plants)
    await t.appDelete('w1')
    const [next, ...extra] = open(t.rows)
    expect(extra).toEqual([])
    expect(next).toMatchObject({ title: 'Water plants', category: 'Home', due: '2026-11-21', done: false, repeat: plants.repeat })
  })

  it('a later occurrence: the next one comes up, still linked from the completed one before it', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1')) // Completed: the 21st is made.
    const [current] = open(t.rows)
    expect(current.due).toBe('2026-11-21')
    await t.appDelete(current.id)
    const [next, ...extra] = open(t.rows)
    expect(extra).toEqual([])
    expect(next).toMatchObject({ title: 'Water plants', due: '2026-11-28', repeatOf: 'w1' })
    expect(t.rows.get('w1')?.nextId).toBe(next.id)
  })

  it('deleting again carries on again', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.appDelete(open(t.rows)[0].id)
    await t.appDelete(open(t.rows)[0].id)
    expect(open(t.rows).map(o => o.due)).toEqual(['2026-12-05'])
  })

  it('a waiting occurrence comes up open, as a new occurrence does', async () => {
    const t = table({ ...plants, waitingSince: '2026-11-10', waitingOn: 'Sam', followUp: '2026-11-13' })
    await t.appDelete('w1')
    expect(open(t.rows)[0]).toMatchObject({ due: '2026-11-21', waitingSince: undefined, waitingOn: undefined, followUp: undefined })
  })

  it('a series that has ended stays ended', async () => {
    const t = table({ ...plants, repeat: 'FREQ=WEEKLY;BYDAY=SA;COUNT=1' }, { ...plants, id: 'w2', repeat: 'FREQ=WEEKLY;BYDAY=SA;UNTIL=20261120T000000Z' })
    await t.appDelete('w1')
    await t.appDelete('w2')
    expect(t.rows.size).toBe(0)
  })

  it('deleting a completed occurrence in the middle of a series adds nothing', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    const middle = open(t.rows)[0].id
    await t.handle(t.toggle(middle)) // Completed too: the 28th is made.
    await t.appDelete(middle)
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

  it('after a delete, unchecking the completed one before it keeps the next one (it changed), and completing it again adds no third', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.appDelete(open(t.rows)[0].id)
    await t.handle(t.toggle('w1')) // Unchecked: the moved occurrence was changed, so it stays (as an edited one does).
    expect(open(t.rows).map(o => o.due).sort()).toEqual(['2026-11-14', '2026-11-28'])
    await t.handle(t.toggle('w1')) // Completed again: it adopts that one.
    expect(open(t.rows).map(o => o.due)).toEqual(['2026-11-28'])
  })

  it('the daily repair adds nothing after a delete', async () => {
    const t = table(plants)
    await t.handle(t.toggle('w1'))
    await t.appDelete(open(t.rows)[0].id)
    await repairSeries(t.store, [...t.rows.values()], TODAY)
    expect(open(t.rows)).toHaveLength(1)
  })
})

describe('deleting a repeating task in the app, when writes go wrong', () => {
  it('deleting the new occurrence before its link is recorded still leaves one coming up', async () => {
    const t = table(plants)
    const [, completed] = t.toggle('w1')
    // The stream makes the 21st; before it records it on the completed one, you delete it.
    const update = t.store.update
    t.store.update = async (id, patch) => {
      t.store.update = update
      await t.appDelete(open(t.rows)[0].id)
      await update(id, patch)
    }
    await createNext(t.store, completed, TODAY)
    const [next, ...extra] = open(t.rows)
    expect(extra).toEqual([])
    expect(next.due).toBe('2026-11-28')
    // And the daily repair, run after, finds nothing to add.
    await repairSeries(t.store, [...t.rows.values()], TODAY)
    expect(open(t.rows)).toHaveLength(1)
  })

  it("deleting the first occurrence while the server can't make anything still leaves the series, after the daily repair", async () => {
    const t = table(plants)
    t.store.create = async () => { throw new Error('Throttled') }
    await t.appDelete('w1')
    await repairSeries(t.store, [...t.rows.values()], TODAY).catch(() => undefined)
    expect(open(t.rows)).toHaveLength(1)
  })

  it("a delete that can't be saved at all leaves the task as it was", async () => {
    const t = table(plants)
    await t.appDelete('w1', { failWrites: true })
    expect(open(t.rows)).toMatchObject([{ id: 'w1', due: '2026-11-14' }])
  })
})
