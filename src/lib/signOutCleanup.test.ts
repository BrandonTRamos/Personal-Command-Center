import { describe, expect, it } from 'vitest'
import { signOutWithCleanup } from './signOutCleanup'

describe('explicit sign-out', () => {
  it('disables this device before removing credentials and clears private data immediately', async () => {
    const state = { privateData: true, credentials: true, pushEnabled: true }
    await signOutWithCleanup({
      clearPrivateData: async () => {
        state.privateData = false
      },
      disablePush: async () => {
        expect(state.privateData).toBe(false)
        expect(state.credentials).toBe(true)
        state.pushEnabled = false
      },
      signOut: async () => {
        expect(state.pushEnabled).toBe(false)
        state.credentials = false
      },
    })
    expect(state).toEqual({ privateData: false, credentials: false, pushEnabled: false })
  })

  it('still removes credentials when private storage and push cleanup fail', async () => {
    let credentials = true
    await signOutWithCleanup({
      clearPrivateData: async () => {
        throw new Error('Storage blocked')
      },
      disablePush: async () => {
        throw new Error('Offline')
      },
      signOut: async () => {
        credentials = false
      },
    })
    expect(credentials).toBe(false)
  })
})
