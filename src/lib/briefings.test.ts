import { describe, expect, it } from 'vitest'
import type { Briefing } from '../data/types'
import { briefingMeta, dayLabel, groupBriefings, prepareBriefing, splitBriefings } from './briefings'

describe('prepareBriefing', () => {
  it.each([
    '<!-- <head> --><html><head></head><body>Private briefing</body></html>',
    '<script>fetch("https://example.invalid")</script><html><head></head></html>',
    '<template><head></head></template><p>Private briefing</p>',
    '<title><head></title><p>Private briefing</p>',
  ])('enforces the policy before any untrusted markup: %s', (html) => {
    const out = prepareBriefing(html)
    expect(out.indexOf('<meta http-equiv="Content-Security-Policy"')).toBeLessThan(out.indexOf(html))
    expect(out).toContain("base-uri 'none'")
    expect(out).toContain("form-action 'none'")
  })

  it('adds the safety rules at the top of <head>', () => {
    const out = prepareBriefing('<!doctype html><html><head><title>T</title></head><body></body></html>')
    expect(out.startsWith('<!doctype html><html><head><meta http-equiv="Content-Security-Policy"')).toBe(true)
    expect(out).toContain("default-src 'none'")
    expect(out).toContain('<base target="_blank">')
    expect(out.indexOf('<base')).toBeLessThan(out.indexOf('<title>'))
  })

  it('keeps text the same size when an iPhone is turned, unless the page says otherwise', () => {
    const page = '<html><head><style>html{-webkit-text-size-adjust:none}</style></head><body>Hi</body></html>'
    const out = prepareBriefing(page)
    const rule = out.indexOf('<style>html{-webkit-text-size-adjust:100%;text-size-adjust:100%}</style>')
    expect(rule).toBeGreaterThan(out.indexOf('<meta http-equiv="Content-Security-Policy"'))
    expect(rule).toBeLessThan(out.indexOf(page))
  })

  it('is not fooled by <header>', () => {
    const out = prepareBriefing('<html><body><header>Top</header></body></html>')
    expect(out.startsWith('<!doctype html><html><head><meta')).toBe(true)
    expect(out).toContain('<header>Top</header>')
  })

  it('uses standards mode for complete documents and fragments', () => {
    expect(prepareBriefing('<!DOCTYPE html><p>Hi</p>').startsWith('<!doctype html><html><head><meta')).toBe(true)
    expect(prepareBriefing('<p>Hi</p>').startsWith('<!doctype html><html><head><meta')).toBe(true)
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

describe('splitBriefings', () => {
  const at = (h: number) => new Date(2026, 9, 22, h, 0).toISOString()
  const b = (id: string, h: number, category?: string, read = true): Briefing => ({
    id,
    title: id,
    source: 'Grokbot',
    publishedAt: at(h),
    category,
    readAt: read ? at(h + 1) : undefined,
  })

  it('keeps the newest three on top and files the rest by category, newest first', () => {
    const { latest, tabs } = splitBriefings([
      b('film-old', 1, 'film'),
      b('news-new', 9, 'news'),
      b('social', 8, 'social'),
      b('news-old', 2, 'news', false),
      b('personal', 7, 'personal'),
      b('news-mid', 5, 'news'),
      b('legacy', 3),
      b('retired', 4, 'sports'),
    ])
    expect(latest.map((x) => x.id)).toEqual(['news-new', 'social', 'personal'])
    expect(tabs.map((t) => [t.id, t.label, t.items.map((x) => x.id), t.unread])).toEqual([
      ['news', 'News', ['news-mid', 'news-old'], 1],
      ['film', 'Film', ['film-old'], 0],
      ['social', 'Social', [], 0],
      ['personal', 'Personal', [], 0],
      ['other', 'Other', ['retired', 'legacy'], 0],
    ])
  })

  it('has every category tab but no Other when everything has a category', () => {
    const { latest, tabs } = splitBriefings([b('a', 1, 'news'), b('b', 2, 'film')])
    expect(latest.map((x) => x.id)).toEqual(['b', 'a'])
    expect(tabs.map((t) => t.id)).toEqual(['news', 'film', 'social', 'personal'])
    expect(tabs.every((t) => t.items.length === 0)).toBe(true)
  })

  it('puts the category in front of the agent line', () => {
    const now = new Date(2026, 9, 22, 22, 0)
    expect(briefingMeta(b('x', 9, 'film'), now)).toBe('Film · Grokbot · 9:00 AM')
    expect(briefingMeta(b('x', 9, 'sports'), now)).toBe('Grokbot · 9:00 AM')
  })
})
