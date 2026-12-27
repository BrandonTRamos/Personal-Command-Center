import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Briefing } from '../data/types'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const briefing: Briefing = {
  id: 'private',
  title: 'Private briefing',
  source: 'Agent',
  publishedAt: '2026-11-08T12:00:00Z',
}

// Observe the rejection before starting logout, then wait for it after releasing the in-flight operation.
const expectSessionEnded = (loading: Promise<string>) => expect(loading).rejects.toThrow('Session ended')

describe('private briefing storage', () => {
  let storage: Map<string, string>
  let saved: Map<string, Response>
  let beforePut: (() => Promise<void>) | undefined
  let cache: typeof import('./briefingCache')

  beforeEach(async () => {
    vi.resetModules()
    storage = new Map([
      ['cc-theme', 'dark'],
      ['cc-briefings', JSON.stringify([briefing])],
    ])
    saved = new Map()
    beforePut = undefined
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    })
    vi.stubGlobal('location', { origin: 'https://command.example' })
    vi.stubGlobal('caches', {
      open: async () => ({
        match: async (key: string) => saved.get(key)?.clone(),
        put: async (key: string, response: Response) => {
          await beforePut?.()
          saved.set(key, response)
        },
        keys: async () => [],
      }),
      delete: async (name: string) => {
        if (name === 'cc-briefings') saved.clear()
        return true
      },
    })
    cache = await import('./briefingCache')
    cache.resumeBriefingCache()
  })

  afterEach(() => vi.unstubAllGlobals())

  it('clears saved and in-memory pages while keeping device preferences', async () => {
    await cache.loadBriefingPage(briefing, async () => '<p>Old private content</p>')
    await cache.clearBriefingCache()
    expect(storage.has('cc-briefings')).toBe(false)
    expect(storage.get('cc-theme')).toBe('dark')
    expect(saved.size).toBe(0)
    cache.resumeBriefingCache()
    expect(await cache.loadBriefingPage(briefing, async () => '<p>New account content</p>')).toBe(
      '<p>New account content</p>',
    )
  })

  it('rejects a fetch that finishes after logout without restoring its content', async () => {
    const fetched = deferred<string>()
    const started = deferred<void>()
    const loading = cache.loadBriefingPage(briefing, () => {
      started.resolve()
      return fetched.promise
    })
    const rejected = expectSessionEnded(loading)
    await started.promise
    await cache.clearBriefingCache()
    fetched.resolve('<p>Must not survive logout</p>')
    await rejected
    expect(saved.size).toBe(0)
  })

  it('deletes a cache write that was already running when logout started', async () => {
    const writing = deferred<void>()
    const finishWrite = deferred<void>()
    beforePut = () => {
      writing.resolve()
      return finishWrite.promise
    }
    const loading = cache.loadBriefingPage(briefing, async () => '<p>Private</p>')
    const rejected = expectSessionEnded(loading)
    await writing.promise
    const clearing = cache.clearBriefingCache()
    finishWrite.resolve()
    await Promise.all([rejected, clearing])
    expect(saved.size).toBe(0)
  })

  it('ignores a late subscription callback even after another session starts', async () => {
    const oldSession = cache.briefingSession()
    await cache.clearBriefingCache()
    cache.resumeBriefingCache()
    cache.writeBriefingList([briefing], oldSession)
    expect(cache.readBriefingList()).toEqual([])
    expect(storage.has('cc-briefings')).toBe(false)
  })

  it('forgets reads still waiting for the server on logout', async () => {
    storage.set(
      'cc-briefings-reads',
      JSON.stringify({ private: { readAt: '2026-11-08T13:00:00Z', publishedAt: briefing.publishedAt } }),
    )
    await cache.clearBriefingCache()
    expect(storage.has('cc-briefings-reads')).toBe(false)
    expect(storage.get('cc-theme')).toBe('dark')
  })

  it('keeps reads waiting for the server across restarts within a session', () => {
    const reads = { private: { readAt: '2026-11-08T13:00:00Z', publishedAt: briefing.publishedAt } }
    cache.writePendingReads(reads, cache.briefingSession())
    expect(cache.readPendingReads()).toEqual(reads)
    cache.writePendingReads({}, cache.briefingSession())
    expect(storage.has('cc-briefings-reads')).toBe(false)
  })

  it('keeps saved content readable when a network fetch would fail', async () => {
    saved.set('/__briefings/private?v=2026-11-08T12%3A00%3A00Z', new Response('<p>Offline copy</p>'))
    expect(
      await cache.loadBriefingPage(briefing, async () => {
        throw new Error('Network error')
      }),
    ).toBe('<p>Offline copy</p>')
    expect(cache.readBriefingList()).toEqual([briefing])
  })
})
