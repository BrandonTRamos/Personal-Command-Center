import { describe, expect, it } from 'vitest'
import type { HomeFact, Task, Vendor } from '../data/types'
import { maintenanceGroups, maintenanceSections, maintenanceSeed, type MaintenanceGroup } from './maintenance'
import { checklistFilterChips, houseHero, houseSetupPrompt, houseSummary, rowCallVendor, rowHomeFactHint, rowMetaLine, rowStatusPills, seasonalRhythm } from './houseView'

const today = '2026-11-08'
const seed = maintenanceSeed(today)
const summary = (tasks: Task[], day = today) => houseSummary(maintenanceGroups(tasks), maintenanceSections(tasks, day))

describe('houseSummary', () => {
  it('describes the checklist before anything is imported', () => {
    expect(summary([])).toBe('27-job home maintenance checklist')
  })
  it('counts active jobs and those still needing a first date', () => {
    expect(summary(seed)).toBe('27 active jobs · 17 need dates')
  })
  // Every job dated, so the second part falls through to overdue, then due today, then All scheduled.
  const dated = (due: (i: number) => string) => seed.map((t, i) => ({ ...t, due: due(i) }))
  it('says what is overdue once everything has a date', () => {
    expect(summary(dated(i => i < 2 ? '2026-11-01' : i < 5 ? today : '2026-12-01'))).toBe('27 active jobs · 2 overdue')
  })
  it('says what is due today when nothing is overdue', () => {
    expect(summary(dated(i => i < 3 ? today : '2026-12-01'))).toBe('27 active jobs · 3 due today')
  })
  it('says All scheduled when every active job is dated and ahead', () => {
    expect(summary(dated(() => '2026-12-01'))).toBe('27 active jobs · All scheduled')
  })
  it('uses the singular for one job and one undated job', () => {
    expect(summary([{ ...seed[0], due: null }])).toBe('1 active job · 1 needs a date')
  })
  it('leaves archived jobs out of the active count', () => {
    const tasks = dated(() => '2026-12-01').map((t, i) => i < 7 ? { ...t, maintenanceArchived: true } : t)
    expect(summary(tasks)).toBe('20 active jobs · All scheduled')
  })
})

// A completed occurrence of a seed job on `doneAt` (due that day unless `due` says otherwise), kept in its history beside the open one.
const doneOn = (task: Task, doneAt: string, due = doneAt): Task => ({ ...task, id: `${task.id}:${doneAt}`, done: true, doneAt, due })
const spring = seed.filter(t => t.maintenanceFrequency === 'Spring')
const fall = seed.filter(t => t.maintenanceFrequency === 'Fall')
const rhythm = (tasks: Task[], day: string) => seasonalRhythm(maintenanceGroups(tasks), day)

