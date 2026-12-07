import { describe, expect, it } from 'vitest'
import type { Task } from '../data/types'
import { maintenanceGroups, maintenanceSections, maintenanceSeed } from './maintenance'
import { houseHero, houseSummary, seasonalRhythm } from './houseView'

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

// A completed occurrence of a seed job on `doneAt`, kept in its history beside the open one.
const doneOn = (task: Task, doneAt: string): Task => ({ ...task, id: `${task.id}:${doneAt}`, done: true, doneAt })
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
    expect(hero(tasks)).toEqual({ headline: '1 job needs attention', detail: '1 overdue · Also in Today and Tasks' })
    const more = seed.map((t, i) => i < 2 ? { ...t, due: '2026-11-01' } : i < 5 ? { ...t, due: today } : t)
    expect(hero(more)).toEqual({ headline: '5 jobs need attention', detail: '2 overdue · 3 due today · Also in Today and Tasks' })
  })
  it('names the next date when nothing is due', () => {
    const tasks = seed.map((t, i) => i === 0 ? { ...t, due: '2026-12-09' } : t)
    expect(hero(tasks)).toEqual({ headline: 'Your next jobs are lined up.', detail: '27 active jobs · Next up Wed, Dec 9' })
    expect(hero(tasks, '2025-12-01').detail).toBe('27 active jobs · Next up Wed, Dec 9, 2026')
  })
  it('asks for a first date when nothing is dated', () => {
    expect(hero([{ ...seed[0], due: null }])).toEqual({ headline: 'Start with a first date.', detail: '1 active job' })
  })
})
