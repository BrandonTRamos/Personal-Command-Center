import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'

// The module holds the app's one bridge, so each test starts from a fresh copy of it.
let state: typeof import('./bridgeState')
beforeEach(async () => {
  vi.resetModules()
  state = await import('./bridgeState')
})

describe('bridgeState', () => {
  it('has no bridge until one is connected', () => {
    expect(state.connectedBridge()).toBeNull()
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

  it('resolves waitForBridge before or after the bridge connects', async () => {
    const native = new FakeNativeBridge()
    const waiting = state.waitForBridge()
    const bridge = native.openPage()
    state.connectNativeBridge(bridge)
    expect(await waiting).toBe(bridge)
    expect(await state.waitForBridge()).toBe(bridge)
  })

  it('leaves the cold-launch tap unconsumed when the bridge connects', async () => {
    const native = new FakeNativeBridge()
    native.notifications.tap('/?note=n1')
    const bridge = native.openPage()
    state.connectNativeBridge(bridge)
    expect(await bridge.notifications.openedFrom()).toEqual({ url: '/?note=n1' })
  })

  it('stops telling a listener that has stopped', () => {
    const native = new FakeNativeBridge()
    const changes = vi.fn()
    state.onNativeChange(changes)()
    state.connectNativeBridge(native.openPage())
    expect(changes).not.toHaveBeenCalled()
  })
})
