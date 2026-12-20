import { describe, expect, it } from 'vitest'
import {
  enableDevice,
  ensureRegistered,
  markSeen,
  pushStatus,
  readPushState,
  type Subscription,
} from './pushRegistration'

/**
 * A browser that may hold one push subscription (subscribing again returns it, as pushManager.subscribe does), and a
 * server table of registered devices.
 */
function world({ subscribed = true, registered = false } = {}) {
  const state = {
    sub: null as Subscription | null,
    made: 0,
    rows: [] as { id: string; endpoint: string }[],
    seen: [] as string[],
    saveFails: false,
    lookupFails: false,
    subscribeFails: false,
    current: true,
    /** What open Settings toggles were told. */
    told: [] as string[],
    /** Runs while the browser is making a new subscription. */
    duringSubscribe: () => {},
  }
  const newSub = (): Subscription => {
    const sub: Subscription = {
      endpoint: `https://push.example/${state.made++}`,
      keys: { p256dh: 'p', auth: 'a' },
      unsubscribe: async () => {
        if (state.sub !== sub) return false
        state.sub = null
        return true
      },
    }
    return sub
  }
  if (subscribed) state.sub = newSub()
  if (registered && state.sub) state.rows.push({ id: 'device-0', endpoint: state.sub.endpoint })
  const deps = {
    isCurrent: () => state.current,
    checked: (to: string) => {
      state.told.push(to)
    },
    getSubscription: async () => state.sub,
    subscribe: async () => {
      if (state.sub) return state.sub
      if (state.subscribeFails) throw new Error('Push service error')
      state.duringSubscribe()
      state.sub = newSub()
      return state.sub
    },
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
    recordSeen: async (id: string) => {
      if (state.lookupFails) throw new Error('Network error')
      if (!state.rows.some((row) => row.id === id)) return false
      state.seen.push(id)
      return true
    },
  }
  const registeredEndpoints = () => state.rows.map((row) => row.endpoint)
  return { state, deps, registeredEndpoints }
}

