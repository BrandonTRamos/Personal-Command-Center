import { describe, expect, it } from 'vitest'
import { loadOrRecover } from './signInLoad'

/** A page whose sign-in file may be missing, with maybe a newer version on the server, and a per-tab session store. */
function page({ loads = false, update = false, reloadedBefore = false, canRecord = true, checkFails = false } = {}) {
  const state = { loads, reloaded: reloadedBefore, events: [] as string[] }
  const deps = {
    load: async () => {
      state.events.push('load')
      if (!state.loads) throw new Error('Failed to fetch dynamically imported module')
      return 'SignInScreen'
    },
    findUpdate: async () => {
      state.events.push('check')
      if (checkFails) throw new Error('offline')
      return update
    },
    takeOver: async () => {
      state.events.push('take over')
    },
    reload: () => {
      state.events.push('reload')
    },
    reloadedBefore: () => state.reloaded,
    markReloaded: () => {
      if (!canRecord) return false
      state.reloaded = true
      return true
    },
    clearReloaded: () => {
      state.reloaded = false
    },
  }
  return { state, deps }
}

describe('loadOrRecover', () => {
  it('a load that works just returns the screen, checking nothing', async () => {
    const { state, deps } = page({ loads: true })
    expect(await loadOrRecover(deps)).toEqual({ status: 'loaded', module: 'SignInScreen' })
    expect(state.events).toEqual(['load'])
  })

  it('a failed load with a newer version waiting switches to it and reloads, once', async () => {
    const { state, deps } = page({ update: true })
    expect(await loadOrRecover(deps)).toEqual({ status: 'reloading' })
    expect(state.events).toEqual(['load', 'check', 'take over', 'reload'])
    expect(state.reloaded).toBe(true)
  })

  it('failing again after that reload shows the message instead of reloading again', async () => {
    const { state, deps } = page({ update: true, reloadedBefore: true })
    expect(await loadOrRecover(deps)).toEqual({ status: 'failed' })
    expect(state.events).toEqual(['load'])
  })

  it('a failed load with no newer version shows the message', async () => {
    const { state, deps } = page({ update: false })
    expect(await loadOrRecover(deps)).toEqual({ status: 'failed' })
    expect(state.events).toEqual(['load', 'check'])
    expect(state.reloaded).toBe(false)
  })

  it('offline (the update check itself fails) shows the message', async () => {
    const { state, deps } = page({ checkFails: true })
    expect(await loadOrRecover(deps)).toEqual({ status: 'failed' })
    expect(state.events).toEqual(['load', 'check'])
  })

  it("doesn't reload when it can't record the reload, so it can never loop", async () => {
    const { state, deps } = page({ update: true, canRecord: false })
    expect(await loadOrRecover(deps)).toEqual({ status: 'failed' })
    expect(state.events).toEqual(['load', 'check'])
  })

  it('a take-over that fails still reloads: the new page fetches the current version', async () => {
    const { state, deps } = page({ update: true })
    deps.takeOver = async () => {
      state.events.push('take over')
      throw new Error('timeout')
    }
    expect(await loadOrRecover(deps)).toEqual({ status: 'reloading' })
    expect(state.events).toEqual(['load', 'check', 'take over', 'reload'])
  })

  it('Try again repeats the load, and works once the file is reachable', async () => {
    const { state, deps } = page()
    expect(await loadOrRecover(deps)).toEqual({ status: 'failed' })
    state.loads = true
    expect(await loadOrRecover(deps)).toEqual({ status: 'loaded', module: 'SignInScreen' })
  })

  it('a load that works after a reload forgets it, so a later deploy in the same tab recovers again', async () => {
    const { state, deps } = page({ loads: true, update: true, reloadedBefore: true })
    expect(await loadOrRecover(deps)).toEqual({ status: 'loaded', module: 'SignInScreen' })
    expect(state.reloaded).toBe(false)
    state.loads = false
    expect(await loadOrRecover(deps)).toEqual({ status: 'reloading' })
    expect(state.events.slice(-3)).toEqual(['check', 'take over', 'reload'])
  })
})
