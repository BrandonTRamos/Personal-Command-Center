import { describe, expect, it } from 'vitest'
import type { Briefing } from '../data/types'
import { briefingMeta, dayLabel, groupBriefings, prepareBriefing } from './briefings'

describe('prepareBriefing', () => {
  it('adds the safety rules at the top of <head>', () => {
    const out = prepareBriefing('<!doctype html><html><head><title>T</title></head><body></body></html>')
    expect(out.startsWith('<!doctype html><html><head><meta http-equiv="Content-Security-Policy"')).toBe(true)
    expect(out).toContain("default-src 'none'")
    expect(out).toContain('<base target="_blank">')
    expect(out.indexOf('<base')).toBeLessThan(out.indexOf('<title>'))
  })

  it('is not fooled by <header>', () => {
    const out = prepareBriefing('<html><body><header>Top</header></body></html>')
    expect(out.startsWith('<html><head><meta')).toBe(true)
    expect(out).toContain('<header>Top</header>')
  })

  it('keeps the doctype first when there is no <html> or <head>', () => {
    expect(prepareBriefing('<!DOCTYPE html><p>Hi</p>').startsWith('<!DOCTYPE html><meta')).toBe(true)
    expect(prepareBriefing('<p>Hi</p>').startsWith('<meta')).toBe(true)
  })
})

describe('grouping and labels', () => {
  const now = new Date(2026, 9, 22, 22, 0)
  const b = (id: string, at: Date): Briefing => ({ id, title: id, source: 'Grokbot', publishedAt: at.toISOString() })
  const list = [
    b('mon', new Date(2026, 9, 19, 18, 0)),
    b('tonight', new Date(2026, 9, 22, 21, 45)),
    b('yesterday', new Date(2026, 9, 21, 7, 30)),
    b('this morning', new Date(2026, 9, 22, 7, 0)),
  ]

  it('groups newest first by day', () => {
    expect(groupBriefings(list, now).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Today', ['tonight', 'this morning']],
      ['Yesterday', ['yesterday']],
      ['Mon, Oct 19', ['mon']],
    ])
  })

  it('words the day and the agent line', () => {
    expect(dayLabel(new Date(2026, 9, 22, 1, 0), now)).toBe('Today')
    expect(briefingMeta(list[1], now)).toBe('Grokbot · 9:45 PM')
    expect(briefingMeta(list[2], now)).toBe('Grokbot · Yesterday, 7:30 AM')
  })
})
