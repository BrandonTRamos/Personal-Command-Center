import { describe, expect, it } from 'vitest'
import { createAuthSession, type AuthState } from './authSession'

function deferred() {
  let resolve!: () => void
  let reject!: (error: unknown) => void
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

function session(currentUser: () => Promise<unknown>) {
  const state = { screen: 'checking' as AuthState, privateData: true }
  const lifecycle = createAuthSession({
    currentUser,
    onState: (screen) => {
      state.screen = screen
    },
    onAuthenticated: () => {},
    onUnauthenticated: () => {
      state.privateData = false
    },
  })
  return { state, lifecycle }
}

describe('authentication boundary', () => {
  it('cannot reopen the app when a startup check finishes after sign-out', async () => {
    const user = deferred()
    const { state, lifecycle } = session(() => user.promise)
    const check = lifecycle.check()
    lifecycle.event('signedOut')
    user.resolve()
    await check
    expect(state).toEqual({ screen: 'out', privateData: false })
  })

  it('ignores a stale failed startup check after a fresh sign-in', async () => {
    const user = deferred()
    const { state, lifecycle } = session(() => user.promise)
    const check = lifecycle.check()
    lifecycle.event('signedIn')
    user.reject({ name: 'UserUnAuthenticatedException' })
    await check
    expect(state).toEqual({ screen: 'in', privateData: true })
  })

  it('retains offline access on a transient startup refresh failure', async () => {
    const { state, lifecycle } = session(async () => {
      throw { name: 'NetworkError' }
    })
    await lifecycle.check()
    lifecycle.event('tokenRefresh_failure', { name: 'TooManyRequestsException' })
    expect(state).toEqual({ screen: 'in', privateData: true })
  })

  it('clears private state when the refresh credential has expired', async () => {
    const { state, lifecycle } = session(async () => ({}))
    await lifecycle.check()
    lifecycle.event('tokenRefresh_failure', { name: 'NotAuthorizedException' })
    expect(state).toEqual({ screen: 'out', privateData: false })
  })

  it('does not grant offline access for an unexpected startup error or erase saved data', async () => {
    const { state, lifecycle } = session(async () => {
      throw new Error('Unexpected configuration failure')
    })
    await lifecycle.check()
    expect(state).toEqual({ screen: 'out', privateData: true })
  })
})
