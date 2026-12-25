import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth'
import { describe, expect, it, vi } from 'vitest'
import { FAKE_USERNAME } from '../test/fakeCognito'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import type { SignOutCleanup } from './iphoneSession'
import {
  owner,
  cognito,
  webStorage,
  launch,
  settle,
  waitUntil,
  signIn,
  signedIn,
  inWebStorage,
  inKeychain,
  signedInBefore,
  expectSignedIn,
  expectSignedOutForGood,
  setUpSessionTests,
} from '../test/iphoneSessionTests'

// The setup, and why these tests are in several files: src/test/iphoneSessionTests.ts.
setUpSessionTests()

describe('signing out', () => {
  async function running() {
    const native = await signedIn()
    const app = launch(native)
    await expectSignedIn(app)
    return { native, app }
  }

  it('empties keychain first, runs cleanup with tokens still in memory, then ends the session at Cognito', async () => {
    const { native, app } = await running()
    const order: string[] = []
    const cleanup: SignOutCleanup = {
      clearPrivateData: async () => {
        expect(inKeychain(native)).toEqual({})
        order.push('privateData')
      },
      disablePush: async () => {
        // Keychain is already emptied, while tokens remain in memory for removing PushDevice on the server.
        expect(inKeychain(native)).toEqual({})
        expect((await getCurrentUser()).username).toBe(FAKE_USERNAME)
        expect(cognito.ended).toEqual([])
        order.push('disablePush')
      },
    }

    await app.session.signOut(cleanup)

    await waitUntil(() => app.state.screen === 'out')
    expect(order).toEqual(['privateData', 'disablePush'])
    expect(cognito.ended).toEqual(['fake-refresh-1'])
    await expectSignedOutForGood(native, app)
  })

  it('does so with no network too', async () => {
    const { native, app } = await running()
    cognito.offline = true

    await app.session.signOut({
      clearPrivateData: async () => {},
      disablePush: async () => {
        throw new Error('Offline')
      },
    })

    await waitUntil(() => app.state.screen === 'out')
    await expectSignedOutForGood(native, app)
  })

  it('is never undone by tokens left in web storage', async () => {
    const left = await signedInBefore()
    webStorage.clear()
    const { native, app } = await running()
    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')
    app.unmount()
    Object.entries(left).forEach(([key, token]) => webStorage.setItem(key, token))

    const relaunched = launch(native.endApp())

    await waitUntil(() => relaunched.state.screen === 'out')
    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
    await expectSignedOutForGood(native, relaunched)
  })

  it('is done on the phone even if the app ends while Cognito is being told', async () => {
    await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.unwritable = true
    const app = launch(native)
    await expectSignedIn(app)
    native.tokens.unwritable = false
    const revoking = cognito.hold('RevokeToken')

    void app.session.signOut()

    await waitUntil(() => revoking.waiting() === 1)
    await expectSignedOutForGood(native, app)
  })

  it('is finished by the next launch if the app ends with the keychain emptied, and not web storage', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.unwritable = true
    const app = launch(native)
    await expectSignedIn(app)
    native.tokens.unwritable = false
    native.tokens.afterWrite = () => native.endPage()

    void app.session.signOut().catch(() => {})
    await settle()
    expect(inKeychain(native)).toEqual({})
    expect(inWebStorage()).toEqual(before)
    app.unmount()

    const relaunched = launch(native.endApp())
    await waitUntil(() => relaunched.state.screen === 'out')
    await expectSignedOutForGood(native, relaunched)
  })

  const failures: Record<string, (native: FakeNativeBridge) => void> = {
    'can’t be written to': (native) => {
      native.tokens.unwritable = true
    },
    'can’t be checked afterwards': (native) => {
      native.tokens.unreadable = true
    },
    'still has them afterwards': (native) => {
      const { item } = native.tokens
      native.tokens.afterWrite = () => {
        native.tokens.item = item
      }
    },
  }
  for (const [what, fail] of Object.entries(failures)) {
    it(`rejects and stays signed in without wiping anything if the keychain ${what}, and can be tried again`, async () => {
      const { native, app } = await running()
      webStorage.setItem('cc-data-tasks', 'kept')
      const clearPrivateData = vi.fn(async () => {})
      const disablePush = vi.fn(async () => {})
      fail(native)

      await expect(app.session.signOut({ clearPrivateData, disablePush })).rejects.toThrow()

      expect(app.state.screen).toBe('in')
      expect(app.state.privateData).toBe(true)
      expect(clearPrivateData).not.toHaveBeenCalled()
      expect(disablePush).not.toHaveBeenCalled()
      expect(cognito.ended).toEqual([])
      expect(webStorage.getItem('cc-data-tasks')).toBe('kept')
      expect((await getCurrentUser()).username).toBe(FAKE_USERNAME)

      Object.assign(native.tokens, { unwritable: false, unreadable: false })
      await app.session.signOut({ clearPrivateData, disablePush })
      await waitUntil(() => app.state.screen === 'out')
      expect(clearPrivateData).toHaveBeenCalledTimes(1)
      expect(disablePush).toHaveBeenCalledTimes(1)
      await expectSignedOutForGood(native, app)
    })
  }

  it('rejects and stays signed in if web storage still has tokens, and puts nothing back in the keychain', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.unwritable = true
    const app = launch(native)
    await expectSignedIn(app)
    await settle()
    native.tokens.unwritable = false
    vi.spyOn(webStorage, 'removeItem').mockImplementation(() => {})

    await expect(app.session.signOut()).rejects.toThrow()

    expect(app.state.screen).toBe('in')
    expect(inWebStorage()).toEqual(before)
    expect(inKeychain(native)).toEqual({})
    // What was removed is never put back, even on return or token refresh.
    await app.comeBack()
    await fetchAuthSession({ forceRefresh: true })
    await settle()
    expect(inKeychain(native)).toEqual({})
    expect((await getCurrentUser()).username).toBe(FAKE_USERNAME)
  })

  it('isn’t undone by reading the keychain having been slow', async () => {
    const native = await signedIn()
    const item = native.tokens.item!
    native.tokens.unreadable = true
    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')
    native.tokens.unreadable = false
    let answer!: () => void
    // Signing out reads it first, and fails. A concurrent read meanwhile is slow.
    native.tokens.insteadOfRead = async () => {
      native.tokens.insteadOfRead = async () => {
        await new Promise<void>((resolve) => (answer = resolve))
        return { found: true, item }
      }
      throw new Error('Not read')
    }
    native.tokens.beforeWrite = () => void app.comeBack().catch(() => {})

    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')
    answer()
    await settle()

    await expect(app.session.currentUser()).rejects.toMatchObject({ name: 'UserUnAuthenticatedException' })
    await expectSignedOutForGood(native, app)
  })

  it('works if the keychain can’t be written to, when it has nothing and only web storage has them', async () => {
    await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.unwritable = true
    const app = launch(native)
    await expectSignedIn(app)

    await app.session.signOut()

    await waitUntil(() => app.state.screen === 'out')
    await expectSignedOutForGood(native, app)
  })

  it('works when the keychain holds something that can’t be understood, and signing in then works', async () => {
    const native = await signedIn()
    native.tokens.item = 'not JSON'
    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')

    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')

    await signIn(app)
    await expectSignedIn(app)
    app.unmount()
    await expectSignedIn(launch(native.endApp()))
  })

  it('isn’t undone by a renewal that ends after it', async () => {
    const { native, app } = await running()
    const renewing = cognito.hold('GetTokensFromRefreshToken')
    const renewal = fetchAuthSession({ forceRefresh: true }).catch(() => {})
    await waitUntil(() => renewing.waiting() === 1)
    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')

    renewing.release()
    await renewal
    await settle()

    await expectSignedOutForGood(native, app)
  })

  it('isn’t undone by a renewal that ends as it is being done', async () => {
    const { native, app } = await running()
    const renewing = cognito.hold('GetTokensFromRefreshToken')
    const revoking = cognito.hold('RevokeToken')
    const renewal = fetchAuthSession({ forceRefresh: true }).catch(() => {})
    await waitUntil(() => renewing.waiting() === 1)
    const leaving = app.session.signOut()
    await waitUntil(() => revoking.waiting() === 1)

    renewing.release()
    await renewal
    await settle()

    expect(inKeychain(native)).toEqual({})
    revoking.release()
    await leaving
    await waitUntil(() => app.state.screen === 'out')
    await expectSignedOutForGood(native, app)
  })

  it('isn’t undone by a renewal that ends after signing in again (with TOTP)', async () => {
    cognito.requireTotp = true
    const { native, app } = await running()
    const renewing = cognito.hold('GetTokensFromRefreshToken')
    const renewal = fetchAuthSession({ forceRefresh: true }).catch(() => {})
    await waitUntil(() => renewing.waiting() === 1)
    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')

    await signIn(app)
    await expectSignedIn(app)
    const again = inKeychain(native)
    expect(JSON.stringify(again)).toContain('fake-refresh-2')

    renewing.release()
    await renewal
    await settle()

    expect(inKeychain(native)).toEqual(again)
  })

  it('stays done after a refused password or refused TOTP code', async () => {
    cognito.requireTotp = true
    const { native, app } = await running()
    const renewing = cognito.hold('GetTokensFromRefreshToken')
    const renewal = fetchAuthSession({ forceRefresh: true }).catch(() => {})
    await waitUntil(() => renewing.waiting() === 1)
    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')

    cognito.refuseSignIn = true
    await expect(
      app.session.authenticatorServices.handleSignIn({ username: owner.email, password: 'wrong' }),
    ).rejects.toThrow()
    cognito.refuseSignIn = false

    cognito.refuseTotp = true
    const step1 = await app.session.authenticatorServices.handleSignIn({
      username: owner.email,
      password: owner.password,
    })
    expect(step1.isSignedIn).toBe(false)
    await expect(
      app.session.authenticatorServices.handleConfirmSignIn({ challengeResponse: '000000' }),
    ).rejects.toThrow()

    renewing.release()
    await renewal
    await settle()

    await expectSignedOutForGood(native, app)
  })

  it('then allows signing in again, which lasts across relaunch', async () => {
    cognito.requireTotp = true
    const { native, app } = await running()
    await app.session.signOut()
    await waitUntil(() => app.state.screen === 'out')

    await signIn(app)
    await expectSignedIn(app)
    app.unmount()
    await expectSignedIn(launch(native.endApp()))
  })
})
