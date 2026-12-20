import { describe, expect, it } from 'vitest'
import type { Briefing } from '../data/types'
import {
  briefingSync,
  briefingsToSave,
  deleteFailed,
  deleteSaved,
  deleteStarted,
  emptyBriefingsText,
  readFailed,
  readAllLocally,
  readLocally,
  readRecorded,
  readsToSave,
  readsToSend,
  received,
  shownBriefings,
} from './briefingSync'

const older: Briefing = { id: 'a', title: 'Morning news', source: 'News agent', publishedAt: '2026-11-15T08:00:00Z' }
const newer: Briefing = { id: 'b', title: 'Film picks', source: 'Film agent', publishedAt: '2026-11-15T10:00:00Z' }
const READ = '2026-11-15T11:00:00Z'

describe('reading a briefing', () => {
  it('shows it read at once and keeps it read when the server list still says unread', () => {
    let s = readLocally(briefingSync([older, newer]), older, READ)
    expect(shownBriefings(s).find((b) => b.id === 'a')?.readAt).toBe(READ)
    // Offline: the save fails, then the server's list (made before the read reached it) arrives.
    s = readFailed(s, 'a')
    s = received(s, [older, newer])
    expect(shownBriefings(s).find((b) => b.id === 'a')?.readAt).toBe(READ)
  })

  it('sends a read again once a new server list arrives after it failed, without reopening the briefing', () => {
    let s = readLocally(briefingSync([older]), older, READ)
    expect(readsToSend(s)).toEqual([{ id: 'a', readAt: READ }])
    s = readFailed(s, 'a')
    expect(readsToSend(s)).toEqual([]) // no retry loop while offline
    s = received(s, [older]) // back online: the live list loads again
    expect(readsToSend(s)).toEqual([{ id: 'a', readAt: READ }])
  })

  it('stops sending once saved and forgets the read once the server shows it', () => {
    let s = readLocally(briefingSync([older]), older, READ)
    s = readRecorded(s, 'a')
    expect(readsToSend(s)).toEqual([])
    expect(shownBriefings(s)[0].readAt).toBe(READ) // the live list may not have caught up yet
    s = received(s, [{ ...older, readAt: READ }])
    expect(readsToSave(s)).toEqual({})
  })

  it('does not mark a replacement read when the agent republished it under the same id', () => {
    let s = readLocally(briefingSync([older]), older, READ)
    s = received(s, [{ ...older, publishedAt: '2026-11-15T12:00:00Z' }])
    expect(shownBriefings(s)[0].readAt).toBeUndefined()
    expect(readsToSend(s)).toEqual([])
  })

  it('keeps reads made before the app was closed and sends them once the server list arrives', () => {
    let s = briefingSync([older], { a: { readAt: READ, publishedAt: older.publishedAt } })
    expect(shownBriefings(s)[0].readAt).toBe(READ)
    s = received(s, [older])
    expect(readsToSend(s)).toEqual([{ id: 'a', readAt: READ }])
  })

  it('does not send a saved read before the server list shows the briefing was not republished meanwhile', () => {
    let s = briefingSync([older], { a: { readAt: READ, publishedAt: older.publishedAt } })
    expect(readsToSend(s)).toEqual([])
    s = received(s, [{ ...older, publishedAt: '2026-11-15T12:00:00Z' }])
    expect(readsToSend(s)).toEqual([])
  })

  it('saves pending reads for the device without their sending state', () => {
    const s = readFailed(readLocally(briefingSync([older]), older, READ), 'a')
    expect(readsToSave(s)).toEqual({ a: { readAt: READ, publishedAt: older.publishedAt } })
  })

  it('leaves an already read briefing alone', () => {
    const read = { ...older, readAt: '2026-11-14T09:00:00Z' }
    const s = readLocally(briefingSync([read]), read, READ)
    expect(readsToSend(s)).toEqual([])
    expect(shownBriefings(s)[0].readAt).toBe('2026-11-14T09:00:00Z')
  })

  it('drops a read for a briefing the server no longer has', () => {
    let s = readLocally(briefingSync([older, newer]), older, READ)
    s = received(s, [newer])
    expect(readsToSave(s)).toEqual({})
  })
})

describe('marking every briefing read', () => {
  it('shows every unread briefing read at once and sends each read', () => {
    const s = readAllLocally(briefingSync([older, newer]), READ)
    expect(shownBriefings(s).map((b) => [b.id, b.readAt])).toEqual([
      ['b', READ],
      ['a', READ],
    ])
    expect(readsToSend(s)).toEqual([
      { id: 'a', readAt: READ },
      { id: 'b', readAt: READ },
    ])
  })

  it('leaves already read briefings and ones read moments ago as they were', () => {
    const EARLIER = '2026-11-15T10:30:00Z'
    const read = { ...older, readAt: '2026-11-14T09:00:00Z' }
    let s = readLocally(briefingSync([read, newer]), newer, EARLIER)
    s = readRecorded(s, 'b') // on its way to the live list
    expect(readAllLocally(s, READ)).toBe(s)
    expect(shownBriefings(s).map((b) => b.readAt)).toEqual([EARLIER, '2026-11-14T09:00:00Z'])
  })

  it('does not send a read for a briefing being deleted', () => {
    const s = readAllLocally(deleteStarted(briefingSync([older, newer]), 'a'), READ)
    expect(readsToSend(s)).toEqual([{ id: 'b', readAt: READ }])
  })

  it('changes nothing when every briefing is already read', () => {
    const s = briefingSync([{ ...older, readAt: READ }])
    expect(readAllLocally(s, READ)).toBe(s)
    expect(readAllLocally(briefingSync([]), READ)).toEqual(briefingSync([]))
  })

  it('works offline: kept on the device, shown read, and sent again once back online', () => {
    let s = readAllLocally(briefingSync([older, newer]), READ)
    s = readFailed(readFailed(s, 'a'), 'b')
    expect(readsToSave(s)).toEqual({
      a: { readAt: READ, publishedAt: older.publishedAt },
      b: { readAt: READ, publishedAt: newer.publishedAt },
    })
    expect(readsToSend(s)).toEqual([])
    s = received(s, [older, newer]) // the server's list, made before the reads reached it
    expect(shownBriefings(s).every((b) => b.readAt === READ)).toBe(true)
    expect(readsToSend(s)).toEqual([
      { id: 'a', readAt: READ },
      { id: 'b', readAt: READ },
    ])
  })
})

