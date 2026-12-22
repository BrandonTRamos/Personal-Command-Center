import { describe, expect, it } from 'vitest'
import type { Task, Vendor, Waiting } from '../data/types'
import {
  jobsUsingVendor,
  maintenanceGroups,
  maintenanceSections,
  maintenanceSuccessor,
  regularTasks,
} from './maintenance'
import { maintenanceSeed } from './maintenanceSeed'
import { tasksOn } from './dayView'
import {
  importMaintenance,
  saveMaintenance,
  completeMaintenance,
  undoMaintenance,
  ensureMaintenanceNext,
  archiveMaintenance,
  syncMaintenanceArchive,
  settleMaintenanceUndo,
  postponeMaintenance,
  setUsualVendor,
  clearVendorLinks,
  removeVendor,
  recordMaintenanceService,
  bookMaintenance,
  setMaintenanceWaiting,
  applyBookings,
  maintenanceActions,
  waitAsJob,
  type MaintenanceStore,
} from './maintenanceStore'
import { memoryMaintenanceStore as memory } from '../test/memoryMaintenanceStore'

const today = '2026-11-08'
const root = () => maintenanceSeed(today)[0]

describe('maintenance persistence', () => {
  it('keeps tags through completion and edits only the current job, including clearing the last tag', async () => {
    const { store } = memory([root()])
    const patch = { title: root().title, description: '', notes: '', due: today }
    await saveMaintenance(
      store,
      root().id,
      { ...patch, tags: ['  Air   quality ', 'Outside', '', 'air quality'] },
      today,
    )
    await saveMaintenance(store, root().id, patch, today) // A caller that does not edit tags.
    await completeMaintenance(store, root().id, today, today)
    const job = async () => maintenanceGroups(await store.list())[0]
    const next = (await job()).current!
    expect(next).toMatchObject({
      maintenanceTags: ['Air quality', 'Outside'],
      maintenanceArea: root().maintenanceArea,
      maintenanceWho: root().maintenanceWho,
      due: '2026-12-08',
    })
    await saveMaintenance(store, next.id, { ...patch, tags: ['Outside'] }, today)
    expect((await job()).current?.maintenanceTags).toEqual(['Outside'])
    await saveMaintenance(store, next.id, { ...patch, tags: [] }, today)
    await completeMaintenance(store, next.id, today, today)
    expect((await job()).current?.maintenanceTags).toEqual([])
    expect((await store.get(root().id))?.maintenanceTags).toEqual(['Air quality', 'Outside'])
  })

  it('records the tags saved with Last done and keeps them when the current job changes', async () => {
    const { store } = memory([root()])
    const patch = { title: root().title, description: '', notes: '', due: today }
    await saveMaintenance(store, root().id, { ...patch, lastDone: '2026-10-01', tags: [' Indoor ', 'Annual'] }, today)
    await saveMaintenance(store, root().id, { ...patch, tags: ['Annual'] }, today)
    const [job] = maintenanceGroups(await store.list())
    expect(job.current?.maintenanceTags).toEqual(['Annual'])
    expect(job.history[0]).toMatchObject({ doneAt: '2026-10-01', maintenanceTags: ['Indoor', 'Annual'] })
  })

  it('copies tags even when the successor has no repeat interval', () => {
    const job = { ...root(), repeat: undefined, maintenanceTags: ['Seasonal'] }
    expect(maintenanceSuccessor(job, today)).toMatchObject({ due: null, maintenanceTags: ['Seasonal'] })
  })

  it("a last-done entry records the visit alone: none of the open occurrence's booking, waiting or service details", async () => {
    const open = {
      ...root(),
      bookingState: 'to_book' as const,
      booker: 'agent' as const,
      bookingVendorId: 'v1',
      bookingBy: 'House agent',
      bookingAt: '2026-11-07T15:00:00.000Z',
      waitingSince: '2026-11-07T15:00:00.000Z',
      waitingOn: 'Lawn Doctor',
      followUp: '2026-11-10',
      serviceBy: 'Lawn Doctor',
      serviceCost: 80,
    }
    const { store } = memory([open])
    await saveMaintenance(
      store,
      open.id,
      { title: open.title, description: '', notes: '', due: '2026-12-01', lastDone: '2026-10-01' },
      today,
    )
    const [entry] = maintenanceGroups(await store.list())[0].history
    expect([entry.bookingState, entry.booker, entry.bookingVendorId, entry.bookingBy, entry.bookingAt]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect([entry.waitingSince, entry.waitingOn, entry.followUp, entry.serviceBy, entry.serviceCost]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect(maintenanceGroups(await store.list())[0].current).toMatchObject({
      bookingState: 'to_book',
      waitingOn: 'Lawn Doctor',
    })
  })

  it('retains standalone last-done history and refuses to reopen or repeat it', async () => {
    const { store } = memory([root()])
    await saveMaintenance(
      store,
      root().id,
      { title: root().title, description: '', notes: '', due: '2026-12-01', lastDone: '2026-10-01' },
      today,
    )
    const history = maintenanceGroups(await store.list())[0].history[0]
    await expect(undoMaintenance(store, history.id)).rejects.toThrow(/historical/i)
    await ensureMaintenanceNext(store, history.id)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.current?.due).toBe('2026-12-01')
    expect((await store.list()).filter((t) => !t.done)).toHaveLength(1)
  })

  it('repairs the successor if another device completes during Undo reconciliation', async () => {
    const m = memory([root()])
    await completeMaintenance(m.store, root().id, today, today)
    await m.store.update(root().id, { done: false, doneAt: undefined })
    m.onRemove(async () => {
      await completeMaintenance(m.store, root().id, '2026-11-07', today)
    })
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
    m.onUpdate(async () => {
      await archiveMaintenance(m.store, root().id, true)
    })
    await syncMaintenanceArchive(m.store, root().id)
    const group = maintenanceGroups(await m.store.list())[0]
    expect(group.archived).toBe(true)
    expect(group.current?.maintenanceArchived).toBe(true)
  })

  it('rejects a stale Save without changing completed history or creating historical snapshots', async () => {
    const m = memory([root()])
    m.onUpdate(async () => {
      await completeMaintenance(m.store, root().id, today, today)
    })
    await expect(
      saveMaintenance(
        m.store,
        root().id,
        { title: 'Stale edit', description: '', notes: '', due: '2027-04-01', interval: 3, lastDone: '2026-10-01' },
        today,
      ),
    ).rejects.toThrow(/changed/i)
    const group = maintenanceGroups(await m.store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.history[0].title).toBe(root().title)
    expect(group.current?.due).toBe('2026-12-08')
  })

  it('keeps the first saved completion date when devices submit different dates concurrently', async () => {
    const { store } = memory([root()])
    await Promise.all([
      completeMaintenance(store, root().id, today, today),
      completeMaintenance(store, root().id, '2026-11-07', today),
    ])
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history[0].doneAt).toBe(today)
    expect(group.current?.due).toBe('2026-12-08')
  })

  it('does not delete a successor edited between the Undo read and delete', async () => {
    const m = memory([root()])
    await completeMaintenance(m.store, root().id, today, today)
    const next = maintenanceGroups(await m.store.list())[0].current!
    m.onRemove(async () => {
      await m.store.update(next.id, { notes: 'Edited on another device' })
    })
    await expect(undoMaintenance(m.store, root().id)).rejects.toThrow(/changed/i)
    expect((await m.store.get(next.id))?.notes).toBe('Edited on another device')
    expect((await m.store.get(root().id))?.done).toBe(true)
  })
  it('imports concurrently once, retries missing rows, and never resets saved work', async () => {
    const { store } = memory()
    await Promise.all([importMaintenance(store, today), importMaintenance(store, today)])
    expect(await store.list()).toHaveLength(27)
    await store.update(root().id, { due: '2026-11-20', notes: 'My own notes' })
    await importMaintenance(store, today)
    expect(await store.get(root().id)).toMatchObject({ due: '2026-11-20', notes: 'My own notes' })
    const partial = memory()
    partial.fail(maintenanceSeed(today)[3].id)
    await expect(importMaintenance(partial.store, today)).rejects.toThrow('Offline')
    partial.fail('')
    await importMaintenance(partial.store, today)
    expect(await partial.store.list()).toHaveLength(27)
  })

  it('records one completion and one deterministic successor across concurrent retries', async () => {
    const { store } = memory([root()])
    await Promise.all([
      completeMaintenance(store, root().id, today, today),
      completeMaintenance(store, root().id, today, today),
    ])
    await ensureMaintenanceNext(store, root().id)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.history).toHaveLength(1)
    expect(group.current).toMatchObject({ due: '2026-12-08', repeatOf: root().id })
    expect(await store.list()).toHaveLength(2)
  })

  it('keeps an unconfigured multi-year job open without inventing a next date', async () => {
    const task = maintenanceSeed(today).find((t) => t.maintenanceFrequency === 'Every few years')!
    const { store } = memory([task])
    await completeMaintenance(store, task.id, today, today)
    expect(maintenanceGroups(await store.list())[0].current).toMatchObject({ due: null, repeat: undefined })
  })

  it('saves a real historical date once, respecting explicit next due and preserving original notes', async () => {
    const { store } = memory([root()])
    const patch = {
      title: 'Smoke alarms',
      description: 'Test each unit',
      notes: 'Upstairs done too',
      due: '2026-12-01',
      lastDone: '2026-10-01',
    }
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
    expect(maintenanceGroups(await store.list())[0]).toMatchObject({
      archived: true,
      current: { maintenanceArchived: true },
    })
    await archiveMaintenance(store, root().id, false)
    await syncMaintenanceArchive(store, root().id)
    expect(maintenanceGroups(await store.list())[0]).toMatchObject({
      archived: false,
      current: { maintenanceArchived: false },
    })
  })

  it('changes the DIY / Pro label on the open occurrence, carries it on and keeps history as it was', async () => {
    const { store } = memory([root()])
    expect(root().maintenanceWho).toBe('DIY')
    await saveMaintenance(
      store,
      root().id,
      { title: root().title, description: '', notes: '', due: '2026-11-08' },
      today,
    )
    await completeMaintenance(store, root().id, today, today)
    const first = maintenanceGroups(await store.list())[0].current!
    await saveMaintenance(
      store,
      first.id,
      { title: first.title, description: '', notes: '', due: first.due, who: 'Pro' },
      today,
    )
    expect((await store.get(first.id))?.maintenanceWho).toBe('Pro')
    await completeMaintenance(store, first.id, today, today)
    const group = maintenanceGroups(await store.list())[0]
    expect(group.current?.maintenanceWho).toBe('Pro')
    expect(group.history.map((t) => t.maintenanceWho)).toEqual(['Pro', 'DIY'])
  })

  it('leaves the label alone when no DIY / Pro choice is given, and refuses any other value', async () => {
    const mixed = { ...root(), maintenanceWho: 'DIY or Pro' }
    const { store } = memory([mixed])
    await saveMaintenance(store, mixed.id, { title: mixed.title, description: '', notes: '', due: '2026-12-01' }, today)
    expect((await store.get(mixed.id))?.maintenanceWho).toBe('DIY or Pro')
    await expect(
      saveMaintenance(
        store,
        mixed.id,
        { title: mixed.title, description: '', notes: '', due: null, who: 'Both' as 'DIY' },
        today,
      ),
    ).rejects.toThrow(/DIY or Pro/)
    expect((await store.get(mixed.id))?.maintenanceWho).toBe('DIY or Pro')
  })

  it('refuses to change an archived job until it is restored', async () => {
    const { store } = memory([root()])
    await archiveMaintenance(store, root().id, true)
    await expect(
      saveMaintenance(
        store,
        root().id,
        { title: root().title, description: '', notes: '', due: null, who: 'Pro' },
        today,
      ),
    ).rejects.toThrow(/Restore/)
    expect((await store.get(root().id))?.maintenanceWho).toBe('DIY')
    await archiveMaintenance(store, root().id, false)
    await saveMaintenance(
      store,
      root().id,
      { title: root().title, description: '', notes: '', due: null, who: 'Pro' },
      today,
    )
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

describe('default seasonal anchors', () => {
  const day = '2026-11-20'
  // The checklist as it was imported before default anchors: every date blank.
  const undatedImport = () =>
    maintenanceSeed(day).map((t) => ({
      ...t,
      due: null,
      repeat: t.maintenanceFrequency === 'Spring' || t.maintenanceFrequency === 'Fall' ? undefined : t.repeat,
    }))

  it('brings a seasonal job saved with its due date cleared back to its next anchor', async () => {
    const spring = undatedImport().find((t) => t.maintenanceFrequency === 'Spring')!
    const m = memory([
      { ...spring, repeat: 'FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=1', repeatFrom: 'due', due: '2026-12-15' },
    ])
    await saveMaintenance(m.store, spring.id, { title: spring.title, description: '', notes: '', due: null }, day)
    expect((await m.store.get(spring.id))?.due).toBe('2027-04-01')
    expect(maintenanceSections(await m.store.list(), day).needsScheduling).toHaveLength(0)
  })

  it('schedules the next occurrence of a default-anchored job on the same anchor the following year', async () => {
    const fall = maintenanceSeed(day).find((t) => t.maintenanceFrequency === 'Fall')!
    const m = memory([fall])
    await completeMaintenance(m.store, fall.id, day, day)
    expect(maintenanceGroups(await m.store.list())[0].current?.due).toBe('2028-10-01')
  })
})

describe('postponing a job', () => {
  const scheduled = async (due: string, task = root()) => {
    const m = memory([task])
    await saveMaintenance(
      m.store,
      task.id,
      { title: task.title, description: task.description ?? '', notes: task.notes ?? '', due },
      today,
    )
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
    await expect(postponeMaintenance(m.store, root().id, { date: '2026-11-20' })).rejects.toThrow(
      /later than Nov 20, 2026/,
    )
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
    for (const days of [0, 366, 1.5, -1])
      await expect(postponeMaintenance(m.store, root().id, { days })).rejects.toThrow(/1 to 365/)
    await postponeMaintenance(m.store, root().id, { days: 365 })
    expect((await m.store.get(root().id))?.due).toBe('2027-11-20')
  })
  it('keeps a seasonal anchor: once completed, the next occurrence falls on the anchor date', async () => {
    const spring = maintenanceSeed(today).find((t) => t.maintenanceFrequency === 'Spring')!
    const m = memory([spring])
    await saveMaintenance(
      m.store,
      spring.id,
      { title: spring.title, description: '', notes: '', due: '2027-04-15', anchor: '2027-04-15' },
      today,
    )
    const repeat = (await m.store.get(spring.id))?.repeat
    await postponeMaintenance(m.store, spring.id, { days: 14 })
    expect(await m.store.get(spring.id)).toMatchObject({ due: '2027-04-29', repeat })
    await completeMaintenance(m.store, spring.id, '2027-04-29', '2027-04-29')
    expect(maintenanceGroups(await m.store.list())[0].current?.due).toBe('2028-04-15')
  })
})

describe('a seasonal job done before its Anchor day', () => {
  const fall = () => maintenanceSeed(today).find((t) => t.maintenanceFrequency === 'Fall')!
  const spring = () => maintenanceSeed(today).find((t) => t.maintenanceFrequency === 'Spring')!
  const now = new Date('2026-11-08T14:00:00Z')

  it("booked for before the Anchor and completed on the appointment day: the app and the server both make next year's, once", async () => {
    const app = memory([fall()])
    const server = memory([fall()])
    for (const m of [app, server])
      await bookMaintenance(m.store, fall().id, { state: 'booked', date: '2027-09-20', time: '09:00' }, today, { now })
    await completeMaintenance(app.store, fall().id, '2027-09-20', '2027-09-20')
    // The server's reconciliation, as when the app's own step never ran.
    await server.store.update(fall().id, { done: true, doneAt: '2027-09-20' })
    await ensureMaintenanceNext(server.store, fall().id)
    const [a, b] = [
      maintenanceGroups(await app.store.list())[0].current!,
      maintenanceGroups(await server.store.list())[0].current!,
    ]
    expect([a.due, a.repeat]).toEqual(['2028-10-01', fall().repeat])
    expect([b.id, b.due]).toEqual([a.id, a.due])
    expect((await app.store.list()).filter((t) => !t.done)).toHaveLength(1)
  })

  it("edited to before the Anchor in the job sheet and completed a few days late: next year's Anchor", async () => {
    const m = memory([spring()])
    await saveMaintenance(
      m.store,
      spring().id,
      { title: spring().title, description: '', notes: '', due: '2027-03-20' },
      today,
    )
    const repeat = (await m.store.get(spring().id))?.repeat
    await completeMaintenance(m.store, spring().id, '2027-03-22', '2027-03-22')
    expect(maintenanceGroups(await m.store.list())[0].current).toMatchObject({ due: '2028-04-01', repeat })
  })
})

describe("a job's usual vendor", () => {
  const seed = maintenanceSeed(today)
  const monthly = seed.find((t) => t.maintenanceFrequency === 'Monthly')!
  const fewYears = seed.find((t) => t.maintenanceFrequency === 'Every few years')!
  const save = (
    store: MaintenanceStore,
    task: Task,
    usualVendorId: string | null | undefined,
    due: string | null = '2026-11-20',
  ) =>
    saveMaintenance(
      store,
      task.id,
      { title: task.title, description: '', notes: '', due, ...(usualVendorId === undefined ? {} : { usualVendorId }) },
      today,
    )

  it('is saved with the job sheet, cleared with none, and left alone when not given', async () => {
    const { store } = memory([monthly])
    await save(store, monthly, 'v1')
    expect((await store.get(monthly.id))?.usualVendorId).toBe('v1')
    await save(store, monthly, undefined)
    expect((await store.get(monthly.id))?.usualVendorId).toBe('v1')
    await save(store, monthly, null)
    expect((await store.get(monthly.id))?.usualVendorId).toBeUndefined()
  })

  it('carries to the next occurrence, with a repeat rule and without one', async () => {
    const { store } = memory([monthly, fewYears])
    await save(store, monthly, 'v1')
    await save(store, fewYears, 'v2', null)
    await completeMaintenance(store, monthly.id, today, today)
    await completeMaintenance(store, fewYears.id, today, today)
    const groups = maintenanceGroups(await store.list())
    const next = (id: string) => groups.find((g) => g.id === id)!.current!
    expect(next(monthly.id)).toMatchObject({ repeatOf: monthly.id, usualVendorId: 'v1', done: false })
    expect(next(fewYears.id)).toMatchObject({ repeatOf: fewYears.id, usualVendorId: 'v2', due: null })
  })

  it('can be set or cleared by job id or occurrence id, one vendor per job', async () => {
    const { store } = memory([monthly])
    await save(store, monthly, 'v1')
    await completeMaintenance(store, monthly.id, today, today)
    await setUsualVendor(store, monthly.id, 'v2')
    const group = maintenanceGroups(await store.list())[0]
    expect(group.current?.usualVendorId).toBe('v2')
    expect(group.history[0].usualVendorId).toBe('v1')
    await setUsualVendor(store, group.current!.id, null)
    expect((await store.get(group.current!.id))?.usualVendorId).toBeUndefined()
  })

  it("can't be changed on an archived job until it is restored", async () => {
    const { store } = memory([monthly])
    await save(store, monthly, 'v1')
    await archiveMaintenance(store, monthly.id, true)
    await expect(save(store, monthly, 'v2')).rejects.toThrow(/Restore/)
    await expect(setUsualVendor(store, monthly.id, 'v2')).rejects.toThrow(/Restore/)
    expect((await store.get(monthly.id))?.usualVendorId).toBe('v1')
    await archiveMaintenance(store, monthly.id, false)
    await setUsualVendor(store, monthly.id, 'v2')
    expect((await store.get(monthly.id))?.usualVendorId).toBe('v2')
  })

  it('lists the jobs that use a vendor, from their open occurrences', async () => {
    const { store } = memory([monthly, fewYears])
    await save(store, monthly, 'v1')
    await save(store, fewYears, 'v2', null)
    await completeMaintenance(store, fewYears.id, today, today)
    await setUsualVendor(store, fewYears.id, 'v1')
    const groups = maintenanceGroups(await store.list())
    expect(
      jobsUsingVendor(groups, 'v1')
        .map((g) => g.id)
        .sort(),
    ).toEqual([monthly.id, fewYears.id].sort())
    expect(jobsUsingVendor(groups, 'v2')).toEqual([])
  })

  it('removing a vendor deletes it, then leaves its jobs with no usual vendor and history as it was', async () => {
    const { store } = memory([monthly, fewYears])
    await save(store, monthly, 'v1')
    await save(store, fewYears, 'v2', null)
    await completeMaintenance(store, monthly.id, today, today)
    await archiveMaintenance(store, fewYears.id, true)
    await setUsualVendor(
      store,
      maintenanceGroups(await store.list()).find((g) => g.id === monthly.id)!.current!.id,
      'v2',
    )
    const deleted: string[] = []
    const result = await removeVendor(store, 'v2', async (id) => {
      deleted.push(id)
    })
    expect(deleted).toEqual(['v2'])
    expect(result).toEqual({ cleared: 2, failed: 0 })
    const groups = maintenanceGroups(await store.list())
    expect(jobsUsingVendor(groups, 'v2')).toEqual([])
    // Completed occurrences keep the link they had: history never changes.
    expect(groups.find((g) => g.id === monthly.id)!.history[0].usualVendorId).toBe('v1')
  })

  it('clears nothing when deleting the vendor fails', async () => {
    const { store } = memory([monthly])
    await save(store, monthly, 'v1')
    await expect(
      removeVendor(store, 'v1', async () => {
        throw new Error('Offline')
      }),
    ).rejects.toThrow('Offline')
    expect(await removeVendor(store, 'v1', async () => false)).toBeNull()
    expect((await store.get(monthly.id))?.usualVendorId).toBe('v1')
  })

  it('clearing keeps an edit saved since its read, and keeps going past a failed row', async () => {
    const m = memory([monthly, fewYears])
    await save(m.store, monthly, 'v1')
    await save(m.store, fewYears, 'v1', null)
    // Another device changes the first job's notes while the clear is between its read and write: the vendor still goes.
    m.onUpdate(async (id) => {
      if (id === monthly.id) m.rows.set(id, { ...m.rows.get(id)!, notes: 'Edited', updatedAt: 'edited' })
    })
    m.fail(fewYears.id)
    expect(await clearVendorLinks(m.store, 'v1')).toEqual({ cleared: 1, failed: 1 })
    expect(await m.store.get(monthly.id)).toMatchObject({ notes: 'Edited', usualVendorId: undefined })
    expect((await m.store.get(fewYears.id))?.usualVendorId).toBe('v1')
  })
})

describe('service details', () => {
  const seed = maintenanceSeed(today)
  const monthly = seed.find((t) => t.maintenanceFrequency === 'Monthly' && t.maintenanceWho === 'DIY')!
  const pro = seed.find((t) => t.maintenanceWho === 'Pro')!
  const acme: Vendor = { id: 'v1', name: 'Acme Heating' }
  const vendors = [acme, { id: 'v2', name: 'Lawn Doctor' }]
  const completed = async (store: MaintenanceStore, id: string) =>
    maintenanceGroups(await store.list()).find((g) => g.id === id)!.history[0]

  it('are recorded on the completed occurrence in the same write as the completion', async () => {
    const m = memory([monthly])
    const writes: Partial<Task>[] = []
    m.onUpdate(async (_, patch) => {
      writes.push(patch)
    })
    await completeMaintenance(m.store, monthly.id, today, today, {
      details: { who: { vendorId: 'v1' }, cost: 120.5, notes: 'Replaced the igniter.' },
      vendors,
    })
    expect(writes[0]).toMatchObject({
      done: true,
      serviceBy: 'Acme Heating',
      serviceVendorId: 'v1',
      serviceCost: 120.5,
      serviceNotes: 'Replaced the igniter.',
    })
    expect(await completed(m.store, monthly.id)).toMatchObject({
      done: true,
      doneAt: today,
      serviceBy: 'Acme Heating',
      serviceCost: 120.5,
    })
  })
  it('default who did it to the usual vendor for a Pro job and to Brandon for a DIY one, and accept a typed name', async () => {
    const m = memory([
      { ...pro, usualVendorId: 'v1' },
      { ...monthly, usualVendorId: 'v1' },
    ])
    await completeMaintenance(m.store, pro.id, today, today, { vendors })
    await completeMaintenance(m.store, monthly.id, today, today, { vendors })
    expect(await completed(m.store, pro.id)).toMatchObject({ serviceBy: 'Acme Heating', serviceVendorId: 'v1' })
    expect(await completed(m.store, monthly.id)).toMatchObject({ serviceBy: undefined, serviceVendorId: undefined })
    const typed = memory([{ ...pro, usualVendorId: 'v1' }])
    await completeMaintenance(typed.store, pro.id, today, today, {
      details: { who: { name: '  Joe from next door ' } },
      vendors,
    })
    expect(await completed(typed.store, pro.id)).toMatchObject({
      serviceBy: 'Joe from next door',
      serviceVendorId: undefined,
    })
  })

  it('count a mixed imported label as not Pro, and a usual vendor no longer in the list as nobody', async () => {
    const mixed = seed.find((t) => t.maintenanceWho === 'DIY or Pro')!
    const m = memory([
      { ...mixed, usualVendorId: 'v1' },
      { ...pro, usualVendorId: 'gone' },
    ])
    await completeMaintenance(m.store, mixed.id, today, today, { vendors })
    await completeMaintenance(m.store, pro.id, today, today, { vendors })
    expect((await completed(m.store, mixed.id)).serviceBy).toBeUndefined()
    expect((await completed(m.store, pro.id)).serviceBy).toBeUndefined()
  })
  it('never pass to the next occurrence, with a repeat rule or without one', async () => {
    const fewYears = seed.find((t) => t.maintenanceFrequency === 'Every few years')!
    const m = memory([monthly, fewYears])
    const details = { who: { vendorId: 'v1' }, cost: 80, notes: 'Done.' }
    await completeMaintenance(m.store, monthly.id, today, today, { details, vendors })
    await completeMaintenance(m.store, fewYears.id, today, today, { details, vendors })
    for (const id of [monthly.id, fewYears.id]) {
      const next = maintenanceGroups(await m.store.list()).find((g) => g.id === id)!.current!
      expect(next.repeatOf).toBe(id)
      expect(next).toMatchObject({
        serviceBy: undefined,
        serviceVendorId: undefined,
        serviceCost: undefined,
        serviceNotes: undefined,
      })
    }
  })
  it('can be added and changed later on a quick completion, changing only the fields given', async () => {
    const m = memory([monthly])
    await completeMaintenance(m.store, monthly.id, today, today) // a swipe on Today: no details
    const entry = await completed(m.store, monthly.id)
    const nextBefore = maintenanceGroups(await m.store.list())[0].current!
    await recordMaintenanceService(m.store, entry.id, { who: { vendorId: 'v2' }, cost: 45 }, vendors)
    await recordMaintenanceService(m.store, entry.id, { notes: 'Bill came a week later.' }, vendors)
    expect(await m.store.get(entry.id)).toMatchObject({
      done: true,
      doneAt: today,
      title: entry.title,
      description: entry.description,
      serviceBy: 'Lawn Doctor',
      serviceVendorId: 'v2',
      serviceCost: 45,
      serviceNotes: 'Bill came a week later.',
    })
    await recordMaintenanceService(m.store, entry.id, { who: null, cost: null }, vendors)
    expect(await m.store.get(entry.id)).toMatchObject({
      serviceBy: undefined,
      serviceVendorId: undefined,
      serviceCost: undefined,
      serviceNotes: 'Bill came a week later.',
    })
    // The open occurrence and when the job is next due are untouched.
    expect(maintenanceGroups(await m.store.list())[0].current).toEqual(nextBefore)
  })

  it('can be recorded on an initial last-done entry, but never on an open occurrence', async () => {
    const m = memory([monthly])
    await saveMaintenance(
      m.store,
      monthly.id,
      { title: monthly.title, description: '', notes: '', due: null, lastDone: '2026-10-01' },
      today,
    )
    const [group] = maintenanceGroups(await m.store.list())
    const dueBefore = group.current!.due
    await recordMaintenanceService(m.store, group.history[0].id, { cost: 19.99 }, vendors)
    expect((await m.store.get(group.history[0].id))?.serviceCost).toBe(19.99)
    await expect(recordMaintenanceService(m.store, group.current!.id, { cost: 10 }, vendors)).rejects.toThrow(
      /Mark the job done first/,
    )
    expect((await m.store.get(group.current!.id))?.due).toBe(dueBefore)
    await expect(recordMaintenanceService(m.store, 'nope', { cost: 10 }, vendors)).rejects.toThrow(
      /no longer available/,
    )
  })

  it('never overwrite a change saved since they were read', async () => {
    const m = memory([monthly])
    await completeMaintenance(m.store, monthly.id, today, today)
    const entry = await completed(m.store, monthly.id)
    m.onUpdate(async (id) => {
      m.rows.set(id, { ...m.rows.get(id)!, serviceCost: 99, updatedAt: 'elsewhere' })
    })
    await expect(recordMaintenanceService(m.store, entry.id, { notes: 'Mine' }, vendors)).rejects.toThrow()
    const after = await m.store.get(entry.id)
    expect(after?.serviceCost).toBe(99)
    expect(after?.serviceNotes).toBeUndefined()
  })
  it('that break the rules refuse the completion and leave the job open', async () => {
    const m = memory([monthly])
    await expect(
      completeMaintenance(m.store, monthly.id, today, today, { details: { cost: -5 }, vendors }),
    ).rejects.toThrow(/negative/)
    await expect(
      completeMaintenance(m.store, monthly.id, today, today, { details: { notes: 'x'.repeat(5001) }, vendors }),
    ).rejects.toThrow(/5000/)
    expect((await m.store.get(monthly.id))?.done).toBe(false)
    expect(await m.store.list()).toHaveLength(1)
  })

  it('keep the vendor’s name after the vendor is removed', async () => {
    const m = memory([{ ...pro, usualVendorId: 'v1' }])
    await completeMaintenance(m.store, pro.id, today, today, { vendors })
    await removeVendor(m.store, 'v1', async () => {})
    expect(await completed(m.store, pro.id)).toMatchObject({ serviceBy: 'Acme Heating' })
    expect(maintenanceGroups(await m.store.list())[0].current?.usualVendorId).toBeUndefined()
  })

  it('don’t stop a completion being undone', async () => {
    const m = memory([monthly])
    await completeMaintenance(m.store, monthly.id, today, today, {
      details: { who: { vendorId: 'v1' }, cost: 30 },
      vendors,
    })
    await undoMaintenance(m.store, monthly.id)
    const [group] = maintenanceGroups(await m.store.list())
    expect(group.history).toEqual([])
    expect(group.current).toMatchObject({ id: monthly.id, done: false })
    // Completing again records what's given this time.
    await completeMaintenance(m.store, monthly.id, today, today, { details: { who: null, cost: 35 }, vendors })
    expect(await completed(m.store, monthly.id)).toMatchObject({ serviceBy: undefined, serviceCost: 35 })
  })
})

describe('booking a job', () => {
  const seed = maintenanceSeed(today)
  const diy = seed.find((t) => t.maintenanceFrequency === 'Monthly' && t.maintenanceWho === 'DIY')!
  const pro = seed.find((t) => t.maintenanceWho === 'Pro')!
  const vendors: Vendor[] = [
    { id: 'v1', name: 'Acme Heating' },
    { id: 'v2', name: 'Lawn Doctor' },
  ]
  const now = new Date('2026-11-08T14:00:00Z')
  const current = async (store: MaintenanceStore, id: string) =>
    maintenanceGroups(await store.list()).find((g) => g.id === id)!.current!

  it('marks a DIY job and a Pro job To book with a Booker and a Vendor, leaving the due date alone', async () => {
    const m = memory([
      { ...diy, due: '2026-11-20' },
      { ...pro, due: '2026-11-03', usualVendorId: 'v1' },
    ])
    await bookMaintenance(m.store, diy.id, { state: 'to_book', booker: 'agent', vendorId: 'v2' }, today, {
      vendors,
      now,
    })
    await bookMaintenance(m.store, pro.id, { state: 'to_book', booker: 'brandon' }, today, { vendors, now })
    expect(await current(m.store, diy.id)).toMatchObject({
      bookingState: 'to_book',
      booker: 'agent',
      bookingVendorId: 'v2',
      due: '2026-11-20',
      maintenanceWho: 'DIY',
      bookingAt: now.toISOString(),
      bookingBy: undefined,
    })
    // The Vendor defaults to the usual one.
    expect(await current(m.store, pro.id)).toMatchObject({
      bookingState: 'to_book',
      booker: 'brandon',
      bookingVendorId: 'v1',
      due: '2026-11-03',
    })
  })
  it('marks Booked with or without To book first: the appointment becomes the due date and time, with no reminder', async () => {
    const m = memory([
      { ...diy, due: '2026-11-01', remindBefore: 30 },
      { ...pro, due: '2026-12-01', usualVendorId: 'v1' },
    ])
    await bookMaintenance(
      m.store,
      diy.id,
      { state: 'booked', date: '2026-11-24', time: '09:00', vendorId: 'v2' },
      today,
      { vendors, now },
    )
    expect(await current(m.store, diy.id)).toMatchObject({
      bookingState: 'booked',
      booker: 'brandon',
      bookingVendorId: 'v2',
      due: '2026-11-24',
      dueTime: '09:00',
      remindBefore: undefined,
      remindAt: undefined,
    })
    await bookMaintenance(m.store, pro.id, { state: 'to_book', booker: 'agent' }, today, { vendors, now })
    await bookMaintenance(m.store, pro.id, { state: 'booked', date: today, time: '16:30' }, today, { vendors, now })
    // The Booker and Vendor chosen at To book carry on.
    expect(await current(m.store, pro.id)).toMatchObject({
      bookingState: 'booked',
      booker: 'agent',
      bookingVendorId: 'v1',
      due: today,
      dueTime: '16:30',
    })
  })
  it('refuses a past appointment, a missing time and an unknown Vendor, writing nothing', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await expect(
      bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-07', time: '09:00' }, today, { vendors, now }),
    ).rejects.toThrow(/past/)
    await expect(
      bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '' }, today, { vendors, now }),
    ).rejects.toThrow(/time/)
    await expect(
      bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '25:00' }, today, { vendors, now }),
    ).rejects.toThrow(/time/)
    await expect(
      bookMaintenance(m.store, diy.id, { state: 'to_book', vendorId: 'gone' }, today, { vendors, now }),
    ).rejects.toThrow(/vendor/i)
    const task = await current(m.store, diy.id)
    expect([task.bookingState, task.due, task.dueTime]).toEqual([undefined, '2026-11-20', undefined])
  })
  it('ends any waiting on a reply when Booked', async () => {
    const m = memory([
      {
        ...diy,
        due: '2026-11-20',
        waitingSince: '2026-11-01T12:00:00Z',
        waitingOn: 'Lawn Doctor',
        followUp: '2026-11-10',
      },
    ])
    await bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, today, {
      vendors,
      now,
    })
    expect(await current(m.store, diy.id)).toMatchObject({
      waitingSince: undefined,
      waitingOn: undefined,
      followUp: undefined,
    })
  })
  it('records an agent as who last changed it, and an app change clears that', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await bookMaintenance(m.store, diy.id, { state: 'to_book' }, today, { vendors, now, by: 'House agent' })
    expect(await current(m.store, diy.id)).toMatchObject({
      booker: 'agent',
      bookingBy: 'House agent',
      bookingAt: now.toISOString(),
    })
    const later = new Date('2026-11-08T15:00:00Z')
    await bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, today, {
      vendors,
      now: later,
    })
    expect(await current(m.store, diy.id)).toMatchObject({
      booker: 'agent',
      bookingBy: undefined,
      bookingAt: later.toISOString(),
    })
  })
  it('clears a booking: the booking and the time go, the date stays', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await bookMaintenance(
      m.store,
      diy.id,
      { state: 'booked', date: '2026-11-24', time: '09:00', vendorId: 'v2' },
      today,
      { vendors, now },
    )
    await bookMaintenance(m.store, diy.id, { state: 'clear' }, today, { vendors, now })
    const task = await current(m.store, diy.id)
    expect(task.due).toBe('2026-11-24')
    expect([
      task.bookingState,
      task.booker,
      task.bookingVendorId,
      task.bookingBy,
      task.bookingAt,
      task.dueTime,
    ]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
  })
  it('refuses to book an archived job', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await archiveMaintenance(m.store, diy.id, true)
    await expect(bookMaintenance(m.store, diy.id, { state: 'to_book' }, today, { vendors, now })).rejects.toThrow(
      /Restore/,
    )
  })
  it('postponing a Booked job clears the booking and its time and says so; To book stays', async () => {
    const m = memory([
      { ...diy, due: '2026-11-20' },
      { ...pro, due: '2026-11-20' },
    ])
    await bookMaintenance(
      m.store,
      diy.id,
      { state: 'booked', date: '2026-11-24', time: '09:00', vendorId: 'v2' },
      today,
      { vendors, now },
    )
    await bookMaintenance(m.store, pro.id, { state: 'to_book', vendorId: 'v1' }, today, { vendors, now })
    expect(await postponeMaintenance(m.store, diy.id, { days: 7 })).toEqual({ due: '2026-12-01', bookingCleared: true })
    expect(await postponeMaintenance(m.store, pro.id, { days: 7 })).toEqual({
      due: '2026-11-27',
      bookingCleared: false,
    })
    const booked = await current(m.store, diy.id)
    expect([booked.due, booked.dueTime, booked.bookingState, booked.bookingVendorId]).toEqual([
      '2026-12-01',
      undefined,
      undefined,
      undefined,
    ])
    expect(await current(m.store, pro.id)).toMatchObject({ bookingState: 'to_book', bookingVendorId: 'v1' })
  })
  it("changing a Booked job's date in the job sheet clears the booking; saving it unchanged keeps it", async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, today, {
      vendors,
      now,
    })
    const form = { title: diy.title, description: diy.description ?? '', notes: diy.notes ?? '' }
    await saveMaintenance(m.store, diy.id, { ...form, due: '2026-11-24' }, today)
    expect(await current(m.store, diy.id)).toMatchObject({ bookingState: 'booked', dueTime: '09:00' })
    await saveMaintenance(m.store, diy.id, { ...form, due: '2026-11-26' }, today)
    const task = await current(m.store, diy.id)
    expect([task.due, task.dueTime, task.bookingState]).toEqual(['2026-11-26', undefined, undefined])
  })
  it('completing a Booked job ends the booking, defaults who did it to the booked Vendor, and the next occurrence starts unbooked', async () => {
    const fewYears = seed.find((t) => t.maintenanceFrequency === 'Every few years')!
    // A DIY job booked with a Vendor; a Pro job whose usual Vendor differs from the booked one; one with no repeat rule.
    const m = memory([
      { ...diy, due: '2026-11-20' },
      { ...pro, due: '2026-11-20', usualVendorId: 'v1' },
      { ...fewYears, due: '2026-11-20' },
    ])
    for (const id of [diy.id, pro.id, fewYears.id])
      await bookMaintenance(m.store, id, { state: 'booked', date: today, time: '09:00', vendorId: 'v2' }, today, {
        vendors,
        now,
      })
    for (const id of [diy.id, pro.id, fewYears.id]) await completeMaintenance(m.store, id, today, today, { vendors })
    for (const id of [diy.id, pro.id, fewYears.id]) {
      const group = maintenanceGroups(await m.store.list()).find((g) => g.id === id)!
      expect(group.history[0]).toMatchObject({ done: true, serviceBy: 'Lawn Doctor', serviceVendorId: 'v2' })
      const next = group.current!
      expect([
        next.bookingState,
        next.booker,
        next.bookingVendorId,
        next.bookingBy,
        next.bookingAt,
        next.dueTime,
      ]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
    }
    // The usual Vendor still carries on.
    expect((await current(m.store, pro.id)).usualVendorId).toBe('v1')
  })
  it('a To book Vendor is not the who-did-it default', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await bookMaintenance(m.store, diy.id, { state: 'to_book', vendorId: 'v2' }, today, { vendors, now })
    await completeMaintenance(m.store, diy.id, today, today, { vendors })
    expect(maintenanceGroups(await m.store.list())[0].history[0].serviceBy).toBeUndefined()
  })
  it('removing a Vendor clears it from a booking but leaves the booking state', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await bookMaintenance(
      m.store,
      diy.id,
      { state: 'booked', date: '2026-11-24', time: '09:00', vendorId: 'v2' },
      today,
      { vendors, now },
    )
    await removeVendor(m.store, 'v2', async () => {})
    const task = await current(m.store, diy.id)
    expect([task.bookingState, task.bookingVendorId, task.due, task.dueTime]).toEqual([
      'booked',
      undefined,
      '2026-11-24',
      '09:00',
    ])
  })
})

