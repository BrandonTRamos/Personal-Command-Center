import { describe, expect, it } from 'vitest'
import { isISODate } from './dates'

describe('isISODate', () => {
  it('takes only real YYYY-MM-DD days', () => {
    expect(isISODate('2026-11-20')).toBe(true)
    expect(isISODate('2028-02-29')).toBe(true)
    for (const bad of ['2026-02-29', '2026-11-31', '2026-13-01', '2026-00-10', '2026-1-5', '20261120', '', 'soon']) expect(isISODate(bad)).toBe(false)
  })
})