describe('seasonalRhythm', () => {
  it('counts Fall jobs done this cycle in the fall', () => {
    const tasks = [...seed, ...fall.slice(0, 3).map(t => doneOn(t, '2026-10-04'))]
    expect(rhythm(tasks, today)).toEqual({ label: 'Fall rhythm', done: 3, total: 5, percent: 60 })
  })
  it('starts each Fall cycle at 0% and reaches 100% with every Fall job done', () => {
    expect(rhythm(seed, '2026-09-01')).toEqual({ label: 'Fall rhythm', done: 0, total: 5, percent: 0 })
    const tasks = [...seed, ...fall.map(t => doneOn(t, '2026-09-20'))]
    expect(rhythm(tasks, '2026-12-31')).toMatchObject({ done: 5, total: 5, percent: 100 })
  })
  it('keeps counting last fall in January and February', () => {
    const tasks = [...seed, ...fall.slice(0, 2).map(t => doneOn(t, '2026-10-04')), doneOn(fall[2], '2027-02-10')]
    expect(rhythm(tasks, '2027-01-15')).toEqual({ label: 'Fall rhythm', done: 3, total: 5, percent: 60 })
    expect(rhythm(tasks, '2027-02-28')).toMatchObject({ label: 'Fall rhythm', done: 3 })
  })
  it('counts a Fall job done up to 90 days early, from July, but not one from last year', () => {
    const tasks = [...seed, doneOn(fall[0], '2026-07-05'), doneOn(fall[1], '2025-10-01'), doneOn(fall[2], '2026-06-30')]
    expect(rhythm(tasks, '2026-10-01')).toMatchObject({ done: 1, total: 5 })
  })
  it('counts Spring jobs from March to August, including ones done early in the year', () => {
    const tasks = [...seed, doneOn(spring[0], '2027-01-05'), doneOn(spring[1], '2027-04-02'), doneOn(spring[2], '2026-12-20')]
    expect(rhythm(tasks, '2027-03-01')).toEqual({ label: 'Spring rhythm', done: 2, total: 5, percent: 40 })
    expect(rhythm(tasks, '2027-08-31')).toMatchObject({ label: 'Spring rhythm', done: 2 })
  })
  it('only counts the season it is, not the other season’s work', () => {
    const tasks = [...seed, ...spring.map(t => doneOn(t, '2026-04-02'))]
    expect(rhythm(tasks, '2026-10-01')).toMatchObject({ label: 'Fall rhythm', done: 0, total: 5 })
  })
  it('doesn’t count last season’s occurrence finished late, which is due again this season', () => {
    // Last spring's, due Apr 1, 2026, done Feb 10, 2027: the next one is due Apr 1, 2027, so this spring isn't done.
    const lateSpring = [...seed, doneOn(spring[0], '2027-02-10', '2026-04-01'), doneOn(spring[1], '2027-02-10', '2027-04-01')]
    expect(rhythm(lateSpring, '2027-03-15')).toMatchObject({ label: 'Spring rhythm', done: 1 })
    // Last fall's, due Oct 1, 2025, done Jul 20, 2026.
    const lateFall = [...seed, doneOn(fall[0], '2026-07-20', '2025-10-01'), doneOn(fall[1], '2026-07-20', '2026-10-01')]
    expect(rhythm(lateFall, '2026-09-15')).toMatchObject({ label: 'Fall rhythm', done: 1 })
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

const hero = (tasks: Task[], day = today) => houseHero(maintenanceGroups(tasks), maintenanceSections(tasks, day), day)

describe('houseHero', () => {
  it('leads with what needs attention, also on Today and Tasks', () => {
    const tasks = seed.map((t, i) => i === 0 ? { ...t, due: '2026-11-01' } : t)
    expect(hero(tasks)).toEqual({ headline: '1 job needs attention', detail: '1 overdue · Also in Today and Tasks', clear: false })
    const more = seed.map((t, i) => i < 2 ? { ...t, due: '2026-11-01' } : i < 5 ? { ...t, due: today } : t)
    expect(hero(more)).toEqual({ headline: '5 jobs need attention', detail: '2 overdue · 3 due today · Also in Today and Tasks', clear: false })
  })
  it('names the next date when nothing is due', () => {
    const tasks = seed.map((t, i) => i === 0 ? { ...t, due: '2026-12-09' } : t)
    expect(hero(tasks)).toMatchObject({ headline: 'Your next jobs are lined up.', detail: '27 active jobs · Next up Wed, Dec 9' })
    expect(hero(tasks, '2025-12-01').detail).toBe('27 active jobs · Next up Wed, Dec 9, 2026')
  })
  it('asks for a first date when nothing is dated', () => {
    expect(hero([{ ...seed[0], due: null }])).toEqual({ headline: 'Start with a first date.', detail: '1 active job', clear: false })
  })
  it('is all clear only with nothing overdue, due today or needing a first date', () => {
    // 17 jobs still need a first date.
    expect(hero(seed.map((t, i) => i === 0 ? { ...t, due: '2026-12-09' } : t)).clear).toBe(false)
    expect(hero(seed.map(t => ({ ...t, due: '2026-12-09' })))).toEqual({ headline: 'Your next jobs are lined up.', detail: '27 active jobs · Next up Wed, Dec 9', clear: true })
    expect(hero([]).clear).toBe(true)
  })
})

describe('houseSetupPrompt', () => {
  const prompt = (tasks: Task[]) => houseSetupPrompt(maintenanceSections(tasks, today))
  it('counts the jobs needing a first date', () => {
    expect(prompt(seed)).toBe('17 jobs need a first date')
    expect(prompt([{ ...seed[0], due: null }])).toBe('1 job needs a first date')
  })
  it('is null once every job has a date', () => {
    expect(prompt(seed.map(t => ({ ...t, due: '2026-12-01' })))).toBeNull()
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

const fact = (id: string, label: string, value: string, area: string): HomeFact => ({ id, label, value, area })
const facts: HomeFact[] = [
  fact('hf1', 'Furnace filter size', '16×25×1', 'Heating & cooling'),
  fact('hf2', 'Furnace model', 'Carrier 59SC5, installed 2018', 'Heating & cooling'),
  fact('hf3', 'Water heater', 'Rheem 50 gal gas, installed 2019', 'Plumbing / water heater'),
  fact('hf4', 'Wood-burning fireplace', 'Yes', 'Fireplace / chimney'),
]
const task = (title: string) => seed.find(t => t.title === title)!

describe('rowHomeFactHint', () => {
  it('picks the fact sharing a word with the title and shortens a size', () => {
    expect(rowHomeFactHint(task(airFilter), facts)).toBe('Filter 16×25×1')
  })
  it('leaves out facts that share no word with the title when the area has several', () => {
    expect(rowHomeFactHint(task(acService), facts)).toBeNull()
  })
  it('uses an area’s only fact, cut before its first comma', () => {
    expect(rowHomeFactHint(task(heater), facts)).toBe('Rheem 50 gal gas')
  })
  it('never shows a bare Yes or No', () => {
    expect(rowHomeFactHint(task(chimney), facts)).toBeNull()
    expect(rowHomeFactHint(task(chimney), [fact('a', 'Chimney cap', 'No', 'Fireplace / chimney')])).toBeNull()
  })
  it('is null when the area has no facts, and matches the area ignoring case', () => {
    expect(rowHomeFactHint(task(airFilter), [])).toBeNull()
    expect(rowHomeFactHint(task(airFilter), [fact('a', 'Filter size', '20×20×1', 'heating & COOLING')])).toBe('Filter 20×20×1')
  })
  it('cuts a long value only at a comma and space, not inside a number', () => {
    const tank = fact('a', 'Tank', '2,400 gallon cistern, buried', 'Plumbing / water heater')
    expect(rowHomeFactHint(task(heater), [tank])).toBe('2,400 gallon cistern')
    const area = fact('a', 'Floor area', '2,400 square feet', 'Plumbing / water heater')
    expect(rowHomeFactHint(task(heater), [area])).toBe('2,400 square feet')
  })
  it('matches a title word appearing inside the fact, such as filter in Filters', () => {
    const several = [fact('a', 'Filters', '16×25×1', 'Heating & cooling'), fact('b', 'Thermostat', 'Nest', 'Heating & cooling')]
    expect(rowHomeFactHint(task(airFilter), several)).toBe('Filters: 16×25×1')
  })
  it('caps a long value on a word boundary', () => {
    const long = fact('a', 'Water heater', 'Bradford White tankless condensing unit', 'Plumbing / water heater')
    expect(rowHomeFactHint(task(heater), [long])).toBe('Bradford White tankless…')
  })
  it('labels a short value that isn’t a size', () => {
    const brand = fact('a', 'Panel brand', 'Square D', 'Electrical')
    expect(rowHomeFactHint(task('Look at the breaker box'), [brand])).toBe('Panel brand: Square D')
  })
})

describe('rowMetaLine', () => {
  it('shows the area, how often and a matching fact', () => {
    expect(rowMetaLine(job(airFilter), vendors, facts)).toEqual({ base: 'Heating & cooling · Monthly', fact: 'Filter 16×25×1' })
    expect(rowMetaLine(job(heater), vendors, facts)).toEqual({ base: 'Plumbing / water heater · Yearly', fact: 'Rheem 50 gal gas' })
    expect(rowMetaLine(job(acService), vendors, facts)).toEqual({ base: 'Heating & cooling · Spring', fact: null })
  })
  it('names the booked, else usual, vendor in place of a fact', () => {
    const booked = job(chimney, { bookingState: 'booked', due: '2026-11-11', dueTime: '09:00', bookingVendorId: 'v3', usualVendorId: 'v1' })
    expect(rowMetaLine(booked, vendors, facts)).toEqual({ base: 'Fireplace / chimney · Fall · Chimney Sweeps of Maine', fact: null })
    expect(rowMetaLine(job(airFilter, { usualVendorId: 'v2' }), vendors, facts)).toEqual({ base: 'Heating & cooling · Monthly · Pine State Heating & Air', fact: null })
  })
  it('names the vendor even while an agent arranges the booking, though there is no Call button', () => {
    const agent = job(acService, { bookingState: 'to_book', booker: 'agent', bookingVendorId: 'v2' })
    expect(rowMetaLine(agent, vendors, facts).base).toBe('Heating & cooling · Spring · Pine State Heating & Air')
  })
  it('leaves the vendor off an archived Job', () => {
    expect(rowMetaLine(job(airFilter, { usualVendorId: 'v2', maintenanceArchived: true }), vendors, facts)).toEqual({ base: 'Heating & cooling · Monthly', fact: 'Filter 16×25×1' })
  })
})

const now = new Date('2026-11-08T12:00:00')
const pills = (group: MaintenanceGroup) => rowStatusPills(group, today, now)
const labels = (group: MaintenanceGroup) => pills(group).map(p => p.label)

describe('rowStatusPills', () => {
  it('shows an overdue Job’s date in red, then who does it', () => {
    expect(pills(job(airFilter, { due: '2026-11-01' }))).toEqual([
      { id: 'overdue', label: 'Overdue · Nov 1', tone: 'over' },
      { id: 'who', label: 'DIY', tone: 'neutral' },
    ])
  })
  it('shows a Booked appointment with a check', () => {
    expect(pills(job(chimney, { bookingState: 'booked', due: '2026-11-11', dueTime: '09:00', bookingVendorId: 'v3' }))).toEqual([
      { id: 'booked', label: 'Booked · Wed, Nov 11 · 9 AM', tone: 'booked', icon: 'check' },
      { id: 'who', label: 'Pro', tone: 'neutral' },
    ])
  })
  it('names the agent arranging a booking with a spark, and says To book when it’s Brandon’s to arrange', () => {
    expect(pills(job(acService, { bookingState: 'to_book', booker: 'agent', bookingBy: 'House agent', due: '2027-04-01' }))[0])
      .toEqual({ id: 'booking', label: 'House agent booking', tone: 'agent', icon: 'spark' })
    expect(labels(job(acService, { bookingState: 'to_book', booker: 'agent', due: '2027-04-01' }))).toEqual(['Agent booking', 'Pro'])
    expect(pills(job(acService, { bookingState: 'to_book', booker: 'brandon', due: '2027-04-01' }))[0])
      .toEqual({ id: 'booking', label: 'To book', tone: 'wait' })
  })
  it('keeps Overdue beside To book or a Booked appointment that has passed', () => {
    expect(labels(job(acService, { bookingState: 'to_book', booker: 'brandon', due: '2026-11-01' }))).toEqual(['Overdue · Nov 1', 'To book', 'Pro'])
    expect(labels(job(chimney, { bookingState: 'booked', due: '2026-11-06', dueTime: '09:00' }))).toEqual(['Overdue · Nov 6', 'Booked · Fri, Nov 6 · 9 AM', 'Pro'])
  })
  it('says when an unbooked Job is due, with the year when it isn’t this year', () => {
    expect(pills(job(airFilter, { due: today }))[0]).toEqual({ id: 'due', label: 'Due today', tone: 'wait' })
    expect(pills(job(airFilter, { due: '2026-11-12' }))[0]).toEqual({ id: 'due', label: 'Due Nov 12', tone: 'neutral' })
    expect(labels(job(acService, { due: '2027-04-01' }))[0]).toBe('Due Apr 1, 2027')
  })
  it('asks for a date, or for an interval on an every-few-years Job', () => {
    expect(pills(job(airFilter, { due: null }))[0]).toEqual({ id: 'due', label: 'Needs date', tone: 'neutral' })
    expect(labels(job('Full professional home inspection', { due: null }))).toEqual(['Needs interval', 'Pro'])
    expect(labels(job('Full professional home inspection', { due: null, repeat: 'FREQ=YEARLY;INTERVAL=4' }))[0]).toBe('Needs date')
  })
  it('shows who a Job is waiting on, and its follow-up day as a pill of its own', () => {
    const waiting = job(chimney, { due: '2026-11-20', waitingSince: '2026-11-05T12:00:00.000Z', waitingOn: 'Plumber', followUp: '2026-11-10' })
    expect(pills(waiting)).toEqual([
      { id: 'due', label: 'Due Nov 20', tone: 'neutral' },
      { id: 'waiting', label: 'Waiting on Plumber · 3 days', tone: 'wait' },
      { id: 'follow-up', label: 'Follow up Tue, Nov 10', tone: 'wait' },
      { id: 'who', label: 'Pro', tone: 'neutral' },
    ])
    expect(labels(job(chimney, { due: '2026-11-20', waitingSince: '2026-11-08T09:00:00.000Z' }))).toEqual(['Due Nov 20', 'Waiting · since today', 'Pro'])
  })
  it('shows mixed imported labels as they are', () => {
    expect(labels(job(heater, { due: '2026-12-01' }))).toEqual(['Due Dec 1', 'DIY or Pro'])
  })
  it('says Archived alone, without a due date, booking or waiting', () => {
    expect(labels(job(airFilter, { due: '2026-11-01', maintenanceArchived: true, bookingState: 'to_book', waitingSince: '2026-11-05T12:00:00.000Z' }))).toEqual(['Archived', 'DIY'])
  })
  it('says Scheduling next… while the next occurrence waits on a retry', () => {
    const done = { ...task(airFilter), done: true, doneAt: '2026-11-01', maintenanceError: 'failed' }
    const group = maintenanceGroups([done]).find(g => g.id === done.maintenanceId)!
    expect(group.pending).toBe(true)
    expect(pills(group)).toEqual([{ id: 'pending', label: 'Scheduling next…', tone: 'wait' }, { id: 'who', label: 'DIY', tone: 'neutral' }])
  })
})

describe('checklistFilterChips', () => {
  const chips = (tasks: Task[]) => checklistFilterChips(maintenanceGroups(tasks), maintenanceSections(tasks, today))
  it('counts active jobs and those needing dates, with no count on Archived while nothing is archived', () => {
    expect(chips(seed)).toEqual([
      { id: 'active', label: 'All active', count: 27 },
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
      { id: 'active', label: 'All active', count: 24 },
      { id: 'needs', label: 'Needs dates', count: 15 },
      { id: 'archived', label: 'Archived', count: 3 },
    ])
  })
  it('shows Needs dates 0 once every active job has a date', () => {
    expect(chips(seed.map(t => ({ ...t, due: '2026-12-01' })))[1]).toEqual({ id: 'needs', label: 'Needs dates', count: 0 })
  })
})
