import { fetchAuthSession } from 'aws-amplify/auth'
import { describe, expect, it, vi } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import {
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
  captureConsole,
  setUpSessionTests,
} from '../test/iphoneSessionTests'

// The setup, and why these tests are in several files: src/test/iphoneSessionTests.ts.
setUpSessionTests()

describe('the tokens that earlier builds kept in web storage', () => {
  it('are moved to the keychain once, and nothing else in web storage is touched', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()

    const app = launch(native)

    await expectSignedIn(app)
    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
    expect(inKeychain(native)).toEqual(before)
    expect(webStorage.getItem('cc-data-tasks')).toBe('kept')
    app.unmount()
    await expectSignedIn(launch(native.endApp()))
  })

  it('are removed only once the copy has been read back and is the same', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()
    let answer!: () => void
    native.tokens.afterWrite = () => {
      native.tokens.insteadOfRead = async () => {
        await new Promise<void>((resolve) => (answer = resolve))
        return { found: true, item: native.tokens.item! }
      }
    }

    const app = launch(native)
    await expectSignedIn(app)
    await settle()
    expect(inKeychain(native)).toEqual(before)
    expect(inWebStorage()).toEqual(before)

    answer()
    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
  })

  const cutOffs: Record<string, (native: FakeNativeBridge) => void> = {
    'before the keychain is read': (native) => {
      native.tokens.insteadOfRead = () => new Promise(() => {})
    },
    'just after the copy is written': (native) => {
      native.tokens.afterWrite = () => native.endPage()
    },
    'as the copy is read back': (native) => {
      native.tokens.afterWrite = () => {
        native.tokens.insteadOfRead = () => new Promise(() => {})
      }
    },
    'with only some removed from web storage': () => {
      const remove = webStorage.removeItem.bind(webStorage)
      let removed = 0
      vi.spyOn(webStorage, 'removeItem').mockImplementation((key) => {
        if (key.startsWith('Cognito') && ++removed > 2) throw new Error('The app has ended')
        remove(key)
      })
    },
  }
  for (const [when, cutOff] of Object.entries(cutOffs)) {
    it(`are all moved by the next launch if the app ends ${when}`, async () => {
      const before = await signedInBefore()
      const native = new FakeNativeBridge()
      cutOff(native)
      const app = launch(native)
      await settle()
      app.unmount()
      const next = native.endApp()
      vi.restoreAllMocks()
      captureConsole()
      expect({ ...inKeychain(next), ...inWebStorage() }).toEqual(before)

      const relaunched = launch(next)
      await expectSignedIn(relaunched)
      await waitUntil(() => Object.keys(inWebStorage()).length === 0)
      expect(inKeychain(next)).toEqual(before)
    })
  }

  const failures: Record<string, (native: FakeNativeBridge) => void> = {
    'can’t be written': (native) => {
      native.tokens.unwritable = true
    },
    'can’t be read back': (native) => {
      native.tokens.afterWrite = () => {
        native.tokens.unreadable = true
      }
    },
    'isn’t there when it is read back': (native) => {
      native.tokens.afterWrite = () => {
        native.tokens.item = null
      }
    },
    'is different when it is read back': (native) => {
      native.tokens.afterWrite = () => {
        native.tokens.item = native.tokens.item!.replaceAll('fake-', 'other-')
      }
    },
  }
  for (const [what, fail] of Object.entries(failures)) {
    it(`stay there, and are used, if the copy ${what}, and are moved by the next launch`, async () => {
      const before = await signedInBefore()
      const native = new FakeNativeBridge()
      fail(native)

      const app = launch(native)
      await expectSignedIn(app)
      await settle()
      expect(inWebStorage()).toEqual(before)
      app.unmount()

      const next = native.endApp()
      Object.assign(next.tokens, { unwritable: false, unreadable: false })
      await expectSignedIn(launch(next))
      await waitUntil(() => Object.keys(inWebStorage()).length === 0)
      expect(inKeychain(next)).toEqual(before)
    })
  }

  it('are moved once the person comes back, if the keychain can then be written to', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.unwritable = true
    const app = launch(native)
    await expectSignedIn(app)
    await settle()

    native.tokens.unwritable = false
    await app.comeBack()

    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
    expect(inKeychain(native)).toEqual(before)
  })

  it('never replace those in the keychain, and are removed', async () => {
    await signedInBefore()
    const old = inWebStorage()
    webStorage.clear()
    const native = await signedIn()
    await settle()
    const newer = inKeychain(native)
    Object.entries(old).forEach(([key, token]) => webStorage.setItem(key, token))

    const app = launch(native)

    await expectSignedIn(app)
    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
    expect(inKeychain(native)).toEqual(newer)
  })

  it('never replace those renewed since they were moved, if they couldn’t be removed', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()
    const remove = vi.spyOn(webStorage, 'removeItem').mockImplementation((key) => {
      if (key.startsWith('Cognito')) throw new Error('Not removed')
    })
    const app = launch(native)
    await expectSignedIn(app)
    await settle()
    expect(inWebStorage()).toEqual(before)
    await fetchAuthSession({ forceRefresh: true })
    await settle()
    const renewed = inKeychain(native)
    expect(renewed).not.toEqual(before)
    app.unmount()
    remove.mockRestore()

    const next = native.endApp()
    await expectSignedIn(launch(next))
    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
    expect(inKeychain(next)).toEqual(renewed)
  })

  it('are copied again if a build from before the keychain has changed them since, with the copy never used', async () => {
    await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.afterWrite = () => native.endPage()
    const first = launch(native)
    await settle()
    first.unmount()
    expect(inKeychain(native)).not.toBeNull()
    webStorage.clear()
    const newer = await signedInBefore()

    const next = native.endApp()
    await expectSignedIn(launch(next))

    await waitUntil(() => Object.keys(inWebStorage()).length === 0)
    expect(inKeychain(next)).toEqual(newer)
  })

  it('make way for a new sign-in, if they couldn’t be moved and their session is over', async () => {
    cognito.tokenSeconds = -60
    await signedInBefore()
    cognito.tokenSeconds = 3600
    cognito.sessionOver = true
    const native = new FakeNativeBridge()
    native.tokens.unwritable = true
    const app = launch(native)
    await waitUntil(() => app.state.screen === 'out')
    await settle()
    native.tokens.unwritable = false
    cognito.sessionOver = false

    await signIn(app)
    await expectSignedIn(app)

    expect(native.tokens.written.join()).not.toContain('fake-refresh-1')
    expect(JSON.stringify(inKeychain(native))).toContain('fake-refresh-2')
    expect(inWebStorage()).toEqual({})
  })

  it('are left alone while the keychain can’t be read', async () => {
    const before = await signedInBefore()
    const native = new FakeNativeBridge()
    native.tokens.unreadable = true

    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')
    await app.comeBack()

    expect(inWebStorage()).toEqual(before)
    expect(native.tokens.writes).toBe(0)
  })

  it('are used as they are if web storage can be read only later', async () => {
    await signedInBefore()
    const native = new FakeNativeBridge()
    const get = vi.spyOn(webStorage, 'key').mockImplementation(() => {
      throw new Error('Not read')
    })
    const app = launch(native)
    await waitUntil(() => app.state.screen === 'in')
    expect(await app.session.currentUser()).toEqual({ status: 'unconfirmed' })

    get.mockRestore()
    await app.comeBack()

    await expectSignedIn(app)
    expect(inKeychain(native)).not.toBeNull()
  })
})
