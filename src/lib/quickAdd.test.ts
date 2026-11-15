import { describe, expect, it } from 'vitest'
import { chooseDue, initialDue, quickAddDue } from './quickAdd'

describe('Quick add due date', () => {
  it('follows today while untouched, so it moves on after midnight', () => {
    const choice = initialDue()
    expect(quickAddDue(choice, '2026-11-15')).toBe('2026-11-15')
    expect(quickAddDue(choice, '2026-11-16')).toBe('2026-11-16')
  })

  it('keeps a date the user picked', () => {
    const choice = chooseDue('2026-11-20')
    expect(quickAddDue(choice, '2026-11-15')).toBe('2026-11-20')
    expect(quickAddDue(choice, '2026-11-16')).toBe('2026-11-20')
  })

  it('keeps No date', () => {
    expect(quickAddDue(chooseDue(''), '2026-11-16')).toBe('')
  })

  it('keeps today’s date when it was picked on purpose', () => {
    const choice = chooseDue('2026-11-15')
    expect(quickAddDue(choice, '2026-11-15')).toBe('2026-11-15')
    expect(quickAddDue(choice, '2026-11-16')).toBe('2026-11-15')
  })
})
