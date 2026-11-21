import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import { maintenanceGroups, maintenanceSeed, maintenanceSuccessor } from './maintenance'
import {
  importMaintenance, saveMaintenance, completeMaintenance, undoMaintenance,
  ensureMaintenanceNext, archiveMaintenance, syncMaintenanceArchive, settleMaintenanceUndo, postponeMaintenance, type MaintenanceStore,
} from './maintenanceStore'

function memory(initial: Task[] = []) {
  const rows = new Map(initial.map(t => [t.id, structuredClone(t)]))
  let tick = 0
  let failId = ''
  let beforeRemove: (() => Promise<void>) | undefined
  let beforeUpdate: ((id: string, patch: Partial<Task>) => Promise<void>) | undefined
  const store: MaintenanceStore = {
    get: async id => structuredClone(rows.get(id) ?? null),
    list: async () => structuredClone([...rows.values()]),
    create: async task => {
      if (task.id === failId) throw new Error('Offline')
      if (rows.has(task.id)) throw new Error('Already exists')
      const timestamp = String(++tick)
      const saved = { ...task, createdAt: timestamp, updatedAt: timestamp }
      rows.set(task.id, saved)
      return structuredClone(saved)
    },
    update: async (id, patch, expected) => {
      const hook = beforeUpdate; beforeUpdate = undefined
      await hook?.(id, patch)
      if (id === failId) throw new Error('Offline')
      const task = rows.get(id)
      if (!task) throw new Error('Not found')
      if (expected && Object.entries(expected).some(([k, v]) => task[k as keyof Task] !== v)) throw new Error('Record changed')
      const saved = { ...task, ...patch, id, updatedAt: String(++tick) }
      rows.set(id, saved)
      return structuredClone(saved)
    },
    remove: async (id, expected) => {
      const hook = beforeRemove; beforeRemove = undefined
      await hook?.()
      const task = rows.get(id)
      if (task && expected && Object.entries(expected).some(([k, v]) => task[k as keyof Task] !== v)) throw new Error('Record changed')
      rows.delete(id)
    },
  }
  return { store, rows, fail: (id: string) => { failId = id }, onRemove: (hook: () => Promise<void>) => { beforeRemove = hook }, onUpdate: (hook: (id: string, patch: Partial<Task>) => Promise<void>) => { beforeUpdate = hook } }
}
const today = '2026-11-08'
const root = () => maintenanceSeed()[0]

