import { describe, expect, it } from 'vitest'
import { change, failed, nextSeq, received, saved, synced, view } from './optimistic'

type Row = { id: string; updatedAt?: string; done?: boolean }

const a: Row = { id: 'a', updatedAt: '2026-10-22T10:00:00.000Z', done: false }
const b: Row = { id: 'b', updatedAt: '2026-10-22T10:00:00.000Z', done: false }
const T1 = '2026-10-22T10:05:00.000Z'
const T2 = '2026-10-22T10:06:00.000Z'

describe('optimistic list', () => {
  it('settles mixed edits and deletions independently in one live list', () => {
    const edit = nextSeq()
    let s = change(synced([a, b]), 'a', { ...a, done: true }, edit)
    s = change(s, 'b', null, nextSeq())
    s = saved(s, 'a', edit, T2)
    const stale = received(s, [{ ...a, updatedAt: T1 }, b])
    expect(view(stale)).toEqual([{ ...a, done: true }])
    // An overlapping page must not settle an edit that the first copy still predates.
    expect(received(stale, [a, { ...a, updatedAt: T2 }]).pending).toHaveProperty('a')
    expect(received(stale, [{ ...a, updatedAt: T2 }]).pending).toEqual({})
  })

  it('shows an update before the server has it', () => {
    const seq = nextSeq()
    const s = change(synced([a, b]), 'a', { ...a, done: true }, seq)
    expect(view(s).map((r) => r.done)).toEqual([true, false])
  })

  it('keeps the change after the server replies, until the live list catches up', () => {
    const seq = nextSeq()
    let s = change(synced([a, b]), 'a', { ...a, done: true }, seq)
    s = saved(s, 'a', seq, T1)
    expect(view(s)[0].done).toBe(true)
    // An older list arriving late doesn't undo it.
    s = received(s, [a, b])
    expect(view(s)[0].done).toBe(true)
    s = received(s, [{ ...a, done: true, updatedAt: T1 }, b])
    expect(s.pending).toEqual({})
    expect(view(s)[0].done).toBe(true)
  })

  it('goes back to the server version when saving fails', () => {
    const seq = nextSeq()
    let s = change(synced([a, b]), 'a', { ...a, done: true }, seq)
    s = failed(s, 'a', seq)
    expect(view(s)[0].done).toBe(false)
  })

  it('ignores replies to an earlier change once a newer one is pending', () => {
    const first = nextSeq()
    let s = change(synced([a]), 'a', { ...a, done: true }, first)
    const second = nextSeq()
    s = change(s, 'a', { ...a, done: false }, second)
    s = saved(s, 'a', first, T1)
    s = received(s, [{ ...a, done: true, updatedAt: T1 }])
    expect(view(s)[0].done).toBe(false)
    s = failed(s, 'a', first)
    expect(view(s)[0].done).toBe(false)
    s = saved(s, 'a', second, T2)
    s = received(s, [{ ...a, done: false, updatedAt: T2 }])
    expect(s.pending).toEqual({})
  })

  it('adds new rows at the end and drops the copy once the server lists them', () => {
    const seq = nextSeq()
    const c: Row = { id: 'c', done: false }
    let s = change(synced([a]), 'c', c, seq)
    expect(view(s).map((r) => r.id)).toEqual(['a', 'c'])
    s = saved(s, 'c', seq, T1)
    s = received(s, [a, { ...c, updatedAt: T1 }])
    expect(s.pending).toEqual({})
    expect(view(s).map((r) => r.id)).toEqual(['a', 'c'])
  })

  it('hides a deleted row until the server drops it, and brings it back if the delete fails', () => {
    const seq = nextSeq()
    let s = change(synced([a, b]), 'a', null, seq)
    expect(view(s).map((r) => r.id)).toEqual(['b'])
    expect(view(failed(s, 'a', seq)).map((r) => r.id)).toEqual(['a', 'b'])
    s = saved(s, 'a', seq, undefined)
    expect(view(s).map((r) => r.id)).toEqual(['b'])
    s = received(s, [b])
    expect(s.pending).toEqual({})
  })
})
