import { describe, expect, it } from 'vitest'
import { MOBILE_TABS, TABS, mobileTabOf } from './tabs'

describe('phone tab bar', () => {
  it('has five tabs, with Briefings kept in the bar', () => {
    expect(MOBILE_TABS.map((t) => t.label)).toEqual(['Today', 'Calendar', 'Tasks', 'Briefings', 'More'])
  })

  it('leaves the desktop sidebar tabs as they were', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Today', 'Calendar', 'Tasks', 'House', 'Briefings'])
  })

  it('keeps More selected on every page reached through More', () => {
    for (const page of ['more', 'notes', 'house', 'orders', 'netWorth', 'aws'] as const) expect(mobileTabOf(page)).toBe('more')
  })

  it('selects the page itself for the bar’s other tabs', () => {
    for (const page of ['today', 'calendar', 'tasks', 'briefings'] as const) expect(mobileTabOf(page)).toBe(page)
  })
})
