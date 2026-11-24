import { describe, expect, it } from 'vitest'
import { bookHouse, createHouse, updateHouse, houseAction, listHouse, postponeHouse, readHouse, recordHouseService } from './house'
import { bookMaintenance, type MaintenanceStore } from '../../../src/lib/maintenanceStore'
import type { Task, Vendor } from '../../../src/data/types'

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
  it('completes a seasonal job moved before its Anchor day onto next year\'s Anchor, like the app', async () => {
    const store = memory()
    const created = await createHouse(store, { title: 'Clean gutters', area: 'Exterior', who: 'Pro', frequency: 'Fall', due: '2027-10-01' }, '2026-11-08', 'Agent')
    await updateHouse(store, created.id, { due: '2027-09-20' }, '2026-11-08', [])
    const job = await houseAction(store, created.id, 'complete', '2027-09-20', '2027-09-20', [])
    expect(job.current?.due).toBe('2028-10-01')
  })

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
    expect(await postponeHouse(store, job.id, { days: 7 }, '2026-11-20', [])).toMatchObject({ job: { current: { due: '2026-11-27', done: false }, history: [] }, bookingCleared: false })
    // The job comes back as every House tool returns it.
    expect((await postponeHouse(store, job.id, { days: 7 }, '2026-11-20', [])).job).toMatchObject({ status: 'due_soon', daysUntilDue: 14, usualVendor: null, booking: null, waiting: null })
    expect(await postponeHouse(store, job.id, { date: '2026-12-15' }, '2026-11-20', [])).toMatchObject({ job: { current: { due: '2026-12-15' } } })
    await expect(postponeHouse(store, job.id, { date: '2026-12-14' }, '2026-11-20', [])).rejects.toThrow(/later than/)
  })

  it('postponing a Booked job clears the booking and its time and says so', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Chimney sweep', area: 'Fireplace', who: 'Pro', frequency: 'Yearly', due: '2026-11-20' }, '2026-11-20', 'Agent')
    await bookMaintenance(store, job.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, '2026-11-20')
    const { job: after, bookingCleared } = await postponeHouse(store, job.id, { days: 7 }, '2026-11-20', [])
    expect(bookingCleared).toBe(true)
    expect(after.current).toMatchObject({ due: '2026-12-01' })
    expect([after.current?.bookingState, after.current?.dueTime]).toEqual([undefined, undefined])
  })

  it('takes days or a date, not both and not neither', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly', due: '2026-11-20' }, '2026-11-20', 'Agent')
    await expect(postponeHouse(store, job.id, {}, '2026-11-20', [])).rejects.toThrow(/days or date/)
    await expect(postponeHouse(store, job.id, { days: 7, date: '2026-12-01' }, '2026-11-20', [])).rejects.toThrow(/days or date/)
    await expect(postponeHouse(store, job.id, { days: 400 }, '2026-11-20', [])).rejects.toThrow(/1 to 365/)
    await expect(postponeHouse(store, job.id, { date: '2026-13-01' }, '2026-11-20', [])).rejects.toThrow(/YYYY-MM-DD/)
    await expect(postponeHouse(store, job.id, { weeks: 1 }, '2026-11-20', [])).rejects.toThrow(/Unknown field: weeks/)
    expect((await listHouse(store))[0].current?.due).toBe('2026-11-20')
  })

  it('refuses a job with no due date or an archived job, saying what to do', async () => {
    const store = memory()
    const job = await createHouse(store, { title: 'Roof', area: 'Roof', who: 'Pro', frequency: 'Every few years' }, '2026-11-20', 'Agent')
    await expect(postponeHouse(store, job.id, { days: 7 }, '2026-11-20', [])).rejects.toThrow(/no due date.*update_house/)
    await updateHouse(store, job.id, { due: '2026-12-01' }, '2026-11-20', [])
    await houseAction(store, job.id, 'archive', undefined, '2026-11-20', [])
    await expect(postponeHouse(store, job.id, { days: 7 }, '2026-11-20', [])).rejects.toThrow(/restore/)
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

  describe('Service details', () => {
    const on = '2026-11-20'
    const vendors: Vendor[] = [{ id: 'v1', name: 'Lawn Doctor', phone: '555-123-4567' }]
    const job = (store: MaintenanceStore, who = 'Pro') => createHouse(store, { title: 'Aerate', area: 'Yard', who, frequency: 'Yearly', due: on }, on, 'Agent')

    it('records who did it, the cost and visit notes with the completion, in the same write', async () => {
      const store = memory()
      const task = await job(store)
      const writes: Partial<Task>[] = []
      const update = store.update
      store.update = async (id, patch, expected) => { writes.push(patch); return update(id, patch, expected) }
      const result = await houseAction(store, task.id, 'complete', on, on, vendors, { vendor_id: 'v1', cost: 85.5, visit_notes: 'Front lawn only' })
      expect(writes[0]).toMatchObject({ done: true, serviceBy: 'Lawn Doctor', serviceVendorId: 'v1', serviceCost: 85.5, serviceNotes: 'Front lawn only' })
      expect(result.history[0]).toMatchObject({ id: task.id, service: { doneBy: 'Lawn Doctor', vendorId: 'v1', cost: 85.5, visitNotes: 'Front lawn only' } })
      expect(result.current?.serviceBy).toBeUndefined()
    })

    it('without details applies the app\'s default: the usual Vendor on a Pro job, else the user', async () => {
      const store = memory()
      const pro = await job(store)
      await store.update(pro.id, { usualVendorId: 'v1' })
      expect((await houseAction(store, pro.id, 'complete', on, on, vendors)).history[0].service).toEqual({ doneBy: 'Lawn Doctor', vendorId: 'v1', cost: null, visitNotes: null })
      const diy = await job(store, 'DIY')
      await store.update(diy.id, { usualVendorId: 'v1' })
      expect((await houseAction(store, diy.id, 'complete', on, on, vendors)).history[0].service).toEqual({ doneBy: 'user', vendorId: null, cost: null, visitNotes: null })
      const self = await job(store)
      await store.update(self.id, { usualVendorId: 'v1' })
      expect((await houseAction(store, self.id, 'complete', on, on, vendors, { done_by: null, cost: 0 })).history[0].service).toMatchObject({ doneBy: 'user', cost: 0 })
      const named = await job(store)
      expect((await houseAction(store, named.id, 'complete', on, on, vendors, { done_by: ' Sam the neighbour ' })).history[0].service).toMatchObject({ doneBy: 'Sam the neighbour', vendorId: null })
    })

    it('refuses an unknown Vendor or a bad value without completing anything', async () => {
      const store = memory()
      const task = await job(store)
      const refused = (service: Record<string, unknown>) => houseAction(store, task.id, 'complete', on, on, vendors, service)
      await expect(refused({ vendor_id: 'gone' })).rejects.toThrow('No Vendor with id gone. Read get_home_profile for the ids, or pass done_by with a name.')
      await expect(refused({ vendor_id: 'v1', done_by: 'Sam' })).rejects.toThrow('Give either vendor_id or done_by, not both.')
      await expect(refused({ cost: 12.345 })).rejects.toThrow(/two decimal places/)
      await expect(refused({ cost: -1 })).rejects.toThrow(/negative/)
      await expect(refused({ cost: '85' })).rejects.toThrow(/cost must be a number/)
      await expect(refused({ done_by: '' })).rejects.toThrow(/done_by must be/)
      await expect(refused({ visit_notes: 'x'.repeat(5001) })).rejects.toThrow(/5000/)
      await expect(refused({ tip: 5 })).rejects.toThrow('Unknown field: tip')
      expect((await listHouse(store))[0]).toMatchObject({ history: [], current: { id: task.id, done: false } })
    })

    it('record_house_service changes only the given fields on a completed entry, and null clears one', async () => {
      const store = memory()
      const task = await job(store)
      await houseAction(store, task.id, 'complete', on, on, vendors, { vendor_id: 'v1', visit_notes: 'Front lawn' })
      const open = (await listHouse(store))[0].current!
      const { entry } = await recordHouseService(store, task.id, { cost: 85.5 }, on, vendors)
      expect(entry).toMatchObject({ id: task.id, doneAt: on, service: { doneBy: 'Lawn Doctor', vendorId: 'v1', cost: 85.5, visitNotes: 'Front lawn' } })
      const cleared = await recordHouseService(store, task.id, { visit_notes: null, done_by: 'Green Thumb' }, on, vendors)
      expect(cleared.entry.service).toEqual({ doneBy: 'Green Thumb', vendorId: null, cost: 85.5, visitNotes: null })
      expect((await recordHouseService(store, task.id, { done_by: null, cost: null }, on, vendors)).entry.service).toEqual({ doneBy: 'user', vendorId: null, cost: null, visitNotes: null })
      expect(cleared.job.current).toEqual(open)
    })

    it('record_house_service works on an initial last-done entry and an archived job', async () => {
      const store = memory()
      const task = await createHouse(store, { title: 'Pump septic', area: 'Septic', who: 'Pro', frequency: 'Every few years', interval: 3, last_done: '2025-06-01' }, on, 'Agent')
      await houseAction(store, task.id, 'archive', undefined, on, vendors)
      const history = (await listHouse(store))[0].history[0]
      expect((await recordHouseService(store, history.id, { cost: 450 }, on, vendors)).entry.service).toMatchObject({ cost: 450, doneBy: 'user' })
    })

    it('record_house_service refuses an open occurrence, an unknown id, no fields and bad values', async () => {
      const store = memory()
      const task = await job(store)
      await expect(recordHouseService(store, task.id, { cost: 10 }, on, vendors)).rejects.toThrow(`${task.id} is the job's open occurrence. Service details go on completed entries: complete it with house_action, passing them there.`)
      await expect(recordHouseService(store, 'nope', { cost: 10 }, on, vendors)).rejects.toThrow('No completed House entry with id nope. Use an id from a job\'s history in get_house.')
      await houseAction(store, task.id, 'complete', on, on, vendors)
      await expect(recordHouseService(store, task.id, {}, on, vendors)).rejects.toThrow('Give at least one of done_by, vendor_id, cost, visit_notes.')
      await expect(recordHouseService(store, task.id, { vendor_id: 'gone' }, on, vendors)).rejects.toThrow(/No Vendor with id gone/)
      await expect(recordHouseService(store, task.id, { title: 'x' }, on, vendors)).rejects.toThrow('Unknown field: title')
      const update = store.update
      store.update = async () => { throw Error('conflict') }
      await expect(recordHouseService(store, task.id, { cost: 10 }, on, vendors)).rejects.toThrow('Saving the Service details failed: the entry may have changed. Read get_house before retrying.')
      store.update = update
      expect((await listHouse(store))[0].history[0].serviceCost).toBeUndefined()
    })

    it('takes details only with complete', async () => {
      const store = memory()
      const task = await job(store)
      await houseAction(store, task.id, 'complete', on, on, vendors)
      for (const action of ['undo', 'archive', 'restore', 'retry'])
        await expect(houseAction(store, task.id, action, undefined, on, vendors, { cost: 10 })).rejects.toThrow('cost is only valid for complete. Use record_house_service to change a completed entry\'s Service details.')
      expect((await listHouse(store))[0]).toMatchObject({ archived: false, history: [{ id: task.id, done: true }] })
    })
  })

  describe('booking a job (book_house)', () => {
    const on = '2026-11-20'
    const now = new Date('2026-11-20T15:00:00Z')
    const vendors: Vendor[] = [{ id: 'v1', name: 'Lawn Doctor', phone: '555-0100' }, { id: 'v2', name: 'Pine State' }]
    async function job(fields: Record<string, unknown> = {}) {
      const store = memory()
      const task = await createHouse(store, { title: 'Service AC', area: 'HVAC', who: 'Pro', frequency: 'Yearly', due: '2026-12-01', ...fields }, on, 'Agent')
      return { store, task }
    }

    it('marks a job To book with the agent as Booker and who last changed it, leaving its due date', async () => {
      const { store, task } = await job()
      const result = await bookHouse(store, task.id, { state: 'to_book', vendor_id: 'v1' }, on, vendors, 'Inbox agent', now)
      expect(result.current).toMatchObject({ due: '2026-12-01', bookingState: 'to_book', booker: 'agent', bookingVendorId: 'v1', bookingBy: 'Inbox agent', bookingAt: now.toISOString() })
      expect(result.booking).toEqual({ state: 'to_book', booker: 'agent', vendor: { id: 'v1', name: 'Lawn Doctor', phone: '555-0100' }, appointment: null, changedBy: 'Inbox agent', changedAt: now.toISOString() })
    })

    it('marks a job Booked: the appointment becomes its due date and time, with a Booker the agent chose', async () => {
      const { store, task } = await job({ due: '2026-11-10' })
      await bookHouse(store, task.id, { state: 'to_book', vendor_id: 'v1' }, on, vendors, 'Inbox agent', now)
      const result = await bookHouse(store, task.id, { state: 'booked', date: '2026-11-24', time: '09:00', booker: 'user' }, on, vendors, 'Inbox agent', now)
      expect(result).toMatchObject({ status: 'due_soon', current: { due: '2026-11-24', dueTime: '09:00', bookingVendorId: 'v1' } })
      expect(result.booking).toMatchObject({ state: 'booked', booker: 'user', vendor: { name: 'Lawn Doctor' }, appointment: { date: '2026-11-24', time: '09:00' }, changedBy: 'Inbox agent' })
    })

    it('a booker left out is the agent, even when the user was arranging it', async () => {
      const { store, task } = await job()
      await bookHouse(store, task.id, { state: 'to_book', booker: 'user' }, on, vendors, 'Inbox agent', now)
      const result = await bookHouse(store, task.id, { state: 'booked', date: '2026-11-24', time: '09:00' }, on, vendors, 'Inbox agent', now)
      expect(result.booking).toMatchObject({ state: 'booked', booker: 'agent' })
    })

    it('history entries carry no booking or waiting of their own, even after a job with a booking and waiting is completed', async () => {
      const { store, task } = await job()
      await bookHouse(store, task.id, { state: 'to_book', vendor_id: 'v1', waiting_on: 'Lawn Doctor' }, on, vendors, 'Inbox agent', now)
      await houseAction(store, task.id, 'complete', on, on, vendors)
      const [entry] = (await readHouse(store, {}, on, vendors)).jobs[0].history as unknown as Record<string, unknown>[]
      for (const field of ['bookingState', 'booker', 'bookingVendorId', 'bookingBy', 'bookingAt', 'waitingSince', 'waitingOn', 'followUp']) expect(entry).not.toHaveProperty(field)
      expect(entry).toMatchObject({ id: task.id, done: true })
      // The row itself keeps them, so an Undo brings the booking back.
      await houseAction(store, task.id, 'undo', undefined, on, vendors)
      expect((await readHouse(store, {}, on, vendors)).jobs[0].booking).toMatchObject({ state: 'to_book', vendor: { id: 'v1' } })
    })

    it('refuses booked without a date or time, with a past date, on an archived job or with an unknown Vendor', async () => {
      const { store, task } = await job()
      const book = (input: Record<string, unknown>) => bookHouse(store, task.id, { state: 'booked', ...input }, on, vendors, 'Inbox agent', now)
      await expect(book({ time: '09:00' })).rejects.toThrow('booked needs date: the appointment day, YYYY-MM-DD')
      await expect(book({ date: '2026-11-24' })).rejects.toThrow(/booked needs time/)
      await expect(book({ date: '2026-11-24', time: '9am' })).rejects.toThrow(/time must be HH:MM/)
      await expect(book({ date: '2026-11-19', time: '09:00' })).rejects.toThrow('The appointment can’t be in the past.')
      await expect(book({ date: '2026-11-24', time: '09:00', vendor_id: 'gone' })).rejects.toThrow(/No Vendor with id gone.*get_home_profile/)
      await expect(book({ date: '2026-11-24', time: '09:00', booker: 'brandon' })).rejects.toThrow(/booker must be "user" or "agent"/)
      await expect(book({ date: '2026-11-24', time: '09:00', waiting_on: 'Lawn Doctor' })).rejects.toThrow('waiting_on is not valid with state booked')
      await expect(book({ date: '2026-11-24', time: '09:00', when: 'soon' })).rejects.toThrow('Unknown field: when')
      await expect(bookHouse(store, task.id, { state: 'done' }, on, vendors, 'Inbox agent', now)).rejects.toThrow(/state must be to_book, booked or clear/)
      await houseAction(store, task.id, 'archive', undefined, on, vendors)
      await expect(book({ date: '2026-11-24', time: '09:00' })).rejects.toThrow(/archived.*house_action restore/)
      expect((await listHouse(store))[0].current).toMatchObject({ due: '2026-12-01' })
      expect((await listHouse(store))[0].current?.bookingState).toBeUndefined()
    })

    it('to_book with waiting_on puts the job in waiting with its follow-up day, in the same write', async () => {
      const { store, task } = await job()
      const update = store.update
      let writes = 0
      store.update = async (...args) => { writes++; return update(...args) }
      const result = await bookHouse(store, task.id, { state: 'to_book', vendor_id: 'v1', waiting_on: 'Lawn Doctor', follow_up: '2026-11-23' }, on, vendors, 'Inbox agent', now)
      expect(writes).toBe(1)
      expect(result.waiting).toEqual({ on: 'Lawn Doctor', since: now.toISOString(), followUp: '2026-11-23' })
      expect(result.booking).toMatchObject({ state: 'to_book', booker: 'agent' })
      // Changing who it waits on keeps when it started; waiting_on null puts it back to open.
      const later = new Date('2026-11-21T15:00:00Z')
      expect((await bookHouse(store, task.id, { state: 'to_book', waiting_on: 'Pine State' }, on, vendors, 'Inbox agent', later)).waiting).toEqual({ on: 'Pine State', since: now.toISOString(), followUp: null })
      expect((await bookHouse(store, task.id, { state: 'to_book', waiting_on: null }, on, vendors, 'Inbox agent', later)).waiting).toBeNull()
    })

    it('refuses a follow-up day without someone to wait on, or one that is not a date', async () => {
      const { store, task } = await job()
      await expect(bookHouse(store, task.id, { state: 'to_book', follow_up: '2026-11-23' }, on, vendors, 'Inbox agent', now)).rejects.toThrow('follow_up needs waiting_on: who the job is waiting on')
      await expect(bookHouse(store, task.id, { state: 'to_book', waiting_on: null, follow_up: '2026-11-23' }, on, vendors, 'Inbox agent', now)).rejects.toThrow(/follow_up needs waiting_on/)
      await expect(bookHouse(store, task.id, { state: 'to_book', waiting_on: 'Lawn Doctor', follow_up: '2026-11-31' }, on, vendors, 'Inbox agent', now)).rejects.toThrow(/follow_up must be a valid YYYY-MM-DD date/)
      await expect(bookHouse(store, task.id, { state: 'to_book', waiting_on: '  ' }, on, vendors, 'Inbox agent', now)).rejects.toThrow(/waiting_on must be/)
      expect((await listHouse(store))[0].current?.bookingState).toBeUndefined()
    })

    it('clear removes the booking and its time, keeping the date; a later change in the app clears who changed it', async () => {
      const { store, task } = await job()
      await bookHouse(store, task.id, { state: 'booked', date: '2026-11-24', time: '09:00', vendor_id: 'v2' }, on, vendors, 'Inbox agent', now)
      await bookMaintenance(store, task.id, { state: 'booked', date: '2026-11-25', time: '10:30' }, on, { vendors })
      const read = await readHouse(store, {}, on, vendors)
      expect(read.jobs[0].booking).toMatchObject({ booker: 'agent', vendor: { id: 'v2' }, appointment: { date: '2026-11-25', time: '10:30' }, changedBy: 'user' })
      const cleared = await bookHouse(store, task.id, { state: 'clear' }, on, vendors, 'Inbox agent', now)
      expect(cleared.booking).toBeNull()
      expect(cleared.current).toMatchObject({ due: '2026-11-25' })
      expect(cleared.current?.dueTime).toBeUndefined()
      await expect(bookHouse(store, task.id, { state: 'clear', vendor_id: 'v1' }, on, vendors, 'Inbox agent', now)).rejects.toThrow('vendor_id is not valid with state clear')
    })

    it('get_house shows no booking or waiting on completed entries, only on the open occurrence', async () => {
      const { store, task } = await job({ due: on })
      await bookHouse(store, task.id, { state: 'booked', date: on, time: '09:00', vendor_id: 'v1' }, on, vendors, 'Inbox agent', now)
      await houseAction(store, task.id, 'complete', on, on, vendors)
      const [read] = (await readHouse(store, {}, on, vendors)).jobs
      expect(read.history[0]).toMatchObject({ id: task.id, service: { doneBy: 'Lawn Doctor', vendorId: 'v1' } })
      expect(read.history[0]).not.toHaveProperty('bookingState')
      expect([read.booking, read.waiting]).toEqual([null, null])
    })
  })
})
