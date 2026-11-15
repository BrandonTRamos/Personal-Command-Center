import { describe, expect, it } from 'vitest'
import { enableDevice, ensureRegistered, markSeen, pushStatus, readPushState, type Subscription } from './pushRegistration'

/** A browser that may hold a push subscription, and a server table of registered devices. */
function world({ subscribed = true, rows = [] as string[] } = {}) {
  const state = {
    subscribed,
    rows: rows.map((endpoint, i) => ({ id: `device-${i}`, endpoint })),
    seen: [] as string[],
    saveFails: false,
    lookupFails: false,
    current: true,
  }
  const sub: Subscription = {
    endpoint: 'https://push.example/device',
    keys: { p256dh: 'p', auth: 'a' },
    unsubscribe: async () => { state.subscribed = false; return true },
  }
  const deps = {
    isCurrent: () => state.current,
    getSubscription: async () => (state.subscribed ? sub : null),
    subscribe: async () => { state.subscribed = true; return sub },
    findDevice: async (endpoint: string) => {
      if (state.lookupFails) throw new Error('Network error')
      // The server answers from the table as it was when asked; the answer arrives a moment later.
      const id = state.rows.find((row) => row.endpoint === endpoint)?.id ?? null
      await new Promise((resolve) => setTimeout(resolve, 0))
      return id
    },
    createDevice: async (s: Subscription) => {
      if (state.saveFails) throw new Error('Network error')
      const id = `device-${state.rows.length}`
      state.rows.push({ id, endpoint: s.endpoint })
      return id
    },
    touch: async (id: string) => {
      if (!state.rows.some((row) => row.id === id)) return false
      state.seen.push(id)
      return true
    },
  }
  return { state, deps, sub }
}

describe('pushStatus', () => {
  const base = { available: true, permission: 'granted' as NotificationPermission, subscribed: true, registered: true as boolean | null }

  it('is on only when the browser is subscribed and the server has this device', () => {
    expect(pushStatus(base)).toBe('on')
  })

  it('needs registering again when the server has lost this device', () => {
    expect(pushStatus({ ...base, registered: false })).toBe('register')
  })

  it('trusts the subscription when the server could not be asked', () => {
    expect(pushStatus({ ...base, registered: null })).toBe('on')
  })

  it('is off with no subscription, or without permission to show notifications', () => {
    expect(pushStatus({ ...base, subscribed: false, registered: false })).toBe('off')
    expect(pushStatus({ ...base, permission: 'default' })).toBe('off')
  })

  it('is blocked when permission was denied and unavailable without push support', () => {
    expect(pushStatus({ ...base, permission: 'denied' })).toBe('blocked')
    expect(pushStatus({ ...base, available: false })).toBe('unavailable')
  })
})

describe('enableDevice', () => {
  it('subscribes and registers the device', async () => {
    const { state, deps } = world({ subscribed: false })
    expect(await enableDevice(deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(state.subscribed).toBe(true)
    expect(state.rows).toHaveLength(1)
  })

  it('reuses an existing registration instead of adding a second', async () => {
    const { state, deps, sub } = world({ rows: ['https://push.example/device'] })
    expect(await enableDevice(deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(state.rows.map((row) => row.endpoint)).toEqual([sub.endpoint])
  })

  it('removes the browser subscription and says so when saving the device fails', async () => {
    const { state, deps } = world({ subscribed: false })
    state.saveFails = true
    await expect(enableDevice(deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(state.subscribed).toBe(false)
  })

  it('removes the browser subscription when the server cannot be reached at all', async () => {
    const { state, deps } = world({ subscribed: false })
    state.lookupFails = true
    await expect(enableDevice(deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(state.subscribed).toBe(false)
  })

  it('backs out when the user signs out partway', async () => {
    const { state, deps, sub } = world({ subscribed: false })
    deps.subscribe = async () => { state.subscribed = true; state.current = false; return sub }
    expect(await enableDevice(deps)).toEqual({ state: 'off', deviceId: null })
    expect(state.subscribed).toBe(false)
    expect(state.rows).toHaveLength(0)
  })
})

describe('readPushState', () => {
  const env = { available: true, permission: 'granted' as NotificationPermission }

  it('registers a subscribed device the server has lost, without asking anything', async () => {
    const { state, deps } = world()
    expect(await readPushState(deps, env)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(state.rows).toHaveLength(1)
  })

  it('says off when that registration cannot be saved', async () => {
    const { state, deps } = world()
    state.saveFails = true
    expect(await readPushState(deps, env)).toEqual({ state: 'off', deviceId: null })
  })

  it('says on when the server cannot be asked', async () => {
    const { state, deps } = world()
    state.lookupFails = true
    expect(await readPushState(deps, env)).toEqual({ state: 'on', deviceId: null })
  })

  it('says off without a subscription and touches nothing', async () => {
    const { state, deps } = world({ subscribed: false })
    expect(await readPushState(deps, env)).toEqual({ state: 'off', deviceId: null })
    expect(state.rows).toHaveLength(0)
  })
})

describe('markSeen', () => {
  it('records the visit on the known device', async () => {
    const { state, deps } = world({ rows: ['https://push.example/device'] })
    expect(await markSeen(deps, 'device-0')).toBe('device-0')
    expect(state.seen).toEqual(['device-0'])
  })

  it('registers the device again when the server dropped it', async () => {
    const { state, deps } = world({ rows: ['https://push.example/other'] })
    // The cached row (device-9) is gone and no row matches this subscription.
    const id = await markSeen(deps, 'device-9')
    expect(id).toBe('device-1')
    expect(state.rows.map((row) => row.endpoint)).toEqual(['https://push.example/other', 'https://push.example/device'])
    expect(state.seen).toEqual(['device-1'])
  })

  it('does nothing without a browser subscription (notifications are off)', async () => {
    const { state, deps } = world({ subscribed: false })
    expect(await markSeen(deps, null)).toBeNull()
    expect(state.rows).toHaveLength(0)
  })

  it('does not register after sign-out', async () => {
    const { state, deps } = world()
    state.current = false
    expect(await markSeen(deps, null)).toBeNull()
    expect(state.rows).toHaveLength(0)
  })
})

describe('ensureRegistered', () => {
  it('never registers the same device twice when two checks overlap', async () => {
    const { state, deps, sub } = world()
    await Promise.all([ensureRegistered(deps, sub), ensureRegistered(deps, sub)])
    expect(state.rows).toHaveLength(1)
  })
})
