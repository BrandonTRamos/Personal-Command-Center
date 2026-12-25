import { Amplify } from 'aws-amplify'
import { signIn as amplifySignIn } from 'aws-amplify/auth'
import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import { Hub } from 'aws-amplify/utils'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import { createAuthSession, type AuthState } from '../lib/authSession'
import { FAKE_USERNAME, FakeCognito, fakeOutputs } from './fakeCognito'
import { FakeNativeBridge } from './fakeNativeBridge'
import { createIphoneSession, type IphoneSession } from '../native/iphoneSession'

// What the tests of staying signed in on the iPhone app share (src/native/iphoneSession.*.test.ts). Uses real
// aws-amplify + @aws-amplify/auth + createAuthSession over a fake keychain (FakeNativeBridge) and a fake Cognito
// (FakeCognito). Every sign-in does Cognito's real password cryptography, about half a second each, and Vitest runs
// files side by side but not the tests in one. So these tests are in several files: keep them about equal.

export const owner = { email: 'owner@example.com', password: 'correct horse battery', totp: '123456' }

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

export let cognito: FakeCognito
export let webStorage: MemoryStorage
export let sessionStore: MemoryStorage
let consoleLines: string[]
let sessions: { dispose(): void }[]

export function captureConsole() {
  consoleLines = []
  for (const level of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      consoleLines.push(args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '))
    })
  }
}

/** Call once in each test file: a fresh phone, web storage and Cognito for every test. */
export function setUpSessionTests() {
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
}

interface LaunchedApp {
  session: IphoneSession
  state: { screen: AuthState; privateData: boolean; recovered: number }
  check: () => Promise<void>
  comeBack: () => Promise<void>
  unmount: () => void
}

/** Launches the iPhone auth stack as `main.tsx` + `SignedIn.tsx` do. */
export function launch(native: FakeNativeBridge): LaunchedApp {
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

export const settle = (ms = 40) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export async function waitUntil(check: () => boolean | Promise<boolean>, timeoutMs = 5_000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 15))
  }
  throw new Error('Timed out waiting for condition')
}

export async function signIn(app: LaunchedApp) {
  const step1 = await app.session.authenticatorServices.handleSignIn({
    username: owner.email,
    password: owner.password,
  })
  if (step1.isSignedIn) return step1
  expect(step1.nextStep.signInStep).toBe('CONFIRM_SIGN_IN_WITH_TOTP_CODE')
  return app.session.authenticatorServices.handleConfirmSignIn({ challengeResponse: owner.totp })
}

/** Signs in, then ends the app. Returns native code as the next launch finds it. */
export async function signedIn(native = new FakeNativeBridge()) {
  const app = launch(native)
  await waitUntil(() => app.state.screen === 'out')
  await signIn(app)
  await waitUntil(() => app.state.screen === 'in')
  app.unmount()
  return native.endApp()
}

/** Every token that Amplify has in web storage, by its own keys. */
export const inWebStorage = () =>
  Object.fromEntries(webStorage.entries().filter(([key]) => key.startsWith('CognitoIdentityServiceProvider')))

export const inKeychain = (native: FakeNativeBridge) =>
  native.tokens.item === null ? null : (JSON.parse(native.tokens.item) as { tokens: Record<string, string> }).tokens

/** Signs in as the builds before this one did, with the tokens in web storage. Returns them. */
export async function signedInBefore() {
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

export async function expectSignedIn(app: LaunchedApp) {
  await waitUntil(() => app.state.screen === 'in')
  expect(app.state.privateData).toBe(true)
  const user = await app.session.authenticatorServices.getCurrentUser()
  expect(user.username).toBe(FAKE_USERNAME)
}

/** There is no token in the keychain or in web storage, and the next launch asks to sign in. */
export async function expectSignedOutForGood(native: FakeNativeBridge, app: LaunchedApp) {
  expect(inKeychain(native) ?? {}).toEqual({})
  expect(inWebStorage()).toEqual({})
  app.unmount()
  const next = native.endApp()
  const relaunched = launch(next)
  await waitUntil(() => relaunched.state.screen === 'out')
  expect(inKeychain(next) ?? {}).toEqual({})
}
