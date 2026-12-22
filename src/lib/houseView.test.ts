import { describe, expect, it } from 'vitest'
import type { Task, Vendor } from '../data/types'
import { maintenanceGroups, maintenanceSections, type MaintenanceGroup } from './maintenance'
import { maintenanceSeed } from './maintenanceSeed'
import { agendaRow, futureAgenda, maintenanceFilterChips, historyMonths, rowCallVendor } from './houseView'

const today = '2026-11-08'
const seed = maintenanceSeed(today)
const doneOn = (task: Task, doneAt: string): Task => ({
  ...task,
  id: `${task.id}:${doneAt}`,
  done: true,
  doneAt,
  due: doneAt,
})

// One Job's group from its open occurrence (plus optional history), as House builds it.
const job = (title: string, change: Partial<Task> = {}, history: Task[] = []): MaintenanceGroup => {
  const task = { ...seed.find((t) => t.title === title)!, ...change }
  return maintenanceGroups([task, ...history]).find((g) => g.id === task.maintenanceId)!
}
const airFilter = 'Check the heating/cooling air filter'
const acService = 'Air conditioning service'
const chimney = 'Chimney check (if you have a fireplace)'
const heater = 'Flush the water heater and test its pressure-relief valve'
const vendors: Vendor[] = [
  { id: 'v1', name: 'Lawn Doctor', phone: '(555) 201-4410' },
  { id: 'v2', name: 'Pine State Heating & Air', phone: '(555) 318-0099' },
  { id: 'v3', name: 'Chimney Sweeps of Maine', phone: '(555) 772-1200 ext. 3' },
  { id: 'v4', name: 'Email only', email: 'hi@example.com', phone: '  ' },
]

describe('rowCallVendor', () => {
  it('offers the booked vendor first, else the usual one', () => {
    expect(
      rowCallVendor(
        job(chimney, {
          bookingState: 'booked',
          due: '2026-11-11',
          dueTime: '09:00',
          bookingVendorId: 'v3',
          usualVendorId: 'v1',
        }),
        vendors,
      )?.id,
    ).toBe('v3')
    expect(rowCallVendor(job(chimney, { usualVendorId: 'v1' }), vendors)?.id).toBe('v1')
    expect(
      rowCallVendor(job(chimney, { bookingState: 'to_book', booker: 'brandon', usualVendorId: 'v2' }), vendors)?.id,
    ).toBe('v2')
  })
  it('offers nothing without a vendor, or one without a phone number', () => {
    expect(rowCallVendor(job(chimney), vendors)).toBeNull()
    expect(rowCallVendor(job(chimney, { usualVendorId: 'v4' }), vendors)).toBeNull()
    expect(rowCallVendor(job(chimney, { usualVendorId: 'gone' }), vendors)).toBeNull()
  })
  it('offers nothing while an agent is arranging the booking', () => {
    expect(
      rowCallVendor(job(acService, { bookingState: 'to_book', booker: 'agent', bookingVendorId: 'v2' }), vendors),
    ).toBeNull()
  })
  it('offers nothing on an archived Job', () => {
    expect(rowCallVendor(job(chimney, { usualVendorId: 'v1', maintenanceArchived: true }), vendors)).toBeNull()
  })
})

