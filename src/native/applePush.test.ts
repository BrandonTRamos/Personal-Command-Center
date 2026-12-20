import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import {
  appleRegistrationDeps,
  cleanupApplePush,
  enableApplePush,
  localApplePushStorage,
  markAppleDeviceSeen,
  readApplePushState,
  recordAppleVisit,
  type ApplePushStorage,
  type StoredApplePush,
} from './applePush'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function memoryStorage(initial: StoredApplePush | null = null): ApplePushStorage & { value: StoredApplePush | null } {
  const box = {
    value: initial,
    get: () => box.value,
    set: (record: StoredApplePush) => {
      box.value = record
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
  storedDeviceId = undefined as string | undefined,
  registered = false,
} = {}) {
  const native = new FakeNativeBridge()
  native.notifications.permission = permission
  if (storedAddress) {
    native.notifications.address = storedAddress
    native.notifications.persistedAddress = storedAddress
  }
  const page = native.openPage()
  const storage = memoryStorage(
    storedAddress
      ? storedDeviceId
        ? { address: storedAddress, deviceId: storedDeviceId }
        : { address: storedAddress }
      : null,
  )
  const state = {
    rows: [] as { id: string; kind: 'apple'; endpoint: string }[],
    seen: [] as string[],
    updated: [] as { id: string; endpoint: string }[],
    removed: [] as { endpoint: string; deviceId?: string }[],
    told: [] as string[],
    saveFails: false,
    lookupFails: false,
    current: true,
  }
  if (registered && storedAddress) {
    const id = storedDeviceId ?? 'device-0'
    state.rows.push({ id, kind: 'apple', endpoint: storedAddress })
  }
  const deps = appleRegistrationDeps({
    notifications: page.notifications,
    storage,
    isCurrent: () => state.current,
    checked: (next) => state.told.push(next),
    findDevice: async (endpoint) => {
      if (state.lookupFails) throw new Error('Network error')
      // Match real async server lookup timing so concurrent checks overlap.
      const id = state.rows.find((row) => row.endpoint === endpoint)?.id ?? null
      await new Promise((resolve) => setTimeout(resolve, 0))
      return id
    },
    createDevice: async (sub) => {
      if (state.saveFails) throw new Error('Network error')
      const id = `device-${state.rows.length}`
      state.rows.push({ id, kind: 'apple', endpoint: sub.endpoint })
      return id
    },
    updateDevice: async (id, endpoint) => {
      if (state.lookupFails || state.saveFails) throw new Error('Network error')
      const row = state.rows.find((r) => r.id === id)
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (!row) return false
      row.endpoint = endpoint
      state.updated.push({ id, endpoint })
      return true
    },
    recordSeen: async (id) => {
      if (state.lookupFails) throw new Error('Network error')
      if (!state.rows.some((row) => row.id === id)) return false
      state.seen.push(id)
      return true
    },
  })
  const removeRemote = async (target: { endpoint: string; deviceId?: string }) => {
    state.removed.push(target)
    state.rows = state.rows.filter(
      (row) => row.endpoint !== target.endpoint && (target.deviceId === undefined || row.id !== target.deviceId),
    )
  }
  return { native, page, storage, state, deps, removeRemote }
}

describe('Apple push registration over the native bridge', () => {
  it('starts off before permission is asked and turns on when Brandon allows', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
    expect(native.notifications.asked).toBe(0)

    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(native.notifications.asked).toBe(1)
    expect(native.notifications.registrations).toBe(1)
    expect(storage.value).toEqual({ address: 'f'.repeat(64), deviceId: 'device-0' })
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: 'f'.repeat(64) }])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
  })

  it('is blocked when permission is refused, and never asks Apple for an address', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.choice = 'denied'
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'blocked', deviceId: null })
    expect(native.notifications.asked).toBe(1)
    expect(native.notifications.registrations).toBe(0)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'blocked',
      deviceId: null,
    })
  })

  it('undoes a failed save so the phone stays off even though iOS granted permission', async () => {
    const { page, storage, state, deps } = phoneWorld()
    state.saveFails = true
    await expect(enableApplePush(page.notifications, deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
  })

  it('undoes a turn-on when Apple gives no push address', async () => {
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.address = null
    await expect(enableApplePush(page.notifications, deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(storage.value).toBeNull()
    expect(state.rows).toEqual([])
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
  })

  it('says unable to verify when the server is unreachable, keeping local state until a tap checks again', async () => {
    const address = 'a'.repeat(64)
    const { page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    state.lookupFails = true
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'unverified',
      deviceId: null,
    })
    expect(storage.value).toEqual({ address, deviceId: 'device-0' })

    state.lookupFails = false
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
  })

  it('restores a registration the server dropped without prompting iOS again', async () => {
    const oldAddress = '1'.repeat(64)
    const newAddress = '2'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      storedDeviceId: 'device-0',
      registered: false,
    })
    native.notifications.address = newAddress

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
    expect(native.notifications.asked).toBe(0)
    expect(storage.value).toEqual({ address: newAddress, deviceId: 'device-0' })
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
  })

  it('restores a registration the server dropped when the app opens (markSeen), telling an open toggle on', async () => {
    const address = '1'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-9',
      registered: false,
    })

    expect(await markAppleDeviceSeen(page.notifications, deps, 'device-9')).toBe('device-0')
    expect(native.notifications.asked).toBe(0)
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: address }])
    expect(storage.value).toEqual({ address, deviceId: 'device-0' })
    expect(state.seen).toEqual(['device-0'])
    expect(state.told).toEqual(['on'])
  })

  it('updates the single existing record when Apple gives the phone a new push address on Settings open', async () => {
    const oldAddress = '1'.repeat(64)
    const newAddress = '2'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.address = newAddress

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
    expect(state.updated).toEqual([{ id: 'device-0', endpoint: newAddress }])
    expect(storage.value).toEqual({ address: newAddress, deviceId: 'device-0' })
  })

  it('updates the single existing record when Apple rotates the push address while app is open (with cached id)', async () => {
    const oldAddress = '1'.repeat(64)
    const newAddress = '2'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.address = newAddress

    expect(await markAppleDeviceSeen(page.notifications, deps, 'device-0')).toBe('device-0')
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
    expect(state.updated).toEqual([{ id: 'device-0', endpoint: newAddress }])
    expect(storage.value).toEqual({ address: newAddress, deviceId: 'device-0' })
    expect(state.seen).toEqual(['device-0'])
    expect(state.told).toEqual(['on'])
  })

  it('updates the single existing record on cold launch even when local storage has no deviceId yet', async () => {
    const oldAddress = '1'.repeat(64)
    const newAddress = '2'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      registered: true,
    })
    native.notifications.address = newAddress

    expect(await markAppleDeviceSeen(page.notifications, deps, null)).toBe('device-0')
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
    expect(state.updated).toEqual([{ id: 'device-0', endpoint: newAddress }])
    expect(storage.value).toEqual({ address: newAddress, deviceId: 'device-0' })
  })

  it('reports unable to verify and keeps the old local record when server is unreachable during an address rotation', async () => {
    const oldAddress = '1'.repeat(64)
    const newAddress = '2'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.address = newAddress
    state.lookupFails = true

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'unverified',
      deviceId: null,
    })
    expect(storage.value).toEqual({ address: oldAddress, deviceId: 'device-0' })
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: oldAddress }])

    await expect(markAppleDeviceSeen(page.notifications, deps, 'device-0')).rejects.toThrow()
    expect(state.told).toEqual(['unverified'])

    state.lookupFails = false
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
    expect(storage.value).toEqual({ address: newAddress, deviceId: 'device-0' })
  })

  it('serializes overlapping checks so a phone never gets two records', async () => {
    const address = '3'.repeat(64)
    const { page, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-old',
      registered: false,
    })

    const [settingsResult, seenResult] = await Promise.all([
      readApplePushState(page.notifications, deps, { available: true }),
      markAppleDeviceSeen(page.notifications, deps, null),
    ])

    expect(settingsResult).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(seenResult).toBe('device-0')
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: address }])
  })

  it('serializes overlapping checks during an address rotation so only one record is updated', async () => {
    const oldAddress = '4'.repeat(64)
    const newAddress = '5'.repeat(64)
    const { native, page, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      registered: true,
    })
    native.notifications.address = newAddress

    const [settingsResult, seenResult] = await Promise.all([
      readApplePushState(page.notifications, deps, { available: true }),
      markAppleDeviceSeen(page.notifications, deps, null),
    ])

    expect(settingsResult).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(seenResult).toBe('device-0')
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
    expect(state.updated).toHaveLength(1)
  })

  it('stays off after turning off in Settings even though iOS permission stays granted, and turns back on cleanly', async () => {
    const address = 'c'.repeat(64)
    const { native, page, storage, state, deps, removeRemote } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.badge = 3
    native.notifications.delivered = 4
    native.notifications.registered = true
    native.notifications.address = address

    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, true)
    expect(storage.value).toBeNull()
    expect(state.removed).toEqual([{ endpoint: address, deviceId: 'device-0' }])
    expect(state.rows).toEqual([])
    expect(native.notifications.registered).toBe(false)
    expect(native.notifications.unregistrations).toBe(1)
    expect(native.notifications.badge).toBe(0)
    expect(native.notifications.delivered).toBe(0)
    expect(native.notifications.removedDelivered).toBe(1)
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })

    // Turning back on does not re-prompt iOS and registers again.
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(native.notifications.asked).toBe(0)
    expect(native.notifications.registered).toBe(true)
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: address }])
  })

  it('clears local state, unregisters, clears badge and removes delivered notifications without calling the server on session loss', async () => {
    const address = 'd'.repeat(64)
    const { native, page, storage, state, deps, removeRemote } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.badge = 2
    native.notifications.delivered = 5
    native.notifications.registered = true
    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, false)
    expect(storage.value).toBeNull()
    expect(state.removed).toEqual([])
    expect(state.rows).toHaveLength(1)
    expect(native.notifications.registered).toBe(false)
    expect(native.notifications.unregistrations).toBe(1)
    expect(native.notifications.badge).toBe(0)
    expect(native.notifications.delivered).toBe(0)
    expect(native.notifications.removedDelivered).toBe(1)
    // Signing back in later leaves notifications off until turned on again.
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
  })

  it('still unregisters, clears badge and removes delivered notifications even when local storage was already empty', async () => {
    const { native, page, storage, state, removeRemote } = phoneWorld({ permission: 'granted' })
    native.notifications.badge = 1
    native.notifications.delivered = 2
    native.notifications.registered = true

    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, true)
    expect(state.removed).toEqual([])
    expect(native.notifications.registered).toBe(false)
    expect(native.notifications.badge).toBe(0)
    expect(native.notifications.delivered).toBe(0)
  })

  it('does not let a stalled network hold up sign-out cleanup', async () => {
    vi.useFakeTimers()
    const address = 'a'.repeat(64)
    const { native, page, storage } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.badge = 4
    native.notifications.delivered = 2
    native.notifications.registered = true

    const finished = cleanupApplePush(
      { notifications: page.notifications, storage, removeRemote: () => new Promise(() => {}) },
      true,
    )
    await vi.advanceTimersByTimeAsync(2_000)
    await finished

    expect(storage.value).toBeNull()
    expect(native.notifications.registered).toBe(false)
    expect(native.notifications.badge).toBe(0)
    expect(native.notifications.delivered).toBe(0)
  })

  it('removes a notification delivered while unregistering on sign-out', async () => {
    const address = 'f'.repeat(64)
    const { native, page, storage, removeRemote } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.registered = true
    let started!: () => void
    const unregisterStarted = new Promise<void>((resolve) => {
      started = resolve
    })
    let finish!: () => void
    const finishUnregister = new Promise<void>((resolve) => {
      finish = resolve
    })
    const origUnregister = page.notifications.unregister
    page.notifications.unregister = async () => {
      started()
      await finishUnregister
      await origUnregister()
    }

    const clearing = cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, false)
    await unregisterStarted
    native.notifications.delivered = 1
    finish()
    await clearing
    expect(native.notifications.delivered).toBe(0)
  })

  it('records seenAt on app open and reports unverified if offline', async () => {
    const address = 'e'.repeat(64)
    const { page, state, deps } = phoneWorld({
      permission: 'provisional',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    expect(await markAppleDeviceSeen(page.notifications, deps, null)).toBe('device-0')
    expect(state.seen).toEqual(['device-0'])
    expect(state.told).toEqual(['on'])

    state.lookupFails = true
    await expect(markAppleDeviceSeen(page.notifications, deps, 'device-0')).rejects.toThrow()
    expect(state.told).toEqual(['on', 'unverified'])
  })

  it('says blocked when permission was revoked in iPhone Settings, including to an open toggle, and unavailable in demo mode', async () => {
    const address = 'b'.repeat(64)
    const { native, page, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.permission = 'denied'
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'blocked',
      deviceId: null,
    })
    expect(await readApplePushState(page.notifications, deps, { available: false })).toEqual({
      state: 'unavailable',
      deviceId: null,
    })
    expect(await markAppleDeviceSeen(page.notifications, deps, 'device-0')).toBeNull()
    expect(state.seen).toEqual([])
    expect(state.told).toEqual(['blocked'])
    expect(native.notifications.registrations).toBe(0)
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

  it('does not update storage or server if sign-out happens while an address rotation check is in flight', async () => {
    const oldAddress = '6'.repeat(64)
    const newAddress = '7'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: oldAddress,
      storedDeviceId: 'device-0',
      registered: true,
    })
    native.notifications.address = newAddress
    const origRegister = page.notifications.register
    page.notifications.register = async () => {
      state.current = false
      storage.clear()
      return origRegister()
    }

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
    expect(storage.value).toBeNull()
    expect(state.updated).toEqual([])
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: oldAddress }])
  })

  it('clears the icon badge and records seenAt on opening and on return, leaving the badge alone when hidden', async () => {
    const address = 'e'.repeat(64)
    const { native, page, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      registered: true,
    })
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
    const { native, page, state, deps } = phoneWorld({
      permission: 'granted',
      storedAddress: address,
      registered: true,
    })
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

describe('surviving iOS web-storage eviction via native savedAddress', () => {
  it('keeps Settings on and re-hydrates local storage when web storage was evicted', async () => {
    const address = 'a'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.address = address
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })

    // iOS evicts web storage while the keychain keeps Brandon signed in and UserDefaults keeps the push address.
    storage.clear()
    expect(storage.value).toBeNull()

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
    expect(storage.value).toEqual({ address, deviceId: 'device-0' })
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: address }])
  })

  it('still clears the icon badge and records seenAt when web storage was evicted', async () => {
    const address = 'b'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.address = address
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })

    storage.clear()
    native.notifications.badge = 3

    let cachedId: string | null = null
    await recordAppleVisit(page.notifications, {
      visible: true,
      markSeen: async () => {
        cachedId = await markAppleDeviceSeen(page.notifications, deps, cachedId)
      },
    })

    expect(native.notifications.badge).toBe(0)
    expect(cachedId).toBe('device-0')
    expect(state.seen).toEqual(['device-0'])
    expect(storage.value).toEqual({ address, deviceId: 'device-0' })
  })

  it('restores a dropped server row without prompting when web storage was evicted', async () => {
    const oldAddress = 'c'.repeat(64)
    const newAddress = 'd'.repeat(64)
    const { native, page, storage, state, deps } = phoneWorld()
    native.notifications.address = oldAddress
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(native.notifications.asked).toBe(1)

    // Both web storage and the server row are gone, and Apple gives a fresh address.
    storage.clear()
    state.rows = []
    native.notifications.address = newAddress

    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'on',
      deviceId: 'device-0',
    })
    expect(native.notifications.asked).toBe(1)
    expect(state.rows).toEqual([{ id: 'device-0', kind: 'apple', endpoint: newAddress }])
    expect(storage.value).toEqual({ address: newAddress, deviceId: 'device-0' })
  })

  it('still removes the server row and clears native savedAddress on sign-out after web storage was evicted', async () => {
    const address = 'e'.repeat(64)
    const { native, page, storage, state, deps, removeRemote } = phoneWorld()
    native.notifications.address = address
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })

    storage.clear()
    native.notifications.badge = 2
    native.notifications.delivered = 3

    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, true)

    expect(state.removed).toEqual([{ endpoint: address, deviceId: undefined }])
    expect(state.rows).toEqual([])
    expect(native.notifications.registered).toBe(false)
    expect(native.notifications.badge).toBe(0)
    expect(native.notifications.delivered).toBe(0)
    expect(await page.notifications.savedAddress()).toEqual({ address: null })
    // Signing back in later stays off rather than re-hydrating.
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
  })

  it('stays off after explicit disable or session loss even when local storage is empty', async () => {
    const address = '9'.repeat(64)
    const { native, page, storage, deps, removeRemote } = phoneWorld()
    native.notifications.address = address
    expect(await enableApplePush(page.notifications, deps)).toEqual({ state: 'on', deviceId: 'device-0' })

    await cleanupApplePush({ notifications: page.notifications, storage, removeRemote }, false)
    expect(storage.value).toBeNull()
    expect(await page.notifications.savedAddress()).toEqual({ address: null })
    expect(await readApplePushState(page.notifications, deps, { available: true })).toEqual({
      state: 'off',
      deviceId: null,
    })
  })
})

describe('localApplePushStorage', () => {
  const map = new Map<string, string>()
  beforeEach(() => {
    map.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    })
  })

  it('stores address with deviceId and reads it back', () => {
    const storage = localApplePushStorage('cc-apple-push')
    expect(storage.get()).toBeNull()

    storage.set({ address: 'b'.repeat(64), deviceId: 'device-1' })
    expect(storage.get()).toEqual({ address: 'b'.repeat(64), deviceId: 'device-1' })

    storage.clear()
    expect(storage.get()).toBeNull()
  })

  it('treats the plain-address form of earlier builds as no saved address', () => {
    const storage = localApplePushStorage('cc-apple-push')
    map.set('cc-apple-push', 'a'.repeat(64))
    expect(storage.get()).toBeNull()
    map.set('cc-apple-push', '9'.repeat(64))
    expect(storage.get()).toBeNull()
  })
})
