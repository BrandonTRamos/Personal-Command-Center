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
  it('changes who usually does a job with who, carried to the next occurrence while history keeps its label', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Gutters', area: 'Gutters', who: 'DIY or Pro', frequency: 'Yearly', due: '2026-10-20' }, '2026-10-20', 'Agent')
    await houseAction(store, task.id, 'complete', '2026-10-20', '2026-10-20')
    const current = (await listHouse(store))[0].current!
    const updated = await updateHouse(store, current.id, { who: 'Pro' }, '2026-10-20')
    expect(updated.current).toMatchObject({ id: current.id, maintenanceWho: 'Pro', due: current.due })
    expect(updated.history[0].maintenanceWho).toBe('DIY or Pro')
    await houseAction(store, current.id, 'complete', '2026-10-20', '2026-10-20')
    expect((await listHouse(store))[0].current?.maintenanceWho).toBe('Pro')
  })
  it('refuses a who other than DIY or Pro, and on an archived job', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Roof', area: 'Roof', who: 'Pro', frequency: 'Yearly' }, '2026-10-20', 'Agent')
    for (const who of ['pro', 'Both', '', null, 1]) await expect(updateHouse(store, task.id, { who }, '2026-10-20')).rejects.toThrow(/who must be DIY or Pro/)
    await houseAction(store, task.id, 'archive', undefined, '2026-10-20')
    await expect(updateHouse(store, task.id, { who: 'DIY' }, '2026-10-20')).rejects.toThrow(/Restore/)
    expect((await listHouse(store))[0].current?.maintenanceWho).toBe('Pro')
  })
})
