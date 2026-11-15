import { describe, expect, it } from 'vitest'
import type { Task } from '../../../src/data/types'
import { repairSeries } from './repair'
import { TODAY, table } from './testTable'

const meds: Task = {
  id: 't1', title: 'Medication', due: TODAY, done: false, repeat: 'FREQ=DAILY', repeatFrom: 'due',
  createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
}
// The daily run after the completions in these tests (made at 2026-11-15T12:00).
const NEXT_DAY = new Date('2026-11-16T12:00:00.000Z')
const occurrencesOf = (rows: Map<string, Task>, id: string) => [...rows.values()].filter(t => t.repeatOf === id)

describe('repairing series whose next occurrence was never made', () => {
  it('makes the next occurrence of a completion the stream never handled, and records it', async () => {
    const t = table(meds)
    t.toggle('t1') // Completed, but every stream retry failed: no next occurrence.
    const result = await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    const [next] = occurrencesOf(t.rows, 't1')
    expect(next).toMatchObject({ title: 'Medication', due: '2026-11-16', done: false })
    expect(t.rows.get('t1')).toMatchObject({ done: true, nextId: next.id })
    expect(result).toMatchObject({ created: 1, failed: 0 })
  })

  it('running twice makes only one next occurrence', async () => {
    const t = table(meds)
    t.toggle('t1')
    await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1')).toHaveLength(1)
  })

  it('adopts a next occurrence that was made but never recorded, instead of adding a second', async () => {
    const t = table(meds)
    t.toggle('t1')
    t.rows.set('made', { ...meds, id: 'made', due: '2026-11-16', repeatOf: 't1' })
    const result = await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1').map(o => o.id)).toEqual(['made'])
    expect(t.rows.get('t1')?.nextId).toBe('made')
    expect(result).toMatchObject({ created: 0, adopted: 1 })
  })

  it('leaves series that have really ended alone', async () => {
    const t = table(
      { ...meds, id: 'count', repeat: 'FREQ=DAILY;COUNT=1' },
      { ...meds, id: 'until', repeat: 'FREQ=DAILY;UNTIL=20261115T235959Z' },
    )
    t.toggle('count')
    t.toggle('until')
    const result = await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(t.rows.size).toBe(2)
    expect(result).toMatchObject({ created: 0, failed: 0 })
  })

  it('leaves a task that was completed and then unchecked alone', async () => {
    const t = table(meds)
    t.toggle('t1')
    t.toggle('t1')
    await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
  })

  it('leaves a task alone that was unchecked after the list was read', async () => {
    const t = table(meds)
    t.toggle('t1')
    const listed = [...t.rows.values()]
    t.toggle('t1')
    await repairSeries(t.store, listed, NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
    expect(t.rows.get('t1')?.nextId).toBeUndefined()
  })

  it('leaves a series alone once its next occurrence was deleted (that is how a series is stopped)', async () => {
    const t = table(meds)
    t.toggle('t1')
    t.rows.set('t1', { ...t.rows.get('t1')!, nextId: 'deleted' })
    await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
  })

  it('leaves home maintenance to its own retry path', async () => {
    const t = table({ ...meds, repeat: 'FREQ=MONTHLY', maintenanceId: 'filter' })
    t.toggle('t1')
    await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
  })

  it('waits a quarter of an hour after a completion, while the stream may still be handling it', async () => {
    const t = table(meds)
    t.toggle('t1')
    await repairSeries(t.store, [...t.rows.values()], new Date('2026-11-15T12:10:00.000Z'), TODAY)
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
    await repairSeries(t.store, [...t.rows.values()], new Date('2026-11-15T12:20:00.000Z'), TODAY)
    expect(occurrencesOf(t.rows, 't1')).toHaveLength(1)
  })

  it('leaves completions older than a week alone', async () => {
    const t = table(meds)
    t.toggle('t1')
    await repairSeries(t.store, [...t.rows.values()], new Date('2026-11-23T12:00:00.000Z'), '2026-11-23')
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
  })

  it('one failing task does not stop the others', async () => {
    const t = table(meds, { ...meds, id: 't2', title: 'Water plants' })
    t.toggle('t1')
    t.toggle('t2')
    const create = t.store.create
    t.store.create = async fields => {
      if (fields.repeatOf === 't1') throw new Error('Throttled')
      return create(fields)
    }
    const result = await repairSeries(t.store, [...t.rows.values()], NEXT_DAY, '2026-11-16')
    expect(occurrencesOf(t.rows, 't1')).toEqual([])
    expect(occurrencesOf(t.rows, 't2')).toHaveLength(1)
    expect(result).toMatchObject({ created: 1, failed: 1 })
  })
})
