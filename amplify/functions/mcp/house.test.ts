import { describe, expect, it } from 'vitest'
import { createHouse, updateHouse, houseAction, listHouse } from './house'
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

  it('schedules a new seasonal job on its default anchor and brings it back there when its due date is cleared', async () => {
    const store = memory()
    const spring = await createHouse(store, { title: 'Clean gutters', area: 'Gutters', who: 'DIY', frequency: 'Spring' }, '2026-11-20', 'Agent')
    const fall = await createHouse(store, { title: 'Drain hoses', area: 'Outside', who: 'DIY', frequency: 'Fall' }, '2026-11-20', 'Agent')
    expect([spring.due, fall.due]).toEqual(['2027-04-01', '2027-10-01'])
    await updateHouse(store, spring.id, { due: '2026-12-05' }, '2026-11-20')
    const cleared = await updateHouse(store, spring.id, { due: null }, '2026-11-20')
    expect(cleared.current).toMatchObject({ due: '2027-04-01', repeat: 'FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=1' })
    const yearly = await createHouse(store, { title: 'Service furnace', area: 'HVAC', who: 'Pro', frequency: 'Yearly' }, '2026-11-20', 'Agent')
    expect(yearly.due).toBeNull()
  })

})
