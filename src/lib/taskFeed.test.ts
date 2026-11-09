import { describe, expect, it } from 'vitest'
import { inLiveWindow, liveTaskFilter, recentCutoff, taskFeed } from './taskFeed'

type Row = { id: string; v: number }
const r = (id: string, v = 1): Row => ({ id, v })

describe('recentCutoff', () => {
  it('is 30 days before today', () => {
    expect(recentCutoff(new Date(2026, 10, 9, 15))).toBe('2026-10-10')
  })

  it('feeds the live filter', () => {
    expect(liveTaskFilter('2026-10-10').or).toContainEqual({ doneAt: { ge: '2026-10-10' } })
  })
})

describe('inLiveWindow', () => {
  const cutoff = '2026-10-10'
  it('keeps open tasks, recent completions and maintenance rows', () => {
    expect(inLiveWindow({ done: false }, cutoff)).toBe(true)
    expect(inLiveWindow({ done: true, doneAt: '2026-10-10' }, cutoff)).toBe(true)
    expect(inLiveWindow({ done: true, doneAt: '2025-01-01', maintenanceId: 'm1' }, cutoff)).toBe(true)
  })

  it('leaves out older completions and completed tasks without a date', () => {
    expect(inLiveWindow({ done: true, doneAt: '2026-10-09' }, cutoff)).toBe(false)
    expect(inLiveWindow({ done: true }, cutoff)).toBe(false)
  })
})

describe('taskFeed', () => {
  it('is not synced until the last page', () => {
    const feed = taskFeed<Row>()
    feed.listed([r('a')], false)
    expect(feed.synced).toBe(false)
    feed.listed([r('b')], true)
    expect(feed.synced).toBe(true)
    expect(feed.items().map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('holds messages until the list is complete, then lets them win', () => {
    const feed = taskFeed<Row>()
    feed.message({ type: 'update', item: r('a', 2) })
    feed.message({ type: 'delete', item: r('b') })
    expect(feed.items()).toEqual([])
    feed.listed([r('a', 1), r('b')], true)
    expect(feed.items()).toEqual([r('a', 2)])
  })

  it('adds a row an update names that the filtered list left out', () => {
    const feed = taskFeed<Row>()
    feed.listed([r('a')], true)
    feed.message({ type: 'update', item: r('old', 3) })
    feed.message({ type: 'create', item: r('new') })
    expect(feed.items().map((x) => x.id)).toEqual(['a', 'old', 'new'])
  })

  it('adds older rows without replacing newer ones or reviving deleted ones', () => {
    const feed = taskFeed<Row>()
    feed.listed([r('a', 2)], true)
    feed.message({ type: 'delete', item: r('gone') })
    feed.older([r('a', 1), r('gone'), r('old')])
    expect(feed.items()).toEqual([r('a', 2), r('old')])
  })

  it('removes an older row deleted later', () => {
    const feed = taskFeed<Row>()
    feed.listed([], true)
    feed.older([r('old')])
    feed.message({ type: 'delete', item: r('old') })
    expect(feed.items()).toEqual([])
  })
})
