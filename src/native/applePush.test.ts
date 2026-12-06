import { describe, expect, it } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import {
  appleRegistrationDeps,
  cleanupApplePush,
  enableApplePush,
  markAppleDeviceSeen,
  readApplePushState,
  recordAppleVisit,
  type ApplePushStorage,
} from './applePush'

function memoryStorage(initial: string | null = null): ApplePushStorage & { value: string | null } {
  const box = {
    value: initial,
    get: () => box.value,
    set: (address: string) => {
      box.value = address
    },
    clear: () => {
      box.value = null
    },
  }
  return box
}

function phoneWorld({
  permission = 'not-asked' as 'not-asked' | 'granted' | 'denied' | 'provisional',
  storedAddress = null as string | null,
  registered = false,
} = {}) {
  const native = new FakeNativeBridge()
  native.notifications.permission = permission
  const page = native.openPage()
  const storage = memoryStorage(storedAddress)
  const state = {
    rows: [] as { id: string; kind: 'apple'; endpoint: string }[],
    seen: [] as string[],
    removed: [] as string[],
    told: [] as string[],
    saveFails: false,
    lookupFails: false,
    current: true,
  }
  if (registered && storedAddress) {
    state.rows.push({ id: 'device-0', kind: 'apple', endpoint: storedAddress })
  }
  const deps = appleRegistrationDeps({
    notifications: page.notifications,
    storage,
    isCurrent: () => state.current,
    checked: (next) => state.told.push(next),
    findDevice: async (endpoint) => {
      if (state.lookupFails) throw new Error('Network error')
      return state.rows.find((row) => row.endpoint === endpoint)?.id ?? null
    },
    createDevice: async (sub) => {
      if (state.saveFails) throw new Error('Network error')
      const id = `device-${state.rows.length}`
      state.rows.push({ id, kind: 'apple', endpoint: sub.endpoint })
      return id
    },
    recordSeen: async (id) => {
      if (state.lookupFails) throw new Error('Network error')
      if (!state.rows.some((row) => row.id === id)) return false
      state.seen.push(id)
      return true
    },
  })
  const removeRemote = async (endpoint: string) => {
    state.removed.push(endpoint)
    state.rows = state.rows.filter((row) => row.endpoint !== endpoint)
  }
  return { native, page, storage, state, deps, removeRemote }
}