describe('pushStatus', () => {
  const base = {
    available: true,
    permission: 'granted' as NotificationPermission,
    subscribed: true,
    registered: true as boolean | null,
  }

  it('is on only when the browser is subscribed and the server has this device', () => {
    expect(pushStatus(base)).toBe('on')
  })

  it('needs registering again when the server has lost this device', () => {
    expect(pushStatus({ ...base, registered: false })).toBe('register')
  })

  it('is unverified, not on or off, when the server could not be asked', () => {
    expect(pushStatus({ ...base, registered: null })).toBe('unverified')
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
    const { state, deps, registeredEndpoints } = world({ subscribed: false })
    expect(await enableDevice(deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(registeredEndpoints()).toEqual([state.sub!.endpoint])
  })

  it('keeps a registered subscription instead of adding a second row', async () => {
    const { deps, registeredEndpoints } = world({ registered: true })
    expect(await enableDevice(deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(registeredEndpoints()).toEqual(['https://push.example/0'])
  })

  it('replaces a leftover subscription the server does not know, since its address may be dead', async () => {
    const { state, deps, registeredEndpoints } = world()
    expect(await enableDevice(deps)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(state.sub!.endpoint).toBe('https://push.example/1')
    expect(registeredEndpoints()).toEqual(['https://push.example/1'])
  })

  it('removes the browser subscription and says so when saving the device fails', async () => {
    const { state, deps } = world({ subscribed: false })
    state.saveFails = true
    await expect(enableDevice(deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(state.sub).toBeNull()
  })

  it('removes the browser subscription when the server cannot be reached at all', async () => {
    const { state, deps } = world({ subscribed: false })
    state.lookupFails = true
    await expect(enableDevice(deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(state.sub).toBeNull()
  })

  it('says so when the browser cannot subscribe', async () => {
    const { state, deps } = world({ subscribed: false })
    state.subscribeFails = true
    await expect(enableDevice(deps)).rejects.toThrow(/Couldn.t turn notifications on/)
    expect(state.sub).toBeNull()
  })

  it('backs out when the user signs out partway', async () => {
    const { state, deps } = world({ subscribed: false })
    state.duringSubscribe = () => {
      state.current = false
    }
    expect(await enableDevice(deps)).toEqual({ state: 'off', deviceId: null })
    expect(state.sub).toBeNull()
    expect(state.rows).toHaveLength(0)
  })
})

describe('readPushState', () => {
  const env = { available: true, permission: 'granted' as NotificationPermission }

  it('is on for a registered device', async () => {
    const { deps } = world({ registered: true })
    expect(await readPushState(deps, env)).toEqual({ state: 'on', deviceId: 'device-0' })
  })

  it('registers a fresh subscription for a device the server dropped, without asking anything', async () => {
    const { state, deps, registeredEndpoints } = world()
    expect(await readPushState(deps, env)).toEqual({ state: 'on', deviceId: 'device-0' })
    expect(registeredEndpoints()).toEqual([state.sub!.endpoint])
    expect(state.sub!.endpoint).not.toBe('https://push.example/0')
  })

  it('says off when that registration cannot be saved', async () => {
    const { state, deps } = world()
    state.saveFails = true
    expect(await readPushState(deps, env)).toEqual({ state: 'off', deviceId: null })
  })

  it('says off when the browser will not make a fresh subscription', async () => {
    const { state, deps } = world()
    state.subscribeFails = true
    expect(await readPushState(deps, env)).toEqual({ state: 'off', deviceId: null })
    expect(state.sub).toBeNull()
  })

  it('says it cannot verify when the server cannot be asked, and keeps the subscription', async () => {
    const { state, deps } = world()
    state.lookupFails = true
    expect(await readPushState(deps, env)).toEqual({ state: 'unverified', deviceId: null })
    expect(state.sub!.endpoint).toBe('https://push.example/0')
    expect(state.rows).toHaveLength(0)
  })

  it('says off without a subscription and touches nothing', async () => {
    const { state, deps } = world({ subscribed: false })
    expect(await readPushState(deps, env)).toEqual({ state: 'off', deviceId: null })
    expect(state.rows).toHaveLength(0)
  })
})

describe('markSeen', () => {
  it('records the visit on the known device', async () => {
    const { state, deps } = world({ registered: true })
    expect(await markSeen(deps, 'device-0')).toBe('device-0')
    expect(state.seen).toEqual(['device-0'])
  })

  it('looks the device up when it has not been yet', async () => {
    const { state, deps } = world({ registered: true })
    expect(await markSeen(deps, null)).toBe('device-0')
    expect(state.seen).toEqual(['device-0'])
  })

  it('registers the device again, on a fresh subscription, when the server dropped it', async () => {
    const { state, deps, registeredEndpoints } = world()
    // The cached row (device-9) is gone and no row matches this subscription.
    const id = await markSeen(deps, 'device-9')
    expect(id).toBe('device-0')
    expect(registeredEndpoints()).toEqual(['https://push.example/1'])
    expect(state.sub!.endpoint).toBe('https://push.example/1')
    expect(state.seen).toEqual(['device-0'])
  })

  it('tells an open Settings toggle when it repaired the registration', async () => {
    const { state, deps } = world()
    await markSeen(deps, null)
    expect(state.told).toEqual(['on'])
  })

  it('tells an open Settings toggle when the device ended up with no subscription', async () => {
    const { state, deps } = world()
    state.subscribeFails = true
    await expect(markSeen(deps, null)).rejects.toThrow()
    expect(state.sub).toBeNull()
    expect(state.told).toEqual(['off'])
  })

  it('confirms on to an open Settings toggle whenever the server has the device', async () => {
    const { state, deps } = world({ registered: true })
    await markSeen(deps, null)
    await markSeen(deps, 'device-0')
    expect(state.told).toEqual(['on', 'on'])
  })

  it('tells an open toggle it cannot verify when the server cannot be reached, keeping the subscription', async () => {
    const { state, deps } = world({ registered: true })
    state.lookupFails = true
    await expect(markSeen(deps, null)).rejects.toThrow()
    expect(state.told).toEqual(['unverified'])
    expect(state.sub!.endpoint).toBe('https://push.example/0')
    expect(state.rows).toHaveLength(1)
  })

  it('goes from on to unable to verify and back as the connection drops and returns', async () => {
    const { state, deps } = world({ registered: true })
    const id = await markSeen(deps, null)
    state.lookupFails = true
    // The known row can't be reached either.
    await expect(markSeen(deps, id)).rejects.toThrow()
    state.lookupFails = false
    expect(await markSeen(deps, id)).toBe('device-0')
    expect(state.told).toEqual(['on', 'unverified', 'on'])
    expect(state.rows).toHaveLength(1)
    expect(state.sub!.endpoint).toBe('https://push.example/0')
  })

  it('never confirms on from a cached row once the browser subscription is gone', async () => {
    const { state, deps } = world({ registered: true })
    // The browser dropped its subscription; the server row (and the app's cached id) are still there.
    state.sub = null
    expect(await markSeen(deps, 'device-0')).toBeNull()
    expect(state.told).toEqual(['off'])
    expect(state.seen).toEqual([])
  })

  it('does nothing without a browser subscription (notifications are off)', async () => {
    const { state, deps } = world({ subscribed: false })
    expect(await markSeen(deps, null)).toBeNull()
    expect(state.rows).toHaveLength(0)
    expect(state.sub).toBeNull()
  })

  it('does not register after sign-out', async () => {
    const { state, deps } = world()
    state.current = false
    expect(await markSeen(deps, null)).toBeNull()
    expect(state.rows).toHaveLength(0)
  })

  it('leaves no subscription behind when the user turns notifications off during a re-registration', async () => {
    const { state, deps } = world()
    // Turning off bumps the session and unsubscribes while the browser is still making the fresh subscription.
    state.duringSubscribe = () => {
      state.current = false
    }
    expect(await markSeen(deps, null)).toBeNull()
    expect(state.sub).toBeNull()
    expect(state.rows).toHaveLength(0)
  })
})

describe('ensureRegistered', () => {
  it('never registers the same device twice when two checks overlap', async () => {
    const { deps, registeredEndpoints } = world()
    await Promise.all([ensureRegistered(deps, { renew: true }), ensureRegistered(deps, { renew: true })])
    expect(registeredEndpoints()).toHaveLength(1)
  })
})
