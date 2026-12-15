import { describe, expect, it } from 'vitest'
import type { Task, Vendor } from '../data/types'
import { maintenanceGroups, maintenanceSections, maintenanceSeed, type MaintenanceGroup } from './maintenance'
import { agendaRow, futureAgenda, maintenanceFilterChips, historyMonths, rowCallVendor, seasonalRhythm } from './houseView'

const today = '2026-11-08'
const seed = maintenanceSeed(today)
// A completed occurrence of a seed job on `doneAt` (due that day unless `due` says otherwise), kept in its history beside the open one.
const doneOn = (task: Task, doneAt: string, due = doneAt): Task => ({ ...task, id: `${task.id}:${doneAt}`, done: true, doneAt, due })
const spring = seed.filter(t => t.maintenanceFrequency === 'Spring')
const fall = seed.filter(t => t.maintenanceFrequency === 'Fall')
const rhythm = (tasks: Task[], day: string) => seasonalRhythm(maintenanceGroups(tasks), day)

describe('seasonalRhythm', () => {
  it('counts Fall jobs done this cycle in the fall', () => {
    const tasks = [...seed, ...fall.slice(0, 3).map(t => doneOn(t, '2026-10-04'))]
    expect(rhythm(tasks, today)).toEqual({ label: 'Fall upkeep', done: 3, total: 5, percent: 60 })
  })
  it('starts each Fall cycle at 0% and reaches 100% with every Fall job done', () => {
    expect(rhythm(seed, '2026-09-01')).toEqual({ label: 'Fall upkeep', done: 0, total: 5, percent: 0 })
    const tasks = [...seed, ...fall.map(t => doneOn(t, '2026-09-20'))]
    expect(rhythm(tasks, '2026-12-31')).toMatchObject({ done: 5, total: 5, percent: 100 })
  })
  it('keeps counting last fall in January and February', () => {
    const tasks = [...seed, ...fall.slice(0, 2).map(t => doneOn(t, '2026-10-04')), doneOn(fall[2], '2027-02-10')]
    expect(rhythm(tasks, '2027-01-15')).toEqual({ label: 'Fall upkeep', done: 3, total: 5, percent: 60 })
    expect(rhythm(tasks, '2027-02-28')).toMatchObject({ label: 'Fall upkeep', done: 3 })
  })
  it('counts a Fall job done up to 90 days early, from July, but not one from last year', () => {
    const tasks = [...seed, doneOn(fall[0], '2026-07-05'), doneOn(fall[1], '2025-10-01'), doneOn(fall[2], '2026-06-30')]
    expect(rhythm(tasks, '2026-10-01')).toMatchObject({ done: 1, total: 5 })
  })
  it('counts Spring jobs from March to August, including ones done early in the year', () => {
    const tasks = [...seed, doneOn(spring[0], '2027-01-05'), doneOn(spring[1], '2027-04-02'), doneOn(spring[2], '2026-12-20')]
    expect(rhythm(tasks, '2027-03-01')).toEqual({ label: 'Spring upkeep', done: 2, total: 5, percent: 40 })
    expect(rhythm(tasks, '2027-08-31')).toMatchObject({ label: 'Spring upkeep', done: 2 })
  })
  it('only counts the season it is, not the other season’s work', () => {
    const tasks = [...seed, ...spring.map(t => doneOn(t, '2026-04-02'))]
    expect(rhythm(tasks, '2026-10-01')).toMatchObject({ label: 'Fall upkeep', done: 0, total: 5 })
  })
  it('doesn’t count last season’s occurrence finished late, which is due again this season', () => {
    // Last spring's, due Apr 1, 2026, done Feb 10, 2027: the next one is due Apr 1, 2027, so this spring isn't done.
    const lateSpring = [...seed, doneOn(spring[0], '2027-02-10', '2026-04-01'), doneOn(spring[1], '2027-02-10', '2027-04-01')]
    expect(rhythm(lateSpring, '2027-03-15')).toMatchObject({ label: 'Spring upkeep', done: 1 })
    // Last fall's, due Oct 1, 2025, done Jul 20, 2026.
    const lateFall = [...seed, doneOn(fall[0], '2026-07-20', '2025-10-01'), doneOn(fall[1], '2026-07-20', '2026-10-01')]
    expect(rhythm(lateFall, '2026-09-15')).toMatchObject({ label: 'Fall upkeep', done: 1 })
  })
  it('counts one Booked or moved up to 90 days before its Anchor day as this season’s', () => {
    const early = [...seed, doneOn(spring[0], '2027-01-10', '2027-01-10'), doneOn(spring[1], '2026-12-20', '2026-12-20')]
    expect(rhythm(early, '2027-03-15')).toMatchObject({ done: 1 })
  })
  it('leaves archived seasonal jobs out of the count', () => {
    const tasks = seed.map(t => t.id === fall[0].id ? { ...t, maintenanceArchived: true } : t)
    expect(rhythm(tasks, today)).toMatchObject({ total: 4 })
  })
  it('falls back to schedule coverage when every job of the season is archived', () => {
    const tasks = seed.map(t => t.maintenanceFrequency === 'Fall' ? { ...t, maintenanceArchived: true } : t)
    // 5 Spring jobs are dated; the other 17 active ones still need a date.
    expect(rhythm(tasks, today)).toEqual({ label: 'Schedule coverage', done: 5, total: 22, percent: 23 })
  })
  it('is null with no active jobs', () => {
    expect(rhythm([], today)).toBeNull()
    expect(rhythm(seed.map(t => ({ ...t, maintenanceArchived: true })), today)).toBeNull()
  })
})

