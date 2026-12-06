import { describe, expect, it } from 'vitest'
import type { NotificationTarget } from '../lib/openFromNotification'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { followNotificationTargets } from './notificationTaps'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('followNotificationTargets', () => {
  it('opens the tapped screen once on a cold launch, and not again when reopened later', async () => {
    const native = new FakeNativeBridge()
    native.notifications.tap('/?note=n1')

    const firstLaunch: NotificationTarget[] = []
    followNotificationTargets(native.openPage().notifications, (target) => firstLaunch.push(target))
    await settle()
    expect(firstLaunch).toEqual([{ note: 'n1' }])

    const relaunched = native.endApp()
    const secondLaunch: NotificationTarget[] = []
    followNotificationTargets(relaunched.openPage().notifications, (target) => secondLaunch.push(target))
    await settle()
    expect(secondLaunch).toEqual([])
  })

  it('routes taps while the app is open without reloading, for all five target kinds', async () => {
    const native = new FakeNativeBridge()
    const opened: NotificationTarget[] = []
    followNotificationTargets(native.openPage().notifications, (target) => opened.push(target))
    await settle()

    native.notifications.tap('/?briefing=b1')
    native.notifications.tap('/?note=n1')
    native.notifications.tap('/?page=orders')
    native.notifications.tap('/?house=home-maintenance-v1-row-2')
    native.notifications.tap('/?page=aws')

    expect(opened).toEqual([
      { briefing: 'b1' },
      { note: 'n1' },
      { page: 'orders' },
      { house: 'home-maintenance-v1-row-2' },
      { page: 'aws' },
    ])
  })

  it('opens each of the five target kinds from a cold launch', async () => {
    const cases: [string, NotificationTarget][] = [
      ['/?briefing=b1', { briefing: 'b1' }],
      ['/?note=n1', { note: 'n1' }],
      ['/?page=orders', { page: 'orders' }],
      ['/?house=home-maintenance-v1-row-2', { house: 'home-maintenance-v1-row-2' }],
      ['/?page=aws', { page: 'aws' }],
    ]
    for (const [url, expected] of cases) {
      const native = new FakeNativeBridge()
      native.notifications.tap(url)
      const opened: NotificationTarget[] = []
      followNotificationTargets(native.openPage().notifications, (target) => opened.push(target))
      await settle()
      expect(opened, url).toEqual([expected])
    }
  })

  it('does nothing for missing, root, unknown, or off-origin addresses', async () => {
    // Missing address (launched without a notification tap).
    const native = new FakeNativeBridge()
    const opened: NotificationTarget[] = []
    followNotificationTargets(native.openPage().notifications, (target) => opened.push(target))
    await settle()

    // Live taps with root, unknown, empty, or non-relative addresses.
    native.notifications.tap('/')
    native.notifications.tap('')
    native.notifications.tap('/?page=unknown')
    native.notifications.tap('/?foo=bar')
    native.notifications.tap('https://other.example/?note=n1')
    native.notifications.tap('//other.example/?note=n1')
    expect(opened).toEqual([])

    // Cold launch with an unknown address also opens no screen.
    const cold = new FakeNativeBridge()
    cold.notifications.tap('/?page=unknown')
    const coldOpened: NotificationTarget[] = []
    followNotificationTargets(cold.openPage().notifications, (target) => coldOpened.push(target))
    await settle()
    expect(coldOpened).toEqual([])
  })

  it('stops routing after cleanup and keeps later taps for the next page', async () => {
    const native = new FakeNativeBridge()
    const first: NotificationTarget[] = []
    const stop = followNotificationTargets(native.openPage().notifications, (target) => first.push(target))
    await settle()
    stop()

    native.notifications.tap('/?page=orders')
    const next: NotificationTarget[] = []
    followNotificationTargets(native.openPage().notifications, (target) => next.push(target))
    await settle()

    expect(first).toEqual([])
    expect(next).toEqual([{ page: 'orders' }])
  })
})
