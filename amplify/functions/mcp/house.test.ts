import { describe, expect, it } from 'vitest'
import { createHouse, updateHouse, houseAction, listHouse, postponeHouse, readHouse } from './house'
import { bookMaintenance, type MaintenanceStore } from '../../../src/lib/maintenanceStore'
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
    await updateHouse(store, created.id, { notes: 'Use MERV 8', due: '2026-10-22' }, '2026-10-20', [])
    await houseAction(store, created.id, 'complete', '2026-10-20', '2026-10-20', [])
    const [group] = await listHouse(store)
    expect(group.history[0]).toMatchObject({ title: 'Change filter', notes: 'Use MERV 8', doneAt: '2026-10-20' })
    expect(group.current).toMatchObject({ due: '2026-12-20', notes: 'Use MERV 8' })
  })
  it('rejects future completion and protects archived jobs', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Roof', area: 'Roof', who: 'Pro', frequency: 'Yearly' }, '2026-10-20', 'Agent')
    await expect(houseAction(store, task.id, 'complete', '2026-10-21', '2026-10-20', [])).rejects.toThrow(/future/)
    await houseAction(store, task.id, 'archive', undefined, '2026-10-20', [])
    await expect(updateHouse(store, task.id, { title: 'Other' }, '2026-10-20', [])).rejects.toThrow(/Restore/)
    expect((await listHouse(store))[0].archived).toBe(true)
  })
  it('rejects a repeated completion using an older occurrence ID', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly' }, '2026-10-20', 'Agent')
    await houseAction(store, task.id, 'complete', '2026-10-20', '2026-10-20', [])
    await expect(houseAction(store, task.id, 'complete', '2026-10-20', '2026-10-20', [])).rejects.toThrow(/current occurrence/)
    expect((await listHouse(store))[0].history).toHaveLength(1)
  })

  it('records an initial last-done date and preserves a seasonal anchor on edits', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Inspect', area: 'Roof', who: 'Pro', frequency: 'Spring', anchor: '2027-04-15', last_done: '2026-04-15' }, '2026-10-20', 'Agent')
    expect((await listHouse(store))[0].history[0].doneAt).toBe('2026-04-15')
    await updateHouse(store, task.id, { notes: 'Check flashing' }, '2026-10-20', [])
    expect((await listHouse(store))[0].current?.repeat).toContain('BYMONTH=4')
    await expect(updateHouse(store, task.id, { last_done: '2026-05-01' }, '2026-10-20', [])).rejects.toThrow(/history/)
  })
  it('changes who usually does a job with who, carried to the next occurrence while history keeps its label', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Gutters', area: 'Gutters', who: 'DIY or Pro', frequency: 'Yearly', due: '2026-10-20' }, '2026-10-20', 'Agent')
    await houseAction(store, task.id, 'complete', '2026-10-20', '2026-10-20', [])
    const current = (await listHouse(store))[0].current!
    const updated = await updateHouse(store, current.id, { who: 'Pro' }, '2026-10-20', [])
    expect(updated.current).toMatchObject({ id: current.id, maintenanceWho: 'Pro', due: current.due })
    expect(updated.history[0].maintenanceWho).toBe('DIY or Pro')
    await houseAction(store, current.id, 'complete', '2026-10-20', '2026-10-20', [])
    expect((await listHouse(store))[0].current?.maintenanceWho).toBe('Pro')
  })
  it('refuses a who other than DIY or Pro, and on an archived job', async () => {
    const store = memory()
    const task = await createHouse(store, { title: 'Roof', area: 'Roof', who: 'Pro', frequency: 'Yearly' }, '2026-10-20', 'Agent')
    for (const who of ['pro', 'Both', '', null, 1]) await expect(updateHouse(store, task.id, { who }, '2026-10-20', [])).rejects.toThrow(/who must be DIY or Pro/)
    await houseAction(store, task.id, 'archive', undefined, '2026-10-20', [])
    await expect(updateHouse(store, task.id, { who: 'DIY' }, '2026-10-20', [])).rejects.toThrow(/Restore/)
    expect((await listHouse(store))[0].current?.maintenanceWho).toBe('Pro')
  })

  it('schedules a new seasonal job on its default anchor and brings it back there when its due date is cleared', async () => {
    const store = memory()
    const spring = await createHouse(store, { title: 'Clean gutters', area: 'Gutters', who: 'DIY', frequency: 'Spring' }, '2026-11-20', 'Agent')
    const fall = await createHouse(store, { title: 'Drain hoses', area: 'Outside', who: 'DIY', frequency: 'Fall' }, '2026-11-20', 'Agent')
    expect([spring.due, fall.due]).toEqual(['2027-04-01', '2027-10-01'])
    await updateHouse(store, spring.id, { due: '2026-12-05' }, '2026-11-20', [])
    const cleared = await updateHouse(store, spring.id, { due: null }, '2026-11-20', [])
    expect(cleared.current).toMatchObject({ due: '2027-04-01', repeat: 'FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=1' })
    const yearly = await createHouse(store, { title: 'Service furnace', area: 'HVAC', who: 'Pro', frequency: 'Yearly' }, '2026-11-20', 'Agent')
    expect(yearly.due).toBeNull()
  })

  it('postpones by days or to a later date, leaving the job open', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly', due: '2026-11-20' }, '2026-11-20', 'Agent')
    expect(await postponeHouse(store, job.id, { days: 7 })).toMatchObject({ job: { current: { due: '2026-11-27', done: false }, history: [] }, bookingCleared: false })
    expect(await postponeHouse(store, job.id, { date: '2026-12-15' })).toMatchObject({ job: { current: { due: '2026-12-15' } } })
    await expect(postponeHouse(store, job.id, { date: '2026-12-15' })).rejects.toThrow(/later than/)
  })

  it('postponing a Booked job clears the booking and its time and says so', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Chimney sweep', area: 'Fireplace', who: 'Pro', frequency: 'Yearly', due: '2026-11-20' }, '2026-11-20', 'Agent')
    await bookMaintenance(store, job.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, '2026-11-20')
    const { job: after, bookingCleared } = await postponeHouse(store, job.id, { days: 7 })
    expect(bookingCleared).toBe(true)
    expect(after.current).toMatchObject({ due: '2026-12-01' })
    expect([after.current?.bookingState, after.current?.dueTime]).toEqual([undefined, undefined])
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
    await updateHouse(store, job.id, { due: '2026-12-01' }, '2026-11-20', [])
    await houseAction(store, job.id, 'archive', undefined, '2026-11-20', [])
    await expect(postponeHouse(store, job.id, { days: 7 })).rejects.toThrow(/restore/)
  })

  describe('reading jobs with a status', () => {
    const on = '2026-11-20'
    async function house() {
      const store = memory()
      const add = (title: string, fields: Record<string, unknown> = {}) => createHouse(store, { title, area: 'Home', who: 'DIY', frequency: 'Yearly', ...fields }, on, 'Agent')
      await add('Overdue', { due: '2026-11-18' })
      await add('Today', { due: on })
      await add('Soon', { due: '2026-12-04' })
      await add('Later', { due: '2026-12-05' })
      await add('No date')
      const archived = await add('Archived', { due: '2026-11-01' })
      await houseAction(store, archived.id, 'archive', undefined, on, [])
      const pending = await add('Pending', { due: on })
      const create = store.create
      store.create = async () => { throw Error('offline') }
      await expect(houseAction(store, pending.id, 'complete', on, on, [])).rejects.toThrow('offline')
      store.create = create
      return store
    }
    const titles = (jobs: { root: { title: string } }[]) => jobs.map(j => j.root.title).sort()

    it('returns every job, archived ones included, each with its status and days', async () => {
      const { jobs } = await readHouse(await house(), {}, on, [])
      expect(titles(jobs)).toEqual(['Archived', 'Later', 'No date', 'Overdue', 'Pending', 'Soon', 'Today'])
      const byTitle = Object.fromEntries(jobs.map(j => [j.root.title, j]))
      expect(byTitle.Overdue).toMatchObject({ status: 'overdue', daysOverdue: 2, daysUntilDue: null })
      expect(byTitle.Today).toMatchObject({ status: 'due_today', daysUntilDue: 0 })
      expect(byTitle.Soon).toMatchObject({ status: 'due_soon', daysUntilDue: 14 })
      expect(byTitle.Later).toMatchObject({ status: 'later', daysUntilDue: 15 })
      expect(byTitle['No date']).toMatchObject({ status: 'needs_scheduling', daysUntilDue: null, daysOverdue: null })
      expect(byTitle.Archived).toMatchObject({ status: 'overdue', archived: true })
      expect(byTitle.Pending).toMatchObject({ status: null, pending: true })
    })

    it('with within_days keeps only what needs attention, never later or archived jobs', async () => {
      expect(titles((await readHouse(await house(), { within_days: 14 }, on, [])).jobs)).toEqual(['No date', 'Overdue', 'Pending', 'Soon', 'Today'])
      expect(titles((await readHouse(await house(), { within_days: 0 }, on, [])).jobs)).toEqual(['No date', 'Overdue', 'Pending', 'Today'])
    })

    it('refuses a bad within_days or an unknown argument', async () => {
      const store = await house()
      for (const within_days of [-1, 366, 2.5, '14', null]) await expect(readHouse(store, { within_days }, on, [])).rejects.toThrow('within_days must be a whole number from 0 to 365')
      await expect(readHouse(store, { days: 14 }, on, [])).rejects.toThrow('Unknown field: days')
    })
  })
})