describe('deleting a briefing', () => {
  it('hides it at once', () => {
    const s = deleteStarted(briefingSync([older, newer]), 'a')
    expect(shownBriefings(s).map((b) => b.id)).toEqual(['b'])
  })

  it('brings it back if the delete fails', () => {
    const s = deleteFailed(deleteStarted(briefingSync([older, newer]), 'a'), 'a')
    expect(shownBriefings(s).map((b) => b.id)).toEqual(['b', 'a'])
  })

  it('keeps it hidden after it is deleted even while the live list still has it', () => {
    let s = deleteSaved(deleteStarted(briefingSync([older, newer]), 'a'), 'a')
    s = received(s, [older, newer])
    expect(shownBriefings(s).map((b) => b.id)).toEqual(['b'])
    s = received(s, [newer])
    expect(s.deleting).toEqual([])
  })

  it('keeps it hidden while the delete is on its way, whatever list arrives', () => {
    const s = received(deleteStarted(briefingSync([older, newer]), 'a'), [older, newer])
    expect(shownBriefings(s).map((b) => b.id)).toEqual(['b'])
  })

  it('keeps it in the device copy (with its page) until the server has deleted it', () => {
    let s = deleteStarted(readLocally(briefingSync([older, newer]), older, READ), 'a')
    expect(briefingsToSave(s).map((b) => [b.id, b.readAt])).toEqual([
      ['b', undefined],
      ['a', READ],
    ])
    s = deleteSaved(s, 'a')
    expect(briefingsToSave(s).map((b) => b.id)).toEqual(['b'])
  })

  it('forgets a pending read for a deleted briefing', () => {
    const s = deleteSaved(deleteStarted(readLocally(briefingSync([older]), older, READ), 'a'), 'a')
    expect(readsToSave(s)).toEqual({})
    expect(readsToSend(s)).toEqual([])
  })
})

describe('the list shown', () => {
  it('is newest first', () => {
    expect(shownBriefings(briefingSync([older, newer])).map((b) => b.id)).toEqual(['b', 'a'])
  })

  it('takes the server list over the saved copy', () => {
    const s = received(briefingSync([older]), [newer])
    expect(shownBriefings(s).map((b) => b.id)).toEqual(['b'])
  })
})

describe('a list that says nothing new', () => {
  it('keeps the state as it is, so the screen is left alone', () => {
    const s = received(briefingSync([older, newer]), [older, newer])
    expect(received(s, [{ ...older }, { ...newer }])).toBe(s)
    const reading = readLocally(s, older, READ)
    expect(received(reading, [older, newer])).toBe(reading)
  })

  it('still sends a held read again', () => {
    let s = readFailed(readLocally(received(briefingSync([older]), [older]), older, READ), 'a')
    expect(readsToSend(s)).toEqual([])
    s = received(s, [older])
    expect(readsToSend(s)).toEqual([{ id: 'a', readAt: READ }])
  })

  it('takes a list that differs', () => {
    const s = received(briefingSync([older]), [older])
    expect(shownBriefings(received(s, [older, newer])).map((b) => b.id)).toEqual(['b', 'a'])
    expect(shownBriefings(received(s, [{ ...older, title: 'Morning news, corrected' }]))[0].title).toBe(
      'Morning news, corrected',
    )
  })
})

describe('emptyBriefingsText', () => {
  it('says there are none once the list has loaded', () => {
    expect(emptyBriefingsText({ ready: true, failed: false, online: true })).toBe(
      'No briefings yet. Agents publish them here.',
    )
  })

  it('says Loading while the first list is on its way', () => {
    expect(emptyBriefingsText({ ready: false, failed: false, online: true })).toBe('Loading…')
  })

  it('says the phone is offline instead of loading forever', () => {
    expect(emptyBriefingsText({ ready: false, failed: true, online: false })).toBe(
      "You're offline. Briefings load when you're back online.",
    )
    expect(emptyBriefingsText({ ready: false, failed: false, online: false })).toBe(
      "You're offline. Briefings load when you're back online.",
    )
  })

  it('says the list could not load when online', () => {
    expect(emptyBriefingsText({ ready: false, failed: true, online: true })).toBe(
      "Couldn't load briefings. Trying again…",
    )
  })
})
