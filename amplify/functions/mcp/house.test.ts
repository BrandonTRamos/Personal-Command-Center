import { describe, expect, it } from 'vitest'
import { createHouse, updateHouse, houseAction, listHouse, postponeHouse } from './house'
import type { MaintenanceStore } from '../../../src/lib/maintenanceStore'
import type { Task } from '../../../src/data/types'

function memory(): MaintenanceStore {
  const rows = new Map<string, Task>()
  return {
    get: async id => rows.get(id) ?? null,
    list: async () => [...rows.values()],
    create: async task => { if (rows.has(task.id)) throw Error('exists'); const row = { ...task, createdAt: '1', updatedAt: '1' }; rows.set(task.id, row); return row },
    update: async (id, patch, expected) => { const row = rows.get(id)!; if (expected?.updatedAt && row.updatedAt !== expected.updatedAt) throw Error('conflict'); const next = { ...row, ...patch, updatedAt: '2' }; rows.set(id, next); return next },
    remove: async id => { rows.delete(id) },
  }
}

describe('House MCP operations', () => {
  it('creates, edits, completes and retains history with a scheduled successor', async () => {
    const store = memory()
    const created = await createHouse(store, { title: 'Change filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly', due: '2026-10-20', interval: 2 }, '2026-10-20', 'Agent')
    await updateHouse(store, created.id, { notes: 'Use MERV 8', due: '2026-10-22' }, '2026-10-20')
    await houseAction(store, created.id, 'complete', '2026-10-20', '2026-10-20')
    const [group] = await listHouse(store)
    expect(group.history[0]).toMatchObject({ title: 'Change filter', notes: 'Use MERV 8', doneAt: '2026-10-20' })
    expect(group.current).toMatchObject({ due: '2026-12-20', notes: 'Use MERV 8' })
  })
  it('rejects future completion and protects archived jobs', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Roof', area: 'Roof', who: 'Pro', frequency: 'Yearly' }, '2026-10-20', 'Agent')
    await expect(houseAction(store, task.id, 'complete', '2026-10-21', '2026-10-20')).rejects.toThrow(/future/)
    await houseAction(store, task.id, 'archive', undefined, '2026-10-20')
    await expect(updateHouse(store, task.id, { title: 'Other' }, '2026-10-20')).rejects.toThrow(/Restore/)
    expect((await listHouse(store))[0].archived).toBe(true)
  })
  it('rejects a repeated completion using an older occurrence ID', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly' }, '2026-10-20', 'Agent')
    await houseAction(store, task.id, 'complete', '2026-10-20', '2026-10-20')
    await expect(houseAction(store, task.id, 'complete', '2026-10-20', '2026-10-20')).rejects.toThrow(/current occurrence/)
    expect((await listHouse(store))[0].history).toHaveLength(1)
  })

  it('records an initial last-done date and preserves a seasonal anchor on edits', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Inspect', area: 'Roof', who: 'Pro', frequency: 'Spring', anchor: '2027-04-15', last_done: '2026-04-15' }, '2026-10-20', 'Agent')
    expect((await listHouse(store))[0].history[0].doneAt).toBe('2026-04-15')
    await updateHouse(store, task.id, { notes: 'Check flashing' }, '2026-10-20')
    expect((await listHouse(store))[0].current?.repeat).toContain('BYMONTH=4')
    await expect(updateHouse(store, task.id, { last_done: '2026-05-01' }, '2026-10-20')).rejects.toThrow(/history/)
  })

  it('postpones by days or to a later date, leaving the job open', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly', due: '2026-11-20' }, '2026-11-20', 'Agent')
    expect(await postponeHouse(store, job.id, { days: 7 })).toMatchObject({ job: { current: { due: '2026-11-27', done: false }, history: [] }, bookingCleared: false })
    expect(await postponeHouse(store, job.id, { date: '2026-12-15' })).toMatchObject({ job: { current: { due: '2026-12-15' } } })
    await expect(postponeHouse(store, job.id, { date: '2026-12-15' })).rejects.toThrow(/later than/)
  })

  it('takes days or a date, not both and not neither', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly', due: '2026-11-20' }, '2026-11-20', 'Agent')
    await expect(postponeHouse(store, job.id, {})).rejects.toThrow(/days or date/)
    await expect(postponeHouse(store, job.id, { days: 7, date: '2026-12-01' })).rejects.toThrow(/days or date/)
    await expect(postponeHouse(store, job.id, { days: 400 })).rejects.toThrow(/1 to 365/)
    await expect(postponeHouse(store, job.id, { date: '2026-13-01' })).rejects.toThrow(/YYYY-MM-DD/)
    await expect(postponeHouse(store, job.id, { weeks: 1 })).rejects.toThrow(/Unknown field: weeks/)
    expect((await listHouse(store))[0].current?.due).toBe('2026-11-20')
  })

  it('refuses a job with no due date or an archived job, saying what to do', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Roof', area: 'Roof', who: 'Pro', frequency: 'Every few years' }, '2026-11-20', 'Agent')
    await expect(postponeHouse(store, job.id, { days: 7 })).rejects.toThrow(/no due date.*update_house/)
    await updateHouse(store, job.id, { due: '2026-12-01' }, '2026-11-20')
    await houseAction(store, job.id, 'archive', undefined, '2026-11-20')
    await expect(postponeHouse(store, job.id, { days: 7 })).rejects.toThrow(/restore/)
  })
})
