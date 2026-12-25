import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import { describe, expect, it } from 'vitest'
import { FAKE_USERNAME } from '../test/fakeCognito'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { owner, cognito, webStorage, launch, waitUntil, signedIn, setUpSessionTests } from '../test/iphoneSessionTests'

// The setup, and why these tests are in several files: src/test/iphoneSessionTests.ts.
setUpSessionTests()

describe('when the keychain can’t be read', () => {
  for (const online of [true, false]) {
    it(`opens the app on its saved copies and changes nothing, ${online ? 'online' : 'offline'}`, async () => {
      const native = await signedIn()
      const { item, writes } = native.tokens
      native.tokens.unreadable = true
      if (!online) cognito.offline = true

      const app = launch(native)
      await waitUntil(() => app.state.screen === 'in')
      await app.comeBack()

      expect(app.state.screen).toBe('in')
      expect(app.state.privateData).toBe(true)
      expect(await app.session.currentUser()).toEqual({ status: 'unconfirmed' })
      expect(native.tokens).toMatchObject({ item, writes })
    })
  }

  for (const [what, item] of [
    ['isn’t JSON', 'not JSON'],
    ['is from a later version of the app', JSON.stringify({ version: 2, sealed: 'example' })],
    ['has lost its tokens', JSON.stringify({ version: 1 })],
  ]) {
    it(`opens on saved copies and writes nothing with an item that ${what}`, async () => {
      const native = await signedIn()
      native.tokens.item = item
      const { writes } = native.tokens

      const app = launch(native)
      await waitUntil(() => app.state.screen === 'in')
      await app.comeBack()

      expect(app.state.screen).toBe('in')
      expect(app.state.privateData).toBe(true)
      expect(await app.session.currentUser()).toEqual({ status: 'unconfirmed' })
      expect(native.tokens).toMatchObject({ item, writes })
    })
  }

  // Amplify reads several times, and takes a first that fails for there being no session.
  for (const [what, first] of [
    ['fails', () => Promise.reject(new Error('Not read'))],
    ['says neither that there is an item nor that there is none', async () => ({}) as never],
  ] as const) {
    it(`never signs out or wipes saved copies if only the first read ${what}`, async () => {
      const native = await signedIn()
      native.tokens.insteadOfRead = first

      const app = launch(native)
      await waitUntil(() => app.state.screen === 'in')
      expect(app.state.privateData).toBe(true)
    })
  }

  it('opens on saved copies if the keychain never answers', async () => {
    const native = await signedIn()
    native.tokens.insteadOfRead = () => new Promise(() => {})

    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in', 10_000)
    expect(app.state.privateData).toBe(true)
  }, 15_000)

  it('is signed in and notifies recovery as soon as the keychain can be read, with nothing else happening', async () => {
    const native = await signedIn()
    webStorage.clear()
    native.tokens.unreadable = true

    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')
    expect(app.state.privateData).toBe(true)
    // A data hook asking Amplify for a session while unreadable fails without wiping private data.
    await expect(fetchAuthSession()).rejects.toThrow('The keychain can’t be read')
    expect(app.state.screen).toBe('in')
    expect(app.state.privateData).toBe(true)

    native.tokens.unreadable = false

    await waitUntil(() => app.state.recovered > 0, 10_000)
    expect(app.state.screen).toBe('in')
    expect(app.state.privateData).toBe(true)
    const user = await getCurrentUser()
    expect(user.username).toBe(FAKE_USERNAME)
  }, 15_000)

  it('transitions to signed out on recovery when the keychain turns out to be empty', async () => {
    const native = new FakeNativeBridge()
    native.tokens.unreadable = true

    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')
    expect(app.state.privateData).toBe(true)

    native.tokens.unreadable = false

    await waitUntil(() => app.state.screen === 'out', 10_000)
    expect(app.state.recovered).toBe(1)
  }, 15_000)

  it('refuses sign-in with a clear message when the keychain can’t be read', async () => {
    const native = new FakeNativeBridge()
    native.tokens.unreadable = true
    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')

    await expect(
      app.session.authenticatorServices.handleSignIn({ username: owner.email, password: owner.password }),
    ).rejects.toThrow(/keychain/i)
    await expect(
      app.session.authenticatorServices.handleConfirmSignIn({ challengeResponse: owner.totp }),
    ).rejects.toThrow(/keychain/i)
    expect(native.tokens.writes).toBe(0)
  })
})