// One Job's group from its open occurrence (plus optional history), as House builds it.
const job = (title: string, change: Partial<Task> = {}, history: Task[] = []): MaintenanceGroup => {
  const task = { ...seed.find(t => t.title === title)!, ...change }
  return maintenanceGroups([task, ...history]).find(g => g.id === task.maintenanceId)!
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
    expect(rowCallVendor(job(chimney, { bookingState: 'booked', due: '2026-11-11', dueTime: '09:00', bookingVendorId: 'v3', usualVendorId: 'v1' }), vendors)?.id).toBe('v3')
    expect(rowCallVendor(job(chimney, { usualVendorId: 'v1' }), vendors)?.id).toBe('v1')
    expect(rowCallVendor(job(chimney, { bookingState: 'to_book', booker: 'brandon', usualVendorId: 'v2' }), vendors)?.id).toBe('v2')
  })
  it('offers nothing without a vendor, or one without a phone number', () => {
    expect(rowCallVendor(job(chimney), vendors)).toBeNull()
    expect(rowCallVendor(job(chimney, { usualVendorId: 'v4' }), vendors)).toBeNull()
    expect(rowCallVendor(job(chimney, { usualVendorId: 'gone' }), vendors)).toBeNull()
  })
  it('offers nothing while an agent is arranging the booking', () => {
    expect(rowCallVendor(job(acService, { bookingState: 'to_book', booker: 'agent', bookingVendorId: 'v2' }), vendors)).toBeNull()
  })
  it('offers nothing on an archived Job', () => {
    expect(rowCallVendor(job(chimney, { usualVendorId: 'v1', maintenanceArchived: true }), vendors)).toBeNull()
  })
})

describe('agendaRow', () => {
  const now = new Date('2026-11-08T12:00:00')
  const row = (changes: Partial<Task>, desktop = true) => agendaRow(job(airFilter, changes), today, now, desktop)
  it('aligns the date independently from the job description, adding area on phones', () => {
    expect(row({ due: today })).toEqual({ meta: 'DIY', date: 'Today', status: 'due_today' })
    expect(row({ due: '2027-04-01' }, false)).toMatchObject({ meta: 'Heating & cooling · DIY', date: 'Apr 1, 2027' })
    expect(agendaRow(job(heater), today, now, true).meta).toBe('DIY or Pro')
  })
  it('keeps overdue and due dates visible alongside booking status', () => {
    expect(row({ due: '2026-11-07', bookingState: 'booked', dueTime: '09:00' })).toEqual({ meta: 'Booked · 9 AM', date: '1 day late', status: 'overdue' })
    expect(row({ due: '2026-11-05', bookingState: 'to_book', booker: 'brandon' })).toMatchObject({ meta: 'To book', date: '3 days late' })
    expect(row({ due: '2026-11-11', bookingState: 'to_book', booker: 'agent', bookingBy: 'House agent' })).toMatchObject({ meta: 'House agent booking', date: 'Nov 11' })
  })
  it('shows waiting and follow-up alongside the date', () => {
    expect(row({ due: '2026-11-20', waitingSince: '2026-11-05T12:00:00.000Z', waitingOn: 'Plumber', followUp: '2026-11-10' }))
      .toMatchObject({ meta: 'Waiting on Plumber · 3 days · Follow up Tue, Nov 10', date: 'Nov 20' })
  })
  it('distinguishes an unset interval from an unset date and suppresses archived bookings', () => {
    expect(row({ due: null }).date).toBe('Set date')
    expect(agendaRow(job('Full professional home inspection', { due: null }), today, now, true).date).toBe('Set interval')
    expect(row({ maintenanceArchived: true, bookingState: 'to_book' })).toEqual({ meta: 'DIY', date: 'Archived' })
    const pending = maintenanceGroups([doneOn(seed[0], today)])[0]
    expect(agendaRow(pending, today, now, true).date).toBe('Scheduling next…')
  })
})

describe('futureAgenda', () => {
  it('keeps tomorrow through day 14 visible and groups later jobs in date order by month and year', () => {
    const dates = ['2027-11-23', '2026-11-23', '2026-11-09', '2026-11-22', '2026-11-26', '2027-01-05', today, null]
    const tasks = dates.map((due, i) => ({ ...seed[i], due }))
    const coming = maintenanceSections(tasks, today).coming
    const { soon, later } = futureAgenda(coming, today)
    expect(soon).toEqual(coming.slice(0, 2))
    expect(soon.map(group => group.current?.due)).toEqual(['2026-11-09', '2026-11-22'])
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
  const entries = ['2026-11-08', '2026-11-01', '2025-11-08', ''].map(day => doneOn(seed[0], day))
  expect(historyMonths(entries)).toEqual([
    ['November 2026', entries.slice(0, 2)], ['November 2025', [entries[2]]], ['Other completions', [entries[3]]],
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
    const undated = seed.filter(t => !t.due).slice(0, 2).map(t => t.id)
    const dated = seed.find(t => t.due)!.id
    const tasks = seed.map(t => undated.includes(t.id) || t.id === dated ? { ...t, maintenanceArchived: true } : t)
    expect(chips(tasks)).toEqual([
      { id: 'active', label: 'Active', count: 24 },
      { id: 'needs', label: 'Needs dates', count: 15 },
      { id: 'archived', label: 'Archived', count: 3 },
    ])
  })
  it('shows Needs dates 0 once every active job has a date', () => {
    expect(chips(seed.map(t => ({ ...t, due: '2026-12-01' })))[1]).toEqual({ id: 'needs', label: 'Needs dates', count: 0 })
  })
})