describe('maintenance persistence', () => {
  it('retains standalone last-done history and refuses to reopen or repeat it', async () => {
    const { store } = memory([root()])
    await saveMaintenance(store, root().id, { title: root().title, description: '', notes: '', due: '2026-12-01', lastDone: '2026-10-01' }, today)
    const history = maintenanceGroups(await store.list())[0].history[0]
    await expect(undoMaintenance(store, history.id)).rejects.toThrow(/historical/i)
    await ensureMaintenanceNext(store, history.id)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.current?.due).toBe('2026-12-01')
    expect((await store.list()).filter(t => !t.done)).toHaveLength(1)
  })

  it('repairs the successor if another device completes during Undo reconciliation', async () => {
    const m = memory([root()])
    await completeMaintenance(m.store, root().id, today, today)
    await m.store.update(root().id, { done: false, doneAt: undefined })
    m.onRemove(async () => { await completeMaintenance(m.store, root().id, '2026-11-07', today) })
    await settleMaintenanceUndo(m.store, root().id, today)
    const group = maintenanceGroups(await m.store.list())[0]
    expect(group.history[0].doneAt).toBe('2026-11-07')
    expect(group.current).toBeDefined()
    expect((await m.store.get(root().id))?.nextId).toBe(group.current!.id)
  })

  it('reconciles a stale restore projection after another device rearchives', async () => {
    const m = memory([root()])
    await completeMaintenance(m.store, root().id, today, today)
    await archiveMaintenance(m.store, root().id, true)
    await m.store.update(root().id, { maintenanceArchived: false })
    m.onUpdate(async () => { await archiveMaintenance(m.store, root().id, true) })
    await syncMaintenanceArchive(m.store, root().id)
    const group = maintenanceGroups(await m.store.list())[0]
    expect(group.archived).toBe(true)
    expect(group.current?.maintenanceArchived).toBe(true)
  })

  it('rejects a stale Save without changing completed history or creating historical snapshots', async () => {
    const m = memory([root()])
    m.onUpdate(async () => { await completeMaintenance(m.store, root().id, today, today) })
    await expect(saveMaintenance(m.store, root().id, { title: 'Stale edit', description: '', notes: '', due: '2027-04-01', interval: 3, lastDone: '2026-10-01' }, today)).rejects.toThrow(/changed/i)
    const group = maintenanceGroups(await m.store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.history[0].title).toBe(root().title)
    expect(group.current?.due).toBe('2026-12-08')
  })

  it('keeps the first saved completion date when devices submit different dates concurrently', async () => {
    const { store } = memory([root()])
    await Promise.all([completeMaintenance(store, root().id, today, today), completeMaintenance(store, root().id, '2026-11-07', today)])
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history[0].doneAt).toBe(today)
    expect(group.current?.due).toBe('2026-12-08')
  })

  it('does not delete a successor edited between the Undo read and delete', async () => {
    const m = memory([root()])
    await completeMaintenance(m.store, root().id, today, today)
    const next = maintenanceGroups(await m.store.list())[0].current!
    m.onRemove(async () => { await m.store.update(next.id, { notes: 'Edited on another device' }) })
    await expect(undoMaintenance(m.store, root().id)).rejects.toThrow(/changed/i)
    expect((await m.store.get(next.id))?.notes).toBe('Edited on another device')
    expect((await m.store.get(root().id))?.done).toBe(true)
  })
  it('imports concurrently once, retries missing rows, and never resets saved work', async () => {
    const { store } = memory()
    await Promise.all([importMaintenance(store), importMaintenance(store)])
    expect(await store.list()).toHaveLength(27)
    await store.update(root().id, { due: '2026-11-20', notes: 'My own notes' })
    await importMaintenance(store)
    expect(await store.get(root().id)).toMatchObject({ due: '2026-11-20', notes: 'My own notes' })
    const partial = memory()
    partial.fail(maintenanceSeed()[3].id)
    await expect(importMaintenance(partial.store)).rejects.toThrow('Offline')
    partial.fail('')
    await importMaintenance(partial.store)
    expect(await partial.store.list()).toHaveLength(27)
  })

  it('records one completion and one deterministic successor across concurrent retries', async () => {
    const { store } = memory([root()])
    await Promise.all([completeMaintenance(store, root().id, today, today), completeMaintenance(store, root().id, today, today)])
    await ensureMaintenanceNext(store, root().id)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.current).toMatchObject({ due: '2026-12-08', repeatOf: root().id })
    expect(await store.list()).toHaveLength(2)
  })

  it('keeps an unconfigured multi-year job open without inventing a next date', async () => {
    const task = maintenanceSeed().find(t => t.maintenanceFrequency === 'Every few years')!
    const { store } = memory([task])
    await completeMaintenance(store, task.id, today, today)
    expect(maintenanceGroups(await store.list())[0].current).toMatchObject({ due: null, repeat: undefined })
  })

  it('saves a real historical date once, respecting explicit next due and preserving original notes', async () => {
    const { store } = memory([root()])
    const patch = { title: 'Smoke alarms', description: 'Test each unit', notes: 'Upstairs done too', due: '2026-12-01', lastDone: '2026-10-01' }
    await saveMaintenance(store, root().id, patch, today)
    await saveMaintenance(store, root().id, patch, today)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.history[0].doneAt).toBe('2026-10-01')
    expect(group.current).toMatchObject({ due: '2026-12-01', notes: 'Upstairs done too' })
    await expect(saveMaintenance(store, group.history[0].id, patch, today)).rejects.toThrow(/completed/i)
  })

  it('allows undo only while the successor is untouched, without erasing prior history', async () => {
    const { store } = memory([root()])
    await completeMaintenance(store, root().id, today, today)
    const next = maintenanceGroups(await store.list())[0].current!
    await store.update(next.id, { due: '2026-12-20' })
    await expect(undoMaintenance(store, root().id)).rejects.toThrow(/changed/i)
    expect((await store.get(root().id))?.done).toBe(true)
    const fresh = memory([root()])
    await completeMaintenance(fresh.store, root().id, today, today)
    await undoMaintenance(fresh.store, root().id)
    expect(await fresh.store.list()).toHaveLength(1)
    expect((await fresh.store.get(root().id))?.done).toBe(false)
  })

  it('honors archive state during pending creation, stale reconciliation, and restoration', async () => {
    const { store } = memory([root()])
    await store.update(root().id, { done: true, doneAt: today })
    await archiveMaintenance(store, root().id, true)
    await ensureMaintenanceNext(store, root().id)
    expect(maintenanceGroups(await store.list())[0]).toMatchObject({ archived: true, current: { maintenanceArchived: true } })
    await archiveMaintenance(store, root().id, false)
    await syncMaintenanceArchive(store, root().id)
    expect(maintenanceGroups(await store.list())[0]).toMatchObject({ archived: false, current: { maintenanceArchived: false } })
  })

  it('changes the DIY / Pro label on the open occurrence, carries it on and keeps history as it was', async () => {
    const { store } = memory([root()])
    expect(root().maintenanceWho).toBe('DIY')
    await saveMaintenance(store, root().id, { title: root().title, description: '', notes: '', due: '2026-11-08' }, today)
    await completeMaintenance(store, root().id, today, today)
    const first = maintenanceGroups(await store.list())[0].current!
    await saveMaintenance(store, first.id, { title: first.title, description: '', notes: '', due: first.due, who: 'Pro' }, today)
    expect((await store.get(first.id))?.maintenanceWho).toBe('Pro')
    await completeMaintenance(store, first.id, today, today)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.current?.maintenanceWho).toBe('Pro')
    expect(group.history.map(t => t.maintenanceWho)).toEqual(['Pro', 'DIY'])
  })

  it('leaves the label alone when no DIY / Pro choice is given, and refuses any other value', async () => {
    const mixed = { ...root(), maintenanceWho: 'DIY or Pro' }
    const { store } = memory([mixed])
    await saveMaintenance(store, mixed.id, { title: mixed.title, description: '', notes: '', due: '2026-12-01' }, today)
    expect((await store.get(mixed.id))?.maintenanceWho).toBe('DIY or Pro')
    await expect(saveMaintenance(store, mixed.id, { title: mixed.title, description: '', notes: '', due: null, who: 'Both' as 'DIY' }, today)).rejects.toThrow(/DIY or Pro/)
    expect((await store.get(mixed.id))?.maintenanceWho).toBe('DIY or Pro')
  })

  it('refuses to change an archived job until it is restored', async () => {
    const { store } = memory([root()])
    await archiveMaintenance(store, root().id, true)
    await expect(saveMaintenance(store, root().id, { title: root().title, description: '', notes: '', due: null, who: 'Pro' }, today)).rejects.toThrow(/Restore/)
    expect((await store.get(root().id))?.maintenanceWho).toBe('DIY')
    await archiveMaintenance(store, root().id, false)
    await saveMaintenance(store, root().id, { title: root().title, description: '', notes: '', due: null, who: 'Pro' }, today)
    expect((await store.get(root().id))?.maintenanceWho).toBe('Pro')
  })

  it('surfaces successor failures and retries without duplicating the saved completion', async () => {
    const m = memory([root()])
    m.fail(maintenanceSuccessor(root(), today).id)
    await expect(completeMaintenance(m.store, root().id, today, today)).rejects.toThrow(/Offline/)
    expect((await m.store.get(root().id))?.done).toBe(true)
    m.fail('')
    await ensureMaintenanceNext(m.store, root().id)
    expect(maintenanceGroups(await m.store.list())[0].history).toHaveLength(1)
    await expect(completeMaintenance(m.store, root().id, '2027-01-01', today)).rejects.toThrow(/future/i)
  })
})