describe('waiting on someone for a job', () => {
  const seed = maintenanceSeed(today)
  const diy = seed.find((t) => t.maintenanceFrequency === 'Monthly' && t.maintenanceWho === 'DIY')!
  const fewYears = seed.find((t) => t.maintenanceFrequency === 'Every few years')!
  const vendors: Vendor[] = [{ id: 'v2', name: 'Lawn Doctor' }]
  const now = new Date('2026-11-08T14:00:00Z')
  const current = async (store: MaintenanceStore, id: string) =>
    maintenanceGroups(await store.list()).find((g) => g.id === id)!.current!

  it('puts the open occurrence in waiting with who and a follow-up day, keeping its start when changed, and back to open', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await setMaintenanceWaiting(m.store, diy.id, { on: '  Lawn   Doctor ', followUp: '2026-11-12' }, { now })
    expect(await current(m.store, diy.id)).toMatchObject({
      waitingSince: now.toISOString(),
      waitingOn: 'Lawn Doctor',
      followUp: '2026-11-12',
      due: '2026-11-20',
    })
    await setMaintenanceWaiting(
      m.store,
      diy.id,
      { on: 'Lawn Doctor', followUp: null },
      { now: new Date('2026-11-09T14:00:00Z') },
    )
    expect(await current(m.store, diy.id)).toMatchObject({ waitingSince: now.toISOString(), followUp: undefined })
    await setMaintenanceWaiting(m.store, diy.id, null, { now })
    expect(await current(m.store, diy.id)).toMatchObject({
      waitingSince: undefined,
      waitingOn: undefined,
      followUp: undefined,
      due: '2026-11-20',
    })
  })
  it('works from any occurrence id, and on a job with no due date', async () => {
    const m = memory([{ ...fewYears }])
    await setMaintenanceWaiting(m.store, fewYears.id, { on: 'Roofer', followUp: null }, { now })
    expect(await current(m.store, fewYears.id)).toMatchObject({ waitingOn: 'Roofer', due: null })
  })
  it('refuses an archived job, a Booked one and a bad follow-up day, writing nothing', async () => {
    const m = memory([
      { ...diy, due: '2026-11-20' },
      { ...fewYears, due: '2026-11-20' },
    ])
    await archiveMaintenance(m.store, fewYears.id, true)
    await expect(
      setMaintenanceWaiting(m.store, fewYears.id, { on: 'Roofer', followUp: null }, { now }),
    ).rejects.toThrow(/Restore/)
    await expect(
      setMaintenanceWaiting(m.store, diy.id, { on: 'Roofer', followUp: '2026-13-40' }, { now }),
    ).rejects.toThrow(/follow-up/i)
    await bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, today, {
      vendors,
      now,
    })
    await expect(
      setMaintenanceWaiting(m.store, diy.id, { on: 'Lawn Doctor', followUp: null }, { now }),
    ).rejects.toThrow(/booked/i)
    expect((await current(m.store, diy.id)).waitingSince).toBeUndefined()
  })
  it('from a task row (the wait action): a Booked job is refused with the red message and stays on Today on its appointment day with its time', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, today, {
      vendors,
      now,
    })
    const errors: string[] = []
    const actions = maintenanceActions(
      m.store,
      () => today,
      (what, error) => errors.push(`${what}: ${(error as Error).message}`),
    )
    expect(await actions.wait(diy.id, { on: 'Lawn Doctor', followUp: null })).toBe(false)
    expect(errors).toEqual(['save the waiting: This job is booked. Clear the booking before waiting on someone.'])
    const shown = tasksOn(regularTasks(await m.store.list()), new Date(2026, 10, 24), new Date(2026, 10, 24, 8, 0))
    expect(shown.map((t) => [t.maintenanceId, t.dueTime])).toEqual([[diy.maintenanceId, '09:00']])
  })
  it('from a task row: a job waiting on a retry is refused; a job that is not Booked moves to Waiting and back to open', async () => {
    const pending = memory([{ ...diy, due: '2026-11-20', done: true, doneAt: today }])
    const errors: string[] = []
    const report = (what: string, error: unknown) => errors.push(`${what}: ${(error as Error).message}`)
    expect(
      await maintenanceActions(pending.store, () => today, report).wait(diy.id, { on: 'Roofer', followUp: null }),
    ).toBe(false)
    expect(errors).toEqual(['save the waiting: This job is waiting for its next occurrence. Retry it first.'])
    const m = memory([{ ...diy, due: '2026-11-20' }])
    const actions = maintenanceActions(m.store, () => today, report)
    expect(await actions.wait(diy.id, { on: 'Lawn Doctor', followUp: '2026-11-12' })).toBe(true)
    expect(await current(m.store, diy.id)).toMatchObject({ waitingOn: 'Lawn Doctor', followUp: '2026-11-12' })
    expect(await actions.wait(diy.id, null)).toBe(true)
    expect((await current(m.store, diy.id)).waitingSince).toBeUndefined()
  })
  it("from a task row: going back to open is version-checked, so an agent's change a moment earlier isn't overwritten", async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await setMaintenanceWaiting(m.store, diy.id, { on: 'Lawn Doctor', followUp: null }, { now })
    m.onUpdate(async (id) => {
      await m.store.update(id, { waitingOn: 'Pine State' })
    })
    await expect(setMaintenanceWaiting(m.store, diy.id, null, { now })).rejects.toThrow()
    expect((await current(m.store, diy.id)).waitingOn).toBe('Pine State')
  })
  it('marking a waiting job Booked ends the waiting', async () => {
    const m = memory([{ ...diy, due: '2026-11-20' }])
    await setMaintenanceWaiting(m.store, diy.id, { on: 'Lawn Doctor', followUp: '2026-11-12' }, { now })
    await bookMaintenance(m.store, diy.id, { state: 'to_book', vendorId: 'v2' }, today, { vendors, now })
    expect((await current(m.store, diy.id)).waitingOn).toBe('Lawn Doctor')
    await bookMaintenance(m.store, diy.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, today, {
      vendors,
      now,
    })
    expect(await current(m.store, diy.id)).toMatchObject({
      bookingState: 'booked',
      waitingSince: undefined,
      waitingOn: undefined,
      followUp: undefined,
    })
  })
  it('completing a waiting job keeps the waiting on the completed entry, and the next occurrence starts open (with and without a repeat rule)', async () => {
    const m = memory([
      { ...diy, due: '2026-11-20' },
      { ...fewYears, due: '2026-11-20' },
    ])
    for (const id of [diy.id, fewYears.id]) {
      await setMaintenanceWaiting(m.store, id, { on: 'Lawn Doctor', followUp: '2026-11-12' }, { now })
      await completeMaintenance(m.store, id, today, today)
      const group = maintenanceGroups(await m.store.list()).find((g) => g.id === id)!
      expect(group.history[0]).toMatchObject({ waitingOn: 'Lawn Doctor' })
      expect(group.current).toMatchObject({
        done: false,
        waitingSince: undefined,
        waitingOn: undefined,
        followUp: undefined,
      })
    }
  })
})

