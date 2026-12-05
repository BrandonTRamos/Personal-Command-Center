import { describe, expect, it } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { allowsNotifying, askToNotify, badgeClearedWords, briefingCacheWords, currentPermission, followTaps, permissionLine, permissionWords, tapLine } from './diagnostics'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('followTaps', () => {
  it('gives the tap the app was opened from, once', async () => {
    const native = new FakeNativeBridge()
    native.notifications.tap('/?note=n1')
    const taps: string[] = []
    followTaps(native.openPage().notifications, (url) => taps.push(url))
    await settle()
    expect(taps).toEqual(['/?note=n1'])

    const again: string[] = []
    followTaps(native.openPage().notifications, (url) => again.push(url))
    await settle()
    expect(again).toEqual([])
  })

  it('gives each tap while the app is open', async () => {
    const native = new FakeNativeBridge()
    const taps: string[] = []
    followTaps(native.openPage().notifications, (url) => taps.push(url))
    await settle()
    native.notifications.tap('/?page=orders')
    native.notifications.tap('/?house=job-1')
    expect(taps).toEqual(['/?page=orders', '/?house=job-1'])
  })

  it('keeps a tap that comes once it has stopped for the next page', async () => {
    const native = new FakeNativeBridge()
    const first: string[] = []
    const stop = followTaps(native.openPage().notifications, (url) => first.push(url))
    await settle()
    stop()
    native.notifications.tap('/?page=aws')
    const next: string[] = []
    followTaps(native.openPage().notifications, (url) => next.push(url))
    await settle()
    expect(first).toEqual([])
    expect(next).toEqual(['/?page=aws'])
  })

  it('gives nothing from the cold launch after it has stopped', async () => {
    const native = new FakeNativeBridge()
    native.notifications.tap('/?briefing=b1')
    const taps: string[] = []
    followTaps(native.openPage().notifications, (url) => taps.push(url))()
    await settle()
    expect(taps).toEqual([])
  })
})

describe('askToNotify', () => {
  it('asks, and once allowed gives the push address', async () => {
    const native = new FakeNativeBridge()
    const result = await askToNotify(native.openPage().notifications)
    expect(result).toEqual({ permission: 'granted', address: 'f'.repeat(64) })
    expect(native.notifications.asked).toBe(1)
  })

  it('asks for no address when not allowed', async () => {
    const native = new FakeNativeBridge()
    native.notifications.choice = 'denied'
    expect(await askToNotify(native.openPage().notifications)).toEqual({ permission: 'denied' })
    expect(native.notifications.registrations).toBe(0)
  })

  it("says so when Apple gives no address", async () => {
    const native = new FakeNativeBridge()
    native.notifications.address = null
    expect(await askToNotify(native.openPage().notifications)).toEqual({
      permission: 'granted',
      error: 'Apple gave no push address',
    })
  })

  it("says iOS didn't answer, keeping what it said before, when asking fails", async () => {
    const notifications = { ...new FakeNativeBridge().openPage().notifications, requestPermission: () => Promise.reject(new Error('no')) }
    expect(await askToNotify(notifications, 'not-asked')).toEqual({ permission: 'not-asked', error: 'iOS didn’t answer' })
    expect(await askToNotify(notifications, null)).toEqual({ permission: 'unknown', error: 'iOS didn’t answer' })
  })

  it('asks iOS only once', async () => {
    const native = new FakeNativeBridge()
    await askToNotify(native.openPage().notifications)
    await askToNotify(native.openPage().notifications)
    expect(native.notifications.asked).toBe(1)
    expect(native.notifications.registrations).toBe(2)
  })
})

describe('permissionWords', () => {
  it('says what iOS answered', () => {
    expect(permissionWords('granted')).toBe('Allowed')
    expect(permissionWords('denied')).toBe('Not allowed: change it in the iPhone’s Settings > Command > Notifications')
    expect(permissionWords('not-asked')).toBe('Not asked yet')
    expect(permissionWords('provisional')).toBe('Allowed quietly')
  })
})

describe('allowsNotifying', () => {
  it('counts quiet notifications as allowed', () => {
    expect(allowsNotifying('granted')).toBe(true)
    expect(allowsNotifying('provisional')).toBe(true)
    expect(allowsNotifying('ephemeral')).toBe(true)
    expect(allowsNotifying('denied')).toBe(false)
    expect(allowsNotifying('not-asked')).toBe(false)
    expect(allowsNotifying('unknown')).toBe(false)
  })
})

describe('permissionLine', () => {
  it('says Checking until iOS has answered', () => {
    expect(permissionLine(null)).toBe('Checking…')
    expect(permissionLine('ephemeral')).toBe('Allowed quietly')
  })
})

describe('currentPermission', () => {
  it('is what iOS says, or unknown when it gives no answer', async () => {
    const native = new FakeNativeBridge()
    native.notifications.permission = 'denied'
    expect(await currentPermission(native.openPage().notifications)).toBe('denied')
    const failing = { ...native.openPage().notifications, permission: () => Promise.reject(new Error('no')) }
    expect(await currentPermission(failing)).toBe('unknown')
  })
})

describe('badgeClearedWords', () => {
  it('clears the badge and says so', async () => {
    const native = new FakeNativeBridge()
    native.notifications.badge = 3
    expect(await badgeClearedWords(native.openPage().notifications)).toBe('Cleared')
    expect(native.notifications.badge).toBe(0)
  })

  it("says when it couldn't", async () => {
    const failing = { ...new FakeNativeBridge().openPage().notifications, setBadge: () => Promise.reject(new Error('no')) }
    expect(await badgeClearedWords(failing)).toBe('Couldn’t clear it')
  })
})

describe('tapLine', () => {
  it('is the last tap, or says there has been none', () => {
    expect(tapLine('/?page=orders')).toBe('/?page=orders')
    expect(tapLine(null)).toBe('None since the app opened')
  })
})

describe('briefingCacheWords', () => {
  const store = (names: Record<string, string[]>) => ({
    has: async (name: string) => name in names,
    open: async (name: string) => ({ keys: async () => names[name] ?? [] }),
  })

  it('says when the shell has no browser cache', async () => {
    expect(await briefingCacheWords(undefined)).toBe('Not in this shell')
  })

  it('says whether saved briefings are in it, without making it', async () => {
    let opened = false
    const empty = { has: async () => false, open: async () => ((opened = true), { keys: async () => [] }) }
    expect(await briefingCacheWords(empty)).toBe('There; no briefings saved yet')
    expect(opened).toBe(false)
    expect(await briefingCacheWords(store({ 'cc-briefings': ['a', 'b'] }))).toBe('There; 2 briefings saved')
    expect(await briefingCacheWords(store({ 'cc-briefings': ['a'] }))).toBe('There; 1 briefing saved')
  })

  it("says when it can't be read", async () => {
    expect(await briefingCacheWords({ has: () => Promise.reject(new Error('SecurityError')), open: async () => ({ keys: async () => [] }) })).toBe(
      'There, but it couldn’t be read (SecurityError)',
    )
  })
})
