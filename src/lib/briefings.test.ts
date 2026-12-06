import { describe, expect, it } from 'vitest'
import type { Briefing } from '../data/types'
import {
  briefingCategoryTabs,
  briefingMeta,
  briefingPreview,
  dayLabel,
  featuredBriefing,
  groupBriefings,
  prepareBriefing,
  splitBriefings,
} from './briefings'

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

describe('briefingPreview', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ')

  it('turns the page into plain text with a read time at about 220 words a minute', () => {
    const html = `<!doctype html><html><head><title>T</title></head><body><p>${words(660)}</p></body></html>`
    expect(briefingPreview(html).readMinutes).toBe(3)
    expect(briefingPreview(`<p>${words(20)}</p>`).readMinutes).toBe(1)
    expect(briefingPreview(`<p>${words(19)}</p>`).readMinutes).toBeNull()
  })
  it('leaves out the head, styles, scripts, noscript, drawings and comments', () => {
    const html = `<!doctype html><html><HEAD><title>Page title</title><style>body{color:red}</style></HEAD>
<body><script type="text/javascript">alert("x < y")</script><noscript>Turn on scripts</noscript>
<svg viewBox="0 0 1 1"><text>Chart label</text></svg><!-- draft: <p>hidden</p> -->
<p>Rates held steady.</p><Script>var a = "</p>"</Script></body></html>`
    expect(briefingPreview(html)).toEqual({ deck: 'Rates held steady.', readMinutes: null })
  })

  it('has no deck or read time for a page with no prose', () => {
    expect(briefingPreview('')).toEqual({ deck: '', readMinutes: null })
    expect(briefingPreview('<style>p{}</style><script>1</script>')).toEqual({ deck: '', readMinutes: null })
  })
  it('decodes entities once, and keeps words apart across blocks and line breaks', () => {
    const html = '<p>Tom&#39;s&nbsp;pick &amp; more &mdash; A&lt;B&gt;C &quot;q&quot; &apos;s&apos; 1&ndash;2&hellip; &#x2603; &#9731; &amp;lt;</p><p>Next</p>line<br>two<li>three</li>'
    expect(briefingPreview(html).deck).toBe('Tom\'s pick & more — A<B>C "q" \'s\' 1–2… ☃ ☃ &lt; Next line two three')
  })
  it('keeps a word whole across inline tags', () => {
    expect(briefingPreview('<p><b>Up</b>date on <a href="https://example.com">AWS</a>.</p><div>New</div>').deck).toBe('Update on AWS. New')
  })
  it('skips a leading heading that repeats the title, ignoring case, spacing and punctuation', () => {
    const page = (heading: string) => `<html><head><title>x</title></head><body>\n${heading}<p>Fed holds rates.</p></body></html>`
    expect(briefingPreview(page('<h1 class="t">Morning <em>Tech</em> &amp; Markets:  Digest</h1>'), 'Morning Tech & Markets Digest').deck).toBe(
      'Fed holds rates.',
    )
    expect(briefingPreview(page('<H2>morning tech & markets digest!</H2>'), 'Morning Tech & Markets Digest').deck).toBe('Fed holds rates.')
    expect(briefingPreview(page('<h1>Evening Edition</h1>'), 'News Briefing — Evening Edition').deck).toBe(
      'Evening Edition Fed holds rates.',
    )
    expect(briefingPreview('<p>Intro.</p><h1>Same</h1>', 'Same').deck).toBe('Intro. Same')
  })
  it('cuts a long deck on a word, near 160 characters, with an ellipsis', () => {
    const sentence = 'Fed holds rates steady; AWS expands Graviton4 in us-east-1, local rail expansion vote passes, and markets close slightly higher on a quiet Friday afternoon session.'
    expect(sentence.length).toBe(164)
    const { deck } = briefingPreview(`<p>${sentence}</p>`)
    expect(deck).toBe('Fed holds rates steady; AWS expands Graviton4 in us-east-1, local rail expansion vote passes, and markets close slightly higher on a quiet Friday afternoon…')
    expect(briefingPreview('<p>Short and sweet.</p>').deck).toBe('Short and sweet.')
    const exact = 'x'.repeat(160)
    expect(briefingPreview(exact).deck).toBe(exact)
  })

  it('drops a comma or semicolon left at the cut, and cuts mid-word only when a word runs on', () => {
    expect(briefingPreview(`${'word '.repeat(30)}tail, moremore`).deck).toBe(`${'word '.repeat(30)}tail…`)
    expect(briefingPreview(`${'word '.repeat(30)}tail; moremore`).deck).toBe(`${'word '.repeat(30)}tail…`)
    const runOn = `start ${'y'.repeat(200)}`
    expect(briefingPreview(runOn).deck).toBe(`start ${'y'.repeat(154)}…`)
  })
})

