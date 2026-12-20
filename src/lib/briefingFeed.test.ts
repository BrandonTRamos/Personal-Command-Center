import { describe, expect, it } from 'vitest'
import { briefingFeed, RECENT_MS, REFRESH_MS, retryDelay } from './briefingFeed'

type Row = { id: string; title: string; updatedAt?: string }
const news: Row = { id: 'a', title: 'Morning news', updatedAt: '2026-11-15T08:00:00Z' }
const film: Row = { id: 'b', title: 'Film picks', updatedAt: '2026-11-15T10:00:00Z' }
const social: Row = { id: 'c', title: 'On X today', updatedAt: '2026-11-15T12:00:00Z' }
const T = Date.parse('2026-11-15T12:00:00Z')
const titles = (feed: ReturnType<typeof briefingFeed<Row>>) =>
  feed
    .items()
    ?.map((r) => r.title)
    .sort()

describe('the briefing feed', () => {
  it('has no list until a read completes', () => {
    const feed = briefingFeed<Row>()
    expect(feed.items()).toBeNull()
    feed.message({ type: 'create', item: news }, T)
    expect(feed.items()).toBeNull()
    const load = feed.loadStarted(T)
    expect(feed.items()).toBeNull()
    feed.loaded(load, [])
    expect(feed.items()).toEqual([news]) // heard just before the read, which was too early to include it
  })

  it('shows live messages at once', () => {
    const feed = briefingFeed<Row>()
    feed.loaded(feed.loadStarted(T), [news])
    feed.message({ type: 'create', item: film }, T + 60_000)
    expect(titles(feed)).toEqual(['Film picks', 'Morning news'])
    feed.message(
      { type: 'update', item: { ...news, title: 'Morning news, corrected', updatedAt: '2026-11-15T13:00:00Z' } },
      T + 61_000,
    )
    feed.message({ type: 'delete', item: film }, T + 62_000)
    expect(titles(feed)).toEqual(['Morning news, corrected'])
  })

  it('picks up a briefing whose live message never arrived when the list is read again', () => {
    const feed = briefingFeed<Row>()
    feed.loaded(feed.loadStarted(T), [news])
    // The connection dropped; "On X today" was published meanwhile and its message was never sent.
    feed.loaded(feed.loadStarted(T + REFRESH_MS), [news, social])
    expect(titles(feed)).toEqual(['Morning news', 'On X today'])
  })

  it('drops a briefing the server no longer has', () => {
    const feed = briefingFeed<Row>()
    feed.loaded(feed.loadStarted(T), [news, film])
    feed.loaded(feed.loadStarted(T + REFRESH_MS), [film])
    expect(titles(feed)).toEqual(['Film picks'])
  })

  it('keeps the list it has when a read fails', () => {
    const feed = briefingFeed<Row>()
    feed.loaded(feed.loadStarted(T), [news, film])
    const failed = feed.loadStarted(T + REFRESH_MS)
    expect(feed.loadFailed(failed)).toBe(true)
    expect(titles(feed)).toEqual(['Film picks', 'Morning news'])
  })

  it('says a failed read needs no retry once a later read has started', () => {
    const feed = briefingFeed<Row>()
    const first = feed.loadStarted(T)
    feed.loadStarted(T + 1000)
    expect(feed.loadFailed(first)).toBe(false)
  })

  it('applies messages heard during a read over its list', () => {
    const feed = briefingFeed<Row>()
    feed.loaded(feed.loadStarted(T), [news])
    const load = feed.loadStarted(T + REFRESH_MS)
    feed.message({ type: 'create', item: social }, T + REFRESH_MS + 100)
    feed.message({ type: 'delete', item: news }, T + REFRESH_MS + 200)
    expect(feed.loaded(load, [news])).toBe(true) // read before either change
    expect(titles(feed)).toEqual(['On X today'])
  })

  it('applies messages heard just before a read over its list, but not older ones', () => {
    const feed = briefingFeed<Row>()
    feed.loaded(feed.loadStarted(T), [news])
    feed.message({ type: 'create', item: film }, T + 1000)
    feed.message({ type: 'create', item: social }, T + 50_000)
    // A read can lag a write by a moment: "On X today" stays; "Film picks", long since deleted unheard, goes.
    feed.loaded(feed.loadStarted(T + 50_000 + RECENT_MS), [news])
    expect(titles(feed)).toEqual(['Morning news', 'On X today'])
  })

  it('keeps the newer version when a message is older than what a read returned', () => {
    const feed = briefingFeed<Row>()
    const load = feed.loadStarted(T)
    feed.message(
      { type: 'update', item: { ...news, title: 'First correction', updatedAt: '2026-11-15T09:00:00Z' } },
      T + 100,
    )
    feed.loaded(load, [{ ...news, title: 'Second correction', updatedAt: '2026-11-15T09:30:00Z' }])
    expect(titles(feed)).toEqual(['Second correction'])
  })

  it('ignores an earlier read that finishes after a later one', () => {
    const feed = briefingFeed<Row>()
    const slow = feed.loadStarted(T)
    const quick = feed.loadStarted(T + 1000)
    expect(feed.loaded(quick, [news, social])).toBe(true)
    expect(feed.loaded(slow, [news])).toBe(false)
    expect(titles(feed)).toEqual(['Morning news', 'On X today'])
  })
})

describe('retryDelay', () => {
  it('starts at two seconds, doubles, and stops at the regular refresh time', () => {
    expect([1, 2, 3, 4, 5, 6, 20].map(retryDelay)).toEqual([2000, 4000, 8000, 16_000, 32_000, REFRESH_MS, REFRESH_MS])
    expect(retryDelay(0)).toBe(2000)
  })
})