describe('postponing a job', () => {
  const scheduled = async (due: string, task = root()) => {
    const m = memory([task])
    await saveMaintenance(m.store, task.id, { title: task.title, description: task.description ?? '', notes: task.notes ?? '', due }, today)
    return m
  }

  it('moves the open occurrence later by a number of days without recording it as done', async () => {
    const m = await scheduled('2026-11-20')
    await postponeMaintenance(m.store, root().id, { days: 7 })
    const group = maintenanceGroups(await m.store.list())[0]
    expect(group.current).toMatchObject({ id: root().id, due: '2026-11-27', done: false })
    expect(group.history).toHaveLength(0)
  })
  it('moves it to a picked later date and refuses one that is not later', async () => {
    const m = await scheduled('2026-11-20')
    await expect(postponeMaintenance(m.store, root().id, { date: '2026-11-20' })).rejects.toThrow(/later than Nov 20, 2026/)
    await expect(postponeMaintenance(m.store, root().id, { date: '2026-11-19' })).rejects.toThrow(/later than/)
    await postponeMaintenance(m.store, root().id, { date: '2026-12-05' })
    expect((await m.store.get(root().id))?.due).toBe('2026-12-05')
  })
  it('refuses a job with no due date, an archived job and a completed entry, saying what to do', async () => {
    const unscheduled = memory([root()])
    await expect(postponeMaintenance(unscheduled.store, root().id, { days: 7 })).rejects.toThrow(/no due date.*edit/i)
    const m = await scheduled('2026-11-20')
    await archiveMaintenance(m.store, root().id, true)
    await expect(postponeMaintenance(m.store, root().id, { days: 7 })).rejects.toThrow(/Restore/)
    await archiveMaintenance(m.store, root().id, false)
    await completeMaintenance(m.store, root().id, today, today)
    await expect(postponeMaintenance(m.store, root().id, { days: 7 })).rejects.toThrow(/completed/i)
    expect((await m.store.get(root().id))?.due).toBe('2026-11-20')
  })

  it('accepts 1 to 365 whole days', async () => {
    const m = await scheduled('2026-11-20')
    for (const days of [0, 366, 1.5, -1]) await expect(postponeMaintenance(m.store, root().id, { days })).rejects.toThrow(/1 to 365/)
    await postponeMaintenance(m.store, root().id, { days: 365 })
    expect((await m.store.get(root().id))?.due).toBe('2027-11-20')
  })
  it('keeps a seasonal anchor: once completed, the next occurrence falls on the anchor date', async () => {
    const spring = maintenanceSeed().find(t => t.maintenanceFrequency === 'Spring')!
    const m = memory([spring])
    await saveMaintenance(m.store, spring.id, { title: spring.title, description: '', notes: '', due: '2027-04-15', anchor: '2027-04-15' }, today)
    const repeat = (await m.store.get(spring.id))?.repeat
    await postponeMaintenance(m.store, spring.id, { days: 14 })
    expect(await m.store.get(spring.id)).toMatchObject({ due: '2027-04-29', repeat })
    await completeMaintenance(m.store, spring.id, '2027-04-29', '2027-04-29')
    expect(maintenanceGroups(await m.store.list())[0].current?.due).toBe('2028-04-15')
  })
})
