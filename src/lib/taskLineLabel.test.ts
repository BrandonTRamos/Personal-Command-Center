import { describe, expect, it } from 'vitest'
import { taskLineLabel } from './taskLineLabel'

// A Monday.
const now = new Date(2026, 11, 21, 9, 40)
const line = { title: 'Book dentist', due: '2026-12-22', parts: [] }

describe('taskLineLabel', () => {
  it('says the day, time and category that will be saved', () => {
    expect(taskLineLabel({ ...line, dueTime: '15:00', category: 'Health' }, now)).toBe('Tue, Dec 22 · 3 PM · Health')
  })

  it('leaves out what the line doesn’t have', () => {
    expect(taskLineLabel(line, now)).toBe('Tue, Dec 22')
    expect(taskLineLabel({ ...line, category: 'Health' }, now)).toBe('Tue, Dec 22 · Health')
  })

  it('adds the year when it isn’t this one', () => {
    expect(taskLineLabel({ ...line, due: '2027-01-05' }, now)).toBe('Tue, Jan 5, 2027')
  })

  it('asks for the task when only a date or time was typed', () => {
    expect(taskLineLabel({ ...line, title: '' }, now)).toBe('Type what needs doing')
  })
})
