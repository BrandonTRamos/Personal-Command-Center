import { describe, expect, it } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { allowsNotifying, followTaps, toNotificationPermission } from './notifications'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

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

describe('toNotificationPermission', () => {
  it('maps iOS permissions to the registration rules permission values', () => {
    expect(toNotificationPermission('granted')).toBe('granted')
    expect(toNotificationPermission('provisional')).toBe('granted')
    expect(toNotificationPermission('ephemeral')).toBe('granted')
    expect(toNotificationPermission('denied')).toBe('denied')
    expect(toNotificationPermission('not-asked')).toBe('default')
    expect(toNotificationPermission('unknown')).toBe('default')
  })
})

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

describe('unregister and removeDelivered', () => {
  it('saves the registered address across relaunches and clears it on unregister alongside any pending tap', async () => {
    const native = new FakeNativeBridge()
    const page = native.openPage()
    expect(await page.notifications.savedAddress()).toEqual({ address: null })
    await page.notifications.register()
    native.notifications.tap('/?note=n1')
    expect(native.notifications.registered).toBe(true)
    expect(await page.notifications.savedAddress()).toEqual({ address: 'f'.repeat(64) })

    const relaunched = native.endApp().openPage()
    expect(await relaunched.notifications.savedAddress()).toEqual({ address: 'f'.repeat(64) })

    await relaunched.notifications.unregister()
    expect(native.notifications.registered).toBe(false)
    expect(native.notifications.unregistrations).toBe(1)
    expect(await relaunched.notifications.savedAddress()).toEqual({ address: null })
    expect(await relaunched.notifications.openedFrom()).toEqual({})
  })

  it('removes delivered notifications from the lock screen and Notification Centre', async () => {
    const native = new FakeNativeBridge()
    const page = native.openPage()
    native.notifications.delivered = 3

    await page.notifications.removeDelivered()
    expect(native.notifications.delivered).toBe(0)
    expect(native.notifications.removedDelivered).toBe(1)
  })
})
