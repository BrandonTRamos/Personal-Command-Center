import { describe, expect, it } from 'vitest'
import { isISODate, monthsBefore } from './dates'

describe('isISODate', () => {
  it('takes only real YYYY-MM-DD days', () => {
    expect(isISODate('2026-11-20')).toBe(true)
    expect(isISODate('2028-02-29')).toBe(true)
    for (const bad of ['2026-02-29', '2026-11-31', '2026-13-01', '2026-00-10', '2026-1-5', '20261120', '', 'soon'])
      expect(isISODate(bad)).toBe(false)
  })
})

describe('monthsBefore', () => {
  it('goes back across a year boundary', () => {
    expect(monthsBefore('2026-01-15', 1)).toBe('2025-12-15')
    expect(monthsBefore('2026-02-15', 3)).toBe('2025-11-15')
    expect(monthsBefore('2026-12-06', 12)).toBe('2025-12-06')
  })

  it('clamps to the end of a shorter month, leap years included', () => {
    expect(monthsBefore('2026-03-31', 1)).toBe('2026-02-28')
    expect(monthsBefore('2028-03-31', 1)).toBe('2028-02-29')
    expect(monthsBefore('2026-05-31', 3)).toBe('2026-02-28')
    expect(monthsBefore('2028-02-29', 12)).toBe('2027-02-28')
  })
})