describe('featuredBriefing', () => {
  const at = (h: number) => new Date(2026, 9, 22, h, 0).toISOString()
  const b = (id: string, h: number, read: boolean): Briefing => ({
    id,
    title: id,
    source: 'Grokbot',
    publishedAt: at(h),
    readAt: read ? at(h + 1) : undefined,
  })

  it('features the newest unread briefing, even when a newer one has been read', () => {
    expect(featuredBriefing([b('old-unread', 6, false), b('newest-read', 9, true), b('new-unread', 8, false)])?.id).toBe(
      'new-unread',
    )
  })

  it('features the newest one once everything is read, and nothing when there are none', () => {
    expect(featuredBriefing([b('a', 6, true), b('c', 9, true), b('b', 8, true)])?.id).toBe('c')
    expect(featuredBriefing([])).toBeNull()
  })
})

describe('briefingCategoryTabs', () => {
  const day = new Date(2026, 9, 20)
  const b = (id: string, h: number, category?: string, read = true): Briefing => ({
    id,
    title: id,
    source: 'Grokbot',
    publishedAt: new Date(day.getTime() + h * 3600_000).toISOString(),
    readAt: read ? day.toISOString() : undefined,
    category,
  })
  const ids = (list: Briefing[]) => list.map((x) => x.id)

  it('starts with All: every briefing but the hero, newest first', () => {
    const tabs = briefingCategoryTabs([b('a', 1, 'news'), b('hero', 3, 'news'), b('c', 2, 'film')], 'hero')
    expect(tabs[0]).toMatchObject({ id: 'all', label: 'All' })
    expect(ids(tabs[0].items)).toEqual(['c', 'a'])
  })

  it('gives every category a tab with all of its briefings, the hero included', () => {
    const tabs = briefingCategoryTabs([b('a', 1, 'news'), b('hero', 3, 'news'), b('c', 2, 'film')], 'hero')
    expect(tabs.map((t) => t.label)).toEqual(['All', 'News', 'Film', 'Social', 'Personal'])
    expect(ids(tabs[1].items)).toEqual(['hero', 'a'])
    expect(ids(tabs[2].items)).toEqual(['c'])
    expect(tabs[3].items).toEqual([])
  })

  it('counts unread briefings below the hero only, so the hero alone puts no dot on its category', () => {
    const tabs = briefingCategoryTabs(
      [b('hero', 4, 'news', false), b('a', 3, 'news'), b('f1', 2, 'film', false), b('f2', 1, 'film', false)],
      'hero',
    )
    expect(tabs.map((t) => [t.id, t.unread])).toEqual([
      ['all', 2],
      ['news', 0],
      ['film', 2],
      ['social', 0],
      ['personal', 0],
    ])
  })

  it('adds Other only while a briefing has no known category', () => {
    expect(briefingCategoryTabs([b('a', 1, 'news'), b('b', 2, 'film')]).map((t) => t.id)).not.toContain('other')
    const tabs = briefingCategoryTabs([b('a', 1, 'news'), b('old', 2), b('gone', 3, 'sports', false)])
    expect(tabs.map((t) => t.label)).toEqual(['All', 'News', 'Film', 'Social', 'Personal', 'Other'])
    expect(tabs[5]).toMatchObject({ id: 'other', unread: 1 })
    expect(ids(tabs[5].items)).toEqual(['gone', 'old'])
  })
})
