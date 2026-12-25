import { describe, expect, it } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import {
  cognito,
  webStorage,
  sessionStore,
  launch,
  settle,
  waitUntil,
  signIn,
  signedIn,
  inKeychain,
  expectSignedIn,
  setUpSessionTests,
} from '../test/iphoneSessionTests'

// The setup, and why these tests are in several files: src/test/iphoneSessionTests.ts.
setUpSessionTests()

describe('once signed in', () => {
  it('stays signed in across a relaunch with web storage emptied, including TOTP MFA', async () => {
    cognito.requireTotp = true
    const native = new FakeNativeBridge()
    const app = launch(native)
    await waitUntil(() => app.state.screen === 'out')

    const result = await signIn(app)
    expect(result.isSignedIn).toBe(true)
    await waitUntil(() => app.state.screen === 'in')

    app.unmount()
    const next = native.endApp()
    webStorage.clear()
    sessionStore.clear()

    const relaunched = launch(next)
    await expectSignedIn(relaunched)
  })
})

describe('renewing the session', () => {
  /** Signed in, with tokens that have since expired. */
  async function expired() {
    cognito.tokenSeconds = -60
    const native = await signedIn()
    await settle()
    cognito.tokenSeconds = 3600
    return native
  }

  it('needs the network, so with none the app opens on its saved copies, and the session stays', async () => {
    const native = await expired()
    const { item } = native.tokens
    cognito.offline = true

    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')
    await app.comeBack()

    expect(app.state.screen).toBe('in')
    expect(app.state.privateData).toBe(true)
    expect(native.tokens.item).toBe(item)
  })

  it('saves the new tokens, always with a whole set in the keychain', async () => {
    const native = await expired()
    const { item } = native.tokens

    const app = launch(native)

    await expectSignedIn(app)
    await waitUntil(() => native.tokens.item !== item)
    for (const written of native.tokens.written) {
      const kinds = Object.keys((JSON.parse(written) as { tokens: object }).tokens).map((key) => key.split('.').at(-1))
      expect(kinds).toEqual(
        expect.arrayContaining(['LastAuthUser', 'accessToken', 'idToken', 'refreshToken', 'signInDetails']),
      )
    }
    const renewed = /"renewal":(\d+)/
    const times = Object.entries(inKeychain(native)!).flatMap(([key, token]) =>
      /(access|id)Token$/.test(key) ? [renewed.exec(atob(token.split('.')[1]))![1]] : [],
    )
    expect(new Set(times).size).toBe(1)
  })

  it('keeps the session if the new tokens can’t be saved, and saves them once it can', async () => {
    const native = await expired()
    const { item } = native.tokens
    native.tokens.unwritable = true
    const app = launch(native)
    await expectSignedIn(app)
    await settle()
    expect(native.tokens.item).toBe(item)

    native.tokens.unwritable = false
    await app.comeBack()

    expect(native.tokens.item).not.toBe(item)
    app.unmount()
    cognito.offline = true
    await expectSignedIn(launch(native.endApp()))
  })

  it('removes the tokens and clears private data only once Cognito says the session is over', async () => {
    const native = await expired()
    cognito.sessionOver = true

    const app = launch(native)
    await waitUntil(() => app.state.screen === 'out')
    expect(app.state.privateData).toBe(false)

    cognito.sessionOver = false
    await signIn(app)
    await expectSignedIn(app)
    expect(JSON.stringify(inKeychain(native))).toContain('fake-refresh-2')
    expect(JSON.stringify(inKeychain(native))).not.toContain('fake-refresh-1')
  })
})
