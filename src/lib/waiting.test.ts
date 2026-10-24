import { describe, expect, it } from 'vitest'
import {
  cleanWaitingOn,
  followUpLabel,
  followUpOn,
  isWaiting,
  waitingFields,
  waitingGroups,
  waitingLabel,
} from './waiting'

// Saturday, Oct 24, 2026, 2 PM.
const now = new Date(2026, 9, 24, 14, 0)
const since = new Date(2026, 9, 21, 9, 0).toISOString()

describe('waiting', () => {
  it('is waiting only while not done', () => {
    expect(isWaiting({ waitingSince: since })).toBe(true)
    expect(isWaiting({ waitingSince: since, done: true })).toBe(false)
    expect(isWaiting({})).toBe(false)
  })

  it('words how long and on whom', () => {
    expect(waitingLabel({ waitingSince: since, waitingOn: 'Mike' }, now)).toBe('Waiting on Mike · 3 days')
    expect(waitingLabel({ waitingSince: new Date(2026, 9, 24, 8).toISOString() }, now)).toBe('Waiting · since today')
    expect(waitingLabel({ waitingSince: new Date(2026, 9, 23, 23).toISOString() }, now)).toBe(
      'Waiting · since yesterday',
    )
    expect(followUpLabel('2026-10-24', now)).toBe('Follow up today')
    expect(followUpLabel('2026-10-25', now)).toBe('Follow up tomorrow')
    expect(followUpLabel('2026-10-28', now)).toBe('Follow up Wed, Oct 28')
    expect(followUpLabel('2026-10-20', now)).toBe('Follow up since Oct 20')
    expect(cleanWaitingOn('  Ace   Fencing ')).toBe('Ace Fencing')
    expect(cleanWaitingOn('   ')).toBeUndefined()
  })

  it('keeps when it started, and clears everything going back to open', () => {
    const nowIso = now.toISOString()
    expect(waitingFields({ on: ' Mike ', followUp: '2026-10-27' }, {}, nowIso)).toEqual({
      waitingSince: nowIso,
      waitingOn: 'Mike',
      followUp: '2026-10-27',
    })
    expect(waitingFields({ on: '', followUp: null }, { waitingSince: since }, nowIso)).toEqual({
      waitingSince: since,
      waitingOn: null,
      followUp: null,
    })
    expect(waitingFields(null, { waitingSince: since }, nowIso)).toEqual({
      waitingSince: null,
      waitingOn: null,
      followUp: null,
    })
  })

  it('knows when a follow-up is due', () => {
    const t = { waitingSince: since, followUp: '2026-10-22' }
    expect(followUpOn(t, '2026-10-22')).toBe(true)
    expect(followUpOn(t, '2026-10-24')).toBe(false)
    expect(followUpOn(t, '2026-10-24', true)).toBe(true)
    expect(followUpOn({ ...t, done: true }, '2026-10-22')).toBe(false)
  })

  it('groups the Waiting tab: follow-ups due first', () => {
    const tasks = [
      { id: 'later', waitingSince: '2026-10-20T00:00:00Z', followUp: '2026-10-30' },
      { id: 'none', waitingSince: '2026-10-19T00:00:00Z' },
      { id: 'due2', waitingSince: '2026-10-22T00:00:00Z', followUp: '2026-10-24' },
      { id: 'due1', waitingSince: '2026-10-22T00:00:00Z', followUp: '2026-10-23' },
      { id: 'open' },
      { id: 'done', waitingSince: since, done: true },
    ]
    expect(waitingGroups(tasks, '2026-10-24').map((g) => [g.name, g.items.map((t) => t.id)])).toEqual([
      ['Follow up', ['due1', 'due2']],
      ['Waiting', ['none', 'later']],
    ])
  })
})