describe('applying a list of bookings (demo mode)', () => {
  const vendors: Vendor[] = [{ id: 'v1', name: 'Lawn Doctor' }]
  it('books each listed Job that has no booking, leaving booked, done, missing and refused ones alone', async () => {
    const [a, b, c, d] = maintenanceSeed(today)
      .filter((t) => !t.due)
      .slice(0, 4)
      .map((t) => ({ ...t, due: '2026-11-20' }))
    const { store } = memory([
      a,
      { ...b, bookingState: 'to_book' as const, booker: 'brandon' as const },
      { ...c, done: true, doneAt: '2026-11-01' },
      { ...d, maintenanceArchived: true },
    ])
    await applyBookings(
      store,
      [
        { jobId: a.id, change: { state: 'to_book', vendorId: 'v1' }, by: 'House agent' },
        { jobId: b.id, change: { state: 'booked', date: '2026-11-24', time: '09:00' } },
        { jobId: c.id, change: { state: 'to_book' } },
        { jobId: d.id, change: { state: 'to_book' } },
        { jobId: 'missing', change: { state: 'to_book' } },
      ],
      today,
      vendors,
    )
    const rows = new Map((await store.list()).map((t) => [t.id, t]))
    expect(rows.get(a.id)).toMatchObject({
      bookingState: 'to_book',
      booker: 'agent',
      bookingVendorId: 'v1',
      bookingBy: 'House agent',
    })
    expect(rows.get(b.id)).toMatchObject({ bookingState: 'to_book', booker: 'brandon' })
    expect(rows.get(c.id)?.bookingState).toBeUndefined()
    expect(rows.get(d.id)?.bookingState).toBeUndefined()
  })
})

describe('waiting from a task row', () => {
  const calls: [string, unknown][] = []
  const actions = {
    wait: async (id: string, waiting: Waiting | null) => {
      calls.push([id, waiting])
      return true
    },
  }

  it('sends a Job’s row through the House waiting action', () => {
    calls.length = 0
    const job = { id: 'm1', title: 'Gutters', due: null, done: false, maintenanceId: 'root' } as Task
    expect(waitAsJob(job, { on: 'Lawn Doctor', followUp: null }, actions)).toBe(true)
    expect(waitAsJob(job, null, actions)).toBe(true)
    expect(calls).toEqual([
      ['m1', { on: 'Lawn Doctor', followUp: null }],
      ['m1', null],
    ])
  })

  it('leaves an ordinary task, or a missing one, to the caller', () => {
    calls.length = 0
    expect(
      waitAsJob({ id: 't1', title: 'Call Sam', due: null, done: false }, { on: 'Sam', followUp: null }, actions),
    ).toBe(false)
    expect(waitAsJob(undefined, { on: 'Sam', followUp: null }, actions)).toBe(false)
    expect(calls).toEqual([])
  })
})
