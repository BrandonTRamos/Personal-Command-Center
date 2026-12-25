import { Amplify } from 'aws-amplify'
import { fetchAuthSession, getCurrentUser, signIn as amplifySignIn } from 'aws-amplify/auth'
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import { Hub } from 'aws-amplify/utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAuthSession, type AuthState } from '../lib/authSession'
import { FAKE_USERNAME, FakeCognito, fakeOutputs } from '../test/fakeCognito'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { speedUpSignIn } from '../test/fastSignIn'
import { createIphoneSession, type IphoneSession, type SignOutCleanup } from './iphoneSession'

// Staying signed in on the iPhone app. Uses real aws-amplify + @aws-amplify/auth + createAuthSession over a fake
// keychain (FakeNativeBridge) and a fake Cognito (FakeCognito).

const owner = { email: 'owner@example.com', password: 'correct horse battery', totp: '123456' }

/** Minimal in-memory Storage matching browser localStorage/sessionStorage for Node tests. */
class MemoryStorage implements Storage {
  #map = new Map<string, string>()
  get length() {
    return this.#map.size
  }
  clear() {
    this.#map.clear()
  }
  getItem(key: string) {
    return this.#map.get(key) ?? null
  }
  key(index: number) {
    return [...this.#map.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.#map.delete(key)
  }
  setItem(key: string, value: string) {
    this.#map.set(key, String(value))
  }
  entries(): [string, string][] {
    return [...this.#map.entries()]
  }
}

let cognito: FakeCognito
let webStorage: MemoryStorage
let sessionStore: MemoryStorage
let consoleLines: string[]
let sessions: { dispose(): void }[]

function captureConsole() {
  consoleLines = []
  for (const level of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      consoleLines.push(args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '))
    })
  }
}

beforeAll(speedUpSignIn)

beforeEach(() => {
  cognito = new FakeCognito()
  webStorage = new MemoryStorage()
  sessionStore = new MemoryStorage()
  sessions = []
  vi.stubGlobal('localStorage', webStorage)
  vi.stubGlobal('sessionStorage', sessionStore)
  captureConsole()
})

afterEach(() => {
  for (const s of sessions) s.dispose()
  // Whatever happened, no token, key, or username may ever reach a log.
  expect(consoleLines.join('\n')).not.toMatch(/fake-|other-|not-signed|Cognito|example\.user|example\.com/)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

interface LaunchedApp {
  session: IphoneSession
  state: { screen: AuthState; privateData: boolean; recovered: number }
  check: () => Promise<void>
  comeBack: () => Promise<void>
  unmount: () => void
}

/** Launches the iPhone auth stack as `main.tsx` + `SignedIn.tsx` do. */
function launch(native: FakeNativeBridge): LaunchedApp {
  const bridge = native.openPage()
  Amplify.configure(fakeOutputs)
  const visibleListeners = new Set<() => void>()
  const state = { screen: 'checking' as AuthState, privateData: true, recovered: 0 }
  let authLifecycle: ReturnType<typeof createAuthSession>
  const session = createIphoneSession(bridge.tokens, {
    webStorage,
    onVisible: (listener) => {
      visibleListeners.add(listener)
      return () => visibleListeners.delete(listener)
    },
    onRecovered: () => {
      state.recovered += 1
      void authLifecycle.check()
    },
  })
  cognitoUserPoolsTokenProvider.setKeyValueStorage(session.storage)

  authLifecycle = createAuthSession({
    currentUser: () => session.currentUser(),
    onState: (screen) => {
      state.screen = screen
    },
    onAuthenticated: () => {
      state.privateData = true
    },
    onUnauthenticated: () => {
      state.privateData = false
    },
  })
  const unlisten = Hub.listen('auth', ({ payload }) => {
    authLifecycle.event(
      payload.event,
      payload.event === 'tokenRefresh_failure' ? (payload.data as { error?: unknown })?.error : undefined,
    )
  })

  const unmount = () => {
    authLifecycle.dispose()
    unlisten()
    session.dispose()
  }
  sessions.push({ dispose: unmount })

  void authLifecycle.check()

  return {
    session,
    state,
    check: () => authLifecycle.check(),
    comeBack: async () => {
      for (const listener of visibleListeners) listener()
      await authLifecycle.check()
      await settle()
    },
    unmount,
  }
}

const settle = (ms = 40) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitUntil(check: () => boolean | Promise<boolean>, timeoutMs = 5_000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 15))
  }
  throw new Error('Timed out waiting for condition')
}

async function signIn(app: LaunchedApp) {
  const step1 = await app.session.authenticatorServices.handleSignIn({
    username: owner.email,
    password: owner.password,
  })
  if (step1.isSignedIn) return step1
  expect(step1.nextStep.signInStep).toBe('CONFIRM_SIGN_IN_WITH_TOTP_CODE')
  return app.session.authenticatorServices.handleConfirmSignIn({ challengeResponse: owner.totp })
}

/** Signs in, then ends the app. Returns native code as the next launch finds it. */
async function signedIn(native = new FakeNativeBridge()) {
  const app = launch(native)
  await waitUntil(() => app.state.screen === 'out')
  await signIn(app)
  await waitUntil(() => app.state.screen === 'in')
  app.unmount()
  return native.endApp()
}

/** Every token that Amplify has in web storage, by its own keys. */
const inWebStorage = () =>
  Object.fromEntries(webStorage.entries().filter(([key]) => key.startsWith('CognitoIdentityServiceProvider')))

const inKeychain = (native: FakeNativeBridge) =>
  native.tokens.item === null ? null : (JSON.parse(native.tokens.item) as { tokens: Record<string, string> }).tokens

/** Signs in as the builds before this one did, with the tokens in web storage. Returns them. */
async function signedInBefore() {
  Amplify.configure(fakeOutputs)
  cognitoUserPoolsTokenProvider.setKeyValueStorage({
    getItem: async (key) => webStorage.getItem(key),
    setItem: async (key, value) => webStorage.setItem(key, value),
    removeItem: async (key) => webStorage.removeItem(key),
    clear: async () => webStorage.clear(),
  })
  await amplifySignIn({ username: owner.email, password: owner.password })
  webStorage.setItem('cc-data-tasks', 'kept')
  const tokens = inWebStorage()
  expect(Object.keys(tokens).length).toBeGreaterThanOrEqual(5)
  return tokens
}

async function expectSignedIn(app: LaunchedApp) {
  await waitUntil(() => app.state.screen === 'in')
  expect(app.state.privateData).toBe(true)
  const user = await app.session.authenticatorServices.getCurrentUser()
  expect(user.username).toBe(FAKE_USERNAME)
}

/** There is no token in the keychain or in web storage, and the next launch asks to sign in. */
async function expectSignedOutForGood(native: FakeNativeBridge, app: LaunchedApp) {
  expect(inKeychain(native) ?? {}).toEqual({})
  expect(inWebStorage()).toEqual({})
  app.unmount()
  const next = native.endApp()
  const relaunched = launch(next)
  await waitUntil(() => relaunched.state.screen === 'out')
  expect(inKeychain(next) ?? {}).toEqual({})
}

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
