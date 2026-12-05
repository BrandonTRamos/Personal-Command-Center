import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

// The module holds the app's one bridge, so each test starts from a fresh copy of it.
let state: typeof import('./bridgeState')
beforeEach(async () => {
  vi.resetModules()
  state = await import('./bridgeState')
})

describe('bridgeState', () => {
  it('has no bridge and no tap until one is connected', () => {
    expect(state.connectedBridge()).toBeNull()
    expect(state.lastNotificationTap()).toBeNull()
  })

  it('holds the bridge once connected, and tells whoever is listening', () => {
    const native = new FakeNativeBridge()
    const changes = vi.fn()
    state.onNativeChange(changes)
    const bridge = native.openPage()
    state.connectNativeBridge(bridge)
    expect(state.connectedBridge()).toBe(bridge)
    expect(changes).toHaveBeenCalledTimes(1)
  })

  it('keeps the tap the app was opened from', async () => {
    const native = new FakeNativeBridge()
    native.notifications.tap('/?note=n1')
    state.connectNativeBridge(native.openPage())
    await settle()
    expect(state.lastNotificationTap()).toBe('/?note=n1')
  })

  it('keeps the latest tap while the app is open, telling listeners each time', async () => {
    const native = new FakeNativeBridge()
    state.connectNativeBridge(native.openPage())
    await settle()
    const changes = vi.fn()
    state.onNativeChange(changes)
    native.notifications.tap('/?page=orders')
    native.notifications.tap('/?house=job-1')
    expect(state.lastNotificationTap()).toBe('/?house=job-1')
    expect(changes).toHaveBeenCalledTimes(2)
  })

  it('stops telling a listener that has stopped', () => {
    const native = new FakeNativeBridge()
    const changes = vi.fn()
    state.onNativeChange(changes)()
    state.connectNativeBridge(native.openPage())
    native.notifications.tap('/?page=aws')
    expect(changes).not.toHaveBeenCalled()
  })
})