describe('agendaRow', () => {
  const now = new Date('2026-11-08T12:00:00')
  const row = (changes: Partial<Task>) => agendaRow(job(airFilter, changes), today, now)
  it('keeps the separate DIY/Pro and area fields out of booking and waiting text', () => {
    expect(row({ due: today })).toEqual({ meta: '', date: 'Today', status: 'due_today' })
    expect(row({ due: '2027-04-01' })).toMatchObject({ meta: '', date: 'Apr 1, 2027' })
    expect(agendaRow(job(heater), today, now).meta).toBe('')
  })
  it('keeps overdue and due dates visible alongside booking status', () => {
    expect(row({ due: '2026-11-07', bookingState: 'booked', dueTime: '09:00' })).toEqual({
      meta: 'Booked · 9 AM',
      date: '1 day late',
      status: 'overdue',
    })
    expect(row({ due: '2026-11-05', bookingState: 'to_book', booker: 'brandon' })).toMatchObject({
      meta: 'To book',
      date: '3 days late',
    })
    expect(
      row({ due: '2026-11-11', bookingState: 'to_book', booker: 'agent', bookingBy: 'House agent' }),
    ).toMatchObject({ meta: 'House agent booking', date: 'Nov 11' })
  })
  it('shows waiting and follow-up alongside the date', () => {
    expect(
      row({
        due: '2026-11-20',
        waitingSince: '2026-11-05T12:00:00.000Z',
        waitingOn: 'Plumber',
        followUp: '2026-11-10',
      }),
    ).toMatchObject({ meta: 'Waiting on Plumber · 3 days · Follow up Tue, Nov 10', date: 'Nov 20' })
  })
  it('distinguishes an unset interval from an unset date and suppresses archived bookings', () => {
    expect(row({ due: null }).date).toBe('Set date')
    expect(agendaRow(job('Full professional home inspection', { due: null }), today, now).date).toBe('Set interval')
    expect(row({ maintenanceArchived: true, bookingState: 'to_book' })).toEqual({ meta: '', date: 'Archived' })
    const pending = maintenanceGroups([doneOn(seed[0], today)])[0]
    expect(agendaRow(pending, today, now).date).toBe('Scheduling next…')
  })
})

describe('futureAgenda', () => {
  it('keeps tomorrow through day 14 visible and groups later jobs in date order by month and year', () => {
    const dates = ['2027-11-23', '2026-11-23', '2026-11-09', '2026-11-22', '2026-11-26', '2027-01-05', today, null]
    const tasks = dates.map((due, i) => ({ ...seed[i], due }))
    const coming = maintenanceSections(tasks, today).coming
    const { soon, later } = futureAgenda(coming, today)
    expect(soon).toEqual(coming.slice(0, 2))
    expect(soon.map((group) => group.current?.due)).toEqual(['2026-11-09', '2026-11-22'])
    expect(later).toEqual([
      ['November 2026', coming.slice(2, 4)],
      ['January 2027', [coming[4]]],
      ['November 2027', [coming[5]]],
    ])
  })

  it('moves a later job into the visible list as the day changes', () => {
    const coming = [job(airFilter, { due: '2026-11-23' })]
    expect(futureAgenda(coming, today).soon).toEqual([])
    expect(futureAgenda(coming, '2026-11-09')).toEqual({ soon: coming, later: [] })
  })
})

it('groups history by completion month and year without losing undated entries', () => {
  const entries = ['2026-11-08', '2026-11-01', '2025-11-08', ''].map((day) => doneOn(seed[0], day))
  expect(historyMonths(entries)).toEqual([
    ['November 2026', entries.slice(0, 2)],
    ['November 2025', [entries[2]]],
    ['Other completions', [entries[3]]],
  ])
})

describe('maintenanceFilterChips', () => {
  const chips = (tasks: Task[]) => maintenanceFilterChips(maintenanceGroups(tasks), maintenanceSections(tasks, today))
  it('counts active jobs and those needing dates, with no count on Archived while nothing is archived', () => {
    expect(chips(seed)).toEqual([
      { id: 'active', label: 'Active', count: 27 },
      { id: 'needs', label: 'Needs dates', count: 17 },
      { id: 'archived', label: 'Archived', count: null },
    ])
  })
  it('counts archived jobs and leaves them out of the other two', () => {
    // Two undated jobs and one dated (seasonal) job archived.
    const undated = seed
      .filter((t) => !t.due)
      .slice(0, 2)
      .map((t) => t.id)
    const dated = seed.find((t) => t.due)!.id
    const tasks = seed.map((t) => (undated.includes(t.id) || t.id === dated ? { ...t, maintenanceArchived: true } : t))
    expect(chips(tasks)).toEqual([
      { id: 'active', label: 'Active', count: 24 },
      { id: 'needs', label: 'Needs dates', count: 15 },
      { id: 'archived', label: 'Archived', count: 3 },
    ])
  })
  it('shows Needs dates 0 once every active job has a date', () => {
    expect(chips(seed.map((t) => ({ ...t, due: '2026-12-01' })))[1]).toEqual({
      id: 'needs',
      label: 'Needs dates',
      count: 0,
    })
  })
})
