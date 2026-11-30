import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Row = { id: string; title: string }
const task: Row = { id: 't1', title: 'Call the plumber' }

describe('saved copies of Today data', () => {
  let storage: Map<string, string>
  let cache: typeof import('./dataCache')

  beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers()
    storage = new Map([['cc-theme', 'dark']])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    })
    cache = await import('./dataCache')
    cache.resumeDataCache()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('has nothing before anything is saved', () => {
    expect(cache.readCached('tasks')).toBeNull()
  })

  it('saves the latest list shortly after it arrives', () => {
    const session = cache.dataSession()
    cache.writeCached('tasks', [{ ...task, title: 'old' }], session)
    cache.writeCached('tasks', [task], session)
    expect(cache.readCached('tasks')).toBeNull()
    vi.advanceTimersByTime(500)
    expect(cache.readCached<Row>('tasks')).toEqual([task])
  })

  it('saves an empty list as a real answer', () => {
    cache.writeCached('events', [], cache.dataSession())
    cache.flushDataCache()
    expect(cache.readCached('events')).toEqual([])
  })

  it('ignores a copy saved for another day', () => {
    cache.writeCached('brief', [task], cache.dataSession(), '2026-11-08')
    cache.flushDataCache()
    expect(cache.readCached('brief', '2026-11-09')).toBeNull()
    expect(cache.readCached('brief', '2026-11-08')).toEqual([task])
  })

  it('ignores copies in an older format or that are unreadable', () => {
    storage.set('cc-data-tasks', JSON.stringify({ v: 0, items: [task] }))
    expect(cache.readCached('tasks')).toBeNull()
    storage.set('cc-data-tasks', '{not json')
    expect(cache.readCached('tasks')).toBeNull()
  })

  it('reads nothing while signed out', async () => {
    cache.writeCached('tasks', [task], cache.dataSession())
    cache.flushDataCache()
    vi.resetModules()
    const fresh = await import('./dataCache')
    expect(fresh.readCached('tasks')).toBeNull()
    fresh.resumeDataCache()
    expect(fresh.readCached('tasks')).toEqual([task])
  })

  it('signing out deletes every saved copy and leaves other settings alone', () => {
    const session = cache.dataSession()
    for (const part of ['tasks', 'brief', 'events', 'eventLinks', 'ec2', 'awsCost'] as const) cache.writeCached(part, [task], session)
    cache.flushDataCache()
    cache.clearDataCache()
    expect([...storage.keys()]).toEqual(['cc-theme'])
  })

  it('keeps Home facts on the device and deletes them at sign-out', () => {
    const fact = { id: 'f1', label: 'Furnace filter size', value: '16×25×1', area: 'Heating & cooling' }
    cache.writeCached('homeFacts', [fact], cache.dataSession())
    cache.flushDataCache()
    expect(cache.readCached('homeFacts')).toEqual([fact])
    cache.clearDataCache()
    expect(storage.has('cc-data-homeFacts')).toBe(false)
  })

  it('keeps Vendors on the device and deletes them at sign-out', () => {
    const vendor = { id: 'v1', name: 'Lawn Doctor', phone: '(555) 123-4567' }
    cache.writeCached('vendors', [vendor], cache.dataSession())
    cache.flushDataCache()
    expect(cache.readCached('vendors')).toEqual([vendor])
    cache.clearDataCache()
    expect(storage.has('cc-data-vendors')).toBe(false)
  })

  it('keeps Net worth Accounts, Balances and Settings on the device and deletes them at sign-out', () => {
    const account = { id: 'a1', name: 'Fidelity 401k', kind: 'retirement' }
    const balance = { id: 'a1:2026-11-26', accountId: 'a1', date: '2026-11-26', amount: 268400.5 }
    const settings = { id: 'default', startDate: '2026-11-27' }
    cache.writeCached('netWorthAccounts', [account], cache.dataSession())
    cache.writeCached('netWorthBalances', [balance], cache.dataSession())
    cache.writeCached('netWorthSettings', [settings], cache.dataSession())
    cache.flushDataCache()
    expect(cache.readCached('netWorthAccounts')).toEqual([account])
    expect(cache.readCached('netWorthBalances')).toEqual([balance])
    expect(cache.readCached('netWorthSettings')).toEqual([settings])
    cache.clearDataCache()
    expect(storage.has('cc-data-netWorthAccounts')).toBe(false)
    expect(storage.has('cc-data-netWorthBalances')).toBe(false)
    expect(storage.has('cc-data-netWorthSettings')).toBe(false)
  })

  it('ignores copies saved before Home facts were added (format 1)', () => {
    storage.set('cc-data-tasks', JSON.stringify({ v: 1, items: [task] }))
    expect(cache.readCached('tasks')).toBeNull()
  })

  it('a save still waiting at sign-out never lands', () => {
    cache.writeCached('tasks', [task], cache.dataSession())
    cache.clearDataCache()
    vi.advanceTimersByTime(1000)
    expect(storage.has('cc-data-tasks')).toBe(false)
  })

  it('a list from before sign-out is not saved into the next session', () => {
    const old = cache.dataSession()
    cache.clearDataCache()
    cache.resumeDataCache()
    cache.writeCached('tasks', [task], old)
    cache.flushDataCache()
    expect(cache.readCached('tasks')).toBeNull()
    cache.writeCached('tasks', [task], cache.dataSession())
    cache.flushDataCache()
    expect(cache.readCached('tasks')).toEqual([task])
  })

  it('carries on when storage is full or blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('full') },
      removeItem: () => { throw new Error('blocked') },
    })
    cache.writeCached('tasks', [task], cache.dataSession())
    expect(() => cache.flushDataCache()).not.toThrow()
    expect(cache.readCached('tasks')).toBeNull()
    expect(() => cache.clearDataCache()).not.toThrow()
  })
})