describe('Apple push registration over the native bridge', () => {
  it('starts off before permission is asked and turns on when Brandon allows', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'off', deviceId: null })
    expect(native.notifications.asked).toBe(0)

    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(native.notifications.asked).toBe(1)
    expect(native.notifications.registrations).toBe(1)
    expect(storage.value).toBe('f'.repeat(64))
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: 'f'.repeat(64) }])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'on', deviceId: 'device-0' })
  })

  it('is blocked when permission is refused, and never asks Apple for an address', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.choice = 'denied'
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'blocked', deviceId: null })
    expect(native.notifications.asked).toBe(1)
    expect(native.notifications.registrations).toBe(0)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'blocked', deviceId: null })
  })

  it('undoes a failed save so the phone stays off even though iOS granted permission', async () => {
    const { page, storage, state, deps } = phoneWorld()
    state.saveFails = true
    await expect(enableApplePush(page.notifications, deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'off', deviceId: null })
  })

  it('undoes a turn-on when Apple gives no push address', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.address = null
    await expect(enableApplePush(page.notifications, deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'off', deviceId: null })
  })

  it('says unable to verify when the server is unreachable, keeping local state until a tap checks again', async () => {
    const address = 'a'.repeat(64)
    const { page, storage, state, deps } = phoneWorld({ permission: 'granted', storedAddress: address, registered: true })
    state.lookupFails = true
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'unverified', deviceId: null })
    expect(storage.value).toBe(address)

    state.lookupFails = false
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'on', deviceId: 'device-0' })
  })

  it('restores a registration the server dropped without prompting iOS again', async () => {
    const oldAddress = '1'.repeat(64)
    const newAddress = '2'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({ permission: 'granted', storedAddress: oldAddress, registered: false })
    native.notifications.address = newAddress

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(native.notifications.asked).toBe(0)
    expect(native.notifications.registrations).toBe(1)
    expect(storage.value).toBe(newAddress)
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
  })

  it('stays off after turning off in Settings even though iOS permission stays granted, and turns back on cleanly', async () => {
    const address = 'c'.repeat(64)
    const { native, page, storage, state, deps, removeRemote } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      registered: true,
    })
    native.notifications.badge = 3
    native.notifications.address = address

    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, true)
    expect(storage.value).toBeNull()
    expect(state.removed).toEqual([address])
    expect(state.rows).toEqual([])
    expect(native.notifications.badge).toBe(0)
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'off', deviceId: null })

    // Turning back on does not re-prompt iOS and registers again.
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(native.notifications.asked).toBe(0)
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: address }])
  })

  it('clears local state without calling the server on local-only cleanup', async () => {
    const address = 'd'.repeat(64)
    const { native, page, storage, state, removeRemote } = phoneWorld({ permission: 'granted', storedAddress: address, registered: true })
    native.notifications.badge = 2
    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, false)
    expect(storage.value).toBeNull()
    expect(state.removed).toEqual([])
    expect(state.rows).toHaveLength(1)
    expect(native.notifications.badge).toBe(0)
  })

  it('records seenAt on app open and reports unverified if offline', async () => {
    const address = 'e'.repeat(64)
    const { page, state, deps } = phoneWorld({ permission: 'provisional', storedAddress: address, registered: true })
    expect(await markAppleDeviceSeen(page.notifications, deps, null)).toBe('device-0')
    expect(state.seen).toEqual(['device-0'])
    expect(state.told).toEqual(['on'])

    state.lookupFails = true
    await expect(markAppleDeviceSeen(page.notifications, deps, 'device-0')).rejects.toThrow()
    expect(state.told).toEqual(['on', 'unverified'])
  })

  it('says blocked if permission was revoked in iPhone Settings, and unavailable in demo mode', async () => {
    const address = 'b'.repeat(64)
    const { native, page, deps } = phoneWorld({ permission: 'granted', storedAddress: address, registered: true })
    native.notifications.permission = 'denied'
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({ state: 'blocked', deviceId: null })
    expect(await readApplePushState(page.notifications, deps, { available: false })).toEqual({ state: 'unavailable', deviceId: null })
  })

  it('backs out if the user signs out while turning notifications on', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    const origRegister = page.notifications.register
    page.notifications.register = async () => {
      state.current = false
      return origRegister()
    }
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'off', deviceId: null })
    expect(native.notifications.registrations).toBe(1)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
  })

  it('clears the icon badge and records seenAt on opening and on return, leaving the badge alone when hidden', async () => {
    const address = 'e'.repeat(64)
    const { native, page, state, deps } = phoneWorld({ permission: 'granted', storedAddress: address, registered: true })
    let cachedId: string | null = null
    const mark = async () => {
      cachedId = await markAppleDeviceSeen(page.notifications, deps, cachedId)
    }

    // Opening the app with 3 unread items on the badge.
    native.notifications.badge = 3
    await recordAppleVisit(page.notifications, { visible: true, markSeen: mark })
    expect(native.notifications.badge).toBe(0)
    expect(state.seen).toEqual(['device-0'])

    // Leaving the app records seenAt without touching the badge.
    native.notifications.badge = 1
    await recordAppleVisit(page.notifications, { visible: false, markSeen: mark })
    expect(native.notifications.badge).toBe(1)
    expect(state.seen).toEqual(['device-0', 'device-0'])

    // Returning from the background clears the badge and records seenAt again.
    native.notifications.badge = 2
    await recordAppleVisit(page.notifications, { visible: true, markSeen: mark })
    expect(native.notifications.badge).toBe(0)
    expect(state.seen).toEqual(['device-0', 'device-0', 'device-0'])
  })

  it('still clears the icon badge while offline, and still records seenAt if iOS refuses setBadge', async () => {
    const address = 'e'.repeat(64)
    const { native, page, state, deps } = phoneWorld({ permission: 'granted', storedAddress: address, registered: true })
    native.notifications.badge = 4
    state.lookupFails = true

    await expect(
      recordAppleVisit(page.notifications, {
        visible: true,
        markSeen: async () => {
          await markAppleDeviceSeen(page.notifications, deps, 'device-0')
        },
      }),
    ).rejects.toThrow()
    expect(native.notifications.badge).toBe(0)

    state.lookupFails = false
    page.notifications.setBadge = async () => {
      throw new Error('Badge not set')
    }
    await recordAppleVisit(page.notifications, {
      visible: true,
      markSeen: async () => {
        await markAppleDeviceSeen(page.notifications, deps, 'device-0')
      },
    })
    expect(state.seen).toEqual(['device-0'])
  })
})
