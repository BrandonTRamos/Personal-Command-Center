import { describe, expect, it } from 'vitest'
import { mobileTabOf } from './tabs'

describe('phone tab bar', () => {
  it('keeps More selected on every page reached through More', () => {
    for (const page of ['more', 'notes', 'house', 'orders', 'netWorth', 'aws'] as const)
      expect(mobileTabOf(page)).toBe('more')
  })

  it('selects the page itself for the bar’s other tabs', () => {
    for (const page of ['today', 'calendar', 'tasks', 'briefings'] as const) expect(mobileTabOf(page)).toBe(page)
  })
})
