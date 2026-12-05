import {
  confirmSignIn as amplifyConfirmSignIn,
  getCurrentUser as amplifyGetCurrentUser,
  signIn as amplifySignIn,
  signOut as amplifySignOut,
  type AuthUser,
  type ConfirmSignInInput,
  type ConfirmSignInOutput,
  type SignInInput,
  type SignInOutput,
} from 'aws-amplify/auth'
import type { KeyValueStorageInterface } from 'aws-amplify/utils'
import type { NativeTokens } from './tokens'

/** By Amplify's own keys, whichever they are. */
type Tokens = Record<string, string>

/** What the keychain item holds, as JSON. */
interface Item {
  version: 1
  tokens: Tokens
  /**
   * These are a copy of web storage's, and nothing has been stored since. So while web storage has any of its own,
   * those are never older. Without this, only what is here counts, even if it is no tokens at all.
   */
  copied?: true
}

/** What the keys of all of Amplify's tokens start with. */
const TOKEN_KEY = 'CognitoIdentityServiceProvider.'

/** The item can be read, but this version of the app doesn't know what it says. */
class NotUnderstood extends Error {}

/** How long native code has to answer. The app opens on its saved copies if it takes longer. */
const ANSWER_MS = 3_000

/** How long after the keychain couldn't be read it is tried again: each time twice as long, up to the last. */
const FIRST_RETRY_MS = 1_000
const LAST_RETRY_MS = 60_000

export interface SignOutCleanup {
  clearPrivateData?: () => Promise<void>
  disablePush?: () => Promise<unknown>
}

export interface IphoneSessionOptions {
  /** Called once when the keychain becomes readable after an earlier read failed. */
  onRecovered?: () => void
  /** Where earlier builds kept Cognito tokens (defaults to `localStorage`). */
  webStorage?: Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'>
  /** Subscribes to return-to-app visibility events (defaults to `document`'s `visibilitychange`). */
  onVisible?: (listener: () => void) => () => void
  /** Auth functions to wrap (defaults to `aws-amplify/auth`). */
  auth?: {
    getCurrentUser: () => Promise<AuthUser>
    signIn: (input: SignInInput) => Promise<SignInOutput>
    confirmSignIn: (input: ConfirmSignInInput) => Promise<ConfirmSignInOutput>
    signOut: () => Promise<void>
  }
}

export interface IphoneSession {
  /** For `cognitoUserPoolsTokenProvider.setKeyValueStorage(session.storage)`. */
  readonly storage: KeyValueStorageInterface
  /** Reads the keychain if it hasn't been yet. Resolves to whether it has now been read. */
  open(): Promise<boolean>
  /**
   * For `createAuthSession` in `SignedIn.tsx`: asks Amplify nothing until the keychain has been read. When the
   * keychain can't be read, resolves to `{ status: 'unconfirmed' }` so the app opens on its saved copies without
   * clearing them.
   */
  currentUser(): Promise<unknown>
  /** Services for `@aws-amplify/ui-react`'s `<Authenticator>` (password + TOTP MFA). */
  readonly authenticatorServices: {
    getCurrentUser: typeof amplifyGetCurrentUser
    handleSignIn: typeof amplifySignIn
    handleConfirmSignIn: typeof amplifyConfirmSignIn
  }
  /**
   * Empties the keychain first (in one write, read back and compared), then web storage; if that can't be confirmed,
   * throws so the app stays signed in with nothing else removed. Once confirmed, runs `cleanup` (while tokens are
   * still in memory for push-device deletion) and then tells Cognito.
   */
  signOut(cleanup?: SignOutCleanup): Promise<void>
  /** Clears retry timers and visibility listeners. */
  dispose(): void
}

/**
 * The iPhone app's sign-in: Amplify's, with the tokens kept in the keychain and not in web storage, which iOS may
 * clear.
 *
 * The keychain is read once for each page. From then on, Amplify is given the tokens from memory. Until it has been
 * read, there is no telling whether Brandon is signed in: Amplify takes any error in reading a token for there being
 * none, so it isn't asked.
 */
export function createIphoneSession(native: NativeTokens, options: IphoneSessionOptions = {}): IphoneSession {
  const auth = options.auth ?? {
    getCurrentUser: () => amplifyGetCurrentUser(),
    signIn: (input: SignInInput) => amplifySignIn(input),
    confirmSignIn: (input: ConfirmSignInInput) => amplifyConfirmSignIn(input),
    signOut: () => amplifySignOut(),
  }
  const getWebStorage = () => options.webStorage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)

  /** What Amplify has stored. Null until the keychain has been read. */
  let tokens: Tokens | null = null
  /** They are web storage's, and it keeps them until a copy is in the keychain. Later changes wait for that. */
  let toCopy = false
  /** The keychain doesn't have the latest of them. */
  let unsaved = false
  let saving: ReturnType<typeof setTimeout> | undefined
  let opening: Promise<boolean> | null = null
  /** It couldn't be read at first. */
  let failed = false
  let retryMs = FIRST_RETRY_MS
  let retry: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const inTurn = queueOfActs()
  /**
   * From when Brandon asks to sign out until he next signs in, nothing is saved, even if it fails: that could put
   * back what it did remove. Once it is done, Amplify can't store anything either.
   */
  let signedOut: 'no' | 'asked' | 'done' = 'no'
  let signingOut: Promise<void> | null = null
  /** The refresh tokens that this page has signed out of. */
  const ended = new Set<string>()
  /** The tokens before the changes not yet looked at by `accept`. */
  let accepted: Tokens = {}

  /** Those that Amplify has in web storage, where earlier builds kept them. Throws if it can't be read. */
  function webTokens(): Tokens {
    const store = getWebStorage()
    if (!store) return {}
    const found: Tokens = {}
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      const token = key?.startsWith(TOKEN_KEY) ? store.getItem(key) : null
      if (key !== null && token !== null) found[key] = token
    }
    return found
  }

  /** If it can't now, that is tried again at the next launch. */
  function forgetWebTokens() {
    const store = getWebStorage()
    if (!store) return
    try {
      for (const key of Object.keys(webTokens())) store.removeItem(key)
    } catch {
      // Storage is unavailable.
    }
  }

  /** Reads the keychain, if it hasn't been. Whether it now has been. */
  function open(force = false): Promise<boolean> {
    if (tokens) return Promise.resolve(true)
    if (opening) return opening
    // While a backoff retry is already scheduled, passive reads wait for it rather than hammering native code.
    if (!force && retry !== undefined) return Promise.resolve(false)
    opening = read().finally(() => (opening = null))
    return opening
  }

  async function read(): Promise<boolean> {
    clearTimeout(retry)
    retry = undefined
    try {
      const item = await stored()
      // Signing out doesn't wait for a read, and this one could be from before it.
      if (tokens || signedOut !== 'no') return Boolean(tokens)
      if (item && (!item.copied || holds(item.tokens, webTokens()))) {
        tokens = item.tokens
        forgetWebTokens()
      } else {
        tokens = webTokens()
        toCopy = Object.keys(tokens).length > 0
      }
      accepted = { ...tokens }
    } catch (error) {
      // Error is never logged: it might come from a host or storage error carrying context.
      void (error instanceof NotUnderstood)
      if (!disposed) {
        retry = setTimeout(() => {
          retry = undefined
          void open(true)
        }, retryMs)
        retryMs = Math.min(retryMs * 2, LAST_RETRY_MS)
      }
      failed = true
      return false
    }
    if (failed) {
      failed = false
      queueMicrotask(() => {
        if (!disposed) options.onRecovered?.()
      })
    }
    if (toCopy) void save()
    return true
  }

  /** What the keychain holds: null for nothing. Throws if that can't be told. */
  async function stored(): Promise<Item | null> {
    const answer = await inTime(native.read())
    if (answer.found === false) return null
    if (answer.found !== true) throw new Error('No answer')
    return fromItem(answer.item)
  }

  /** Brings the keychain up to date. If it can't be now, that is tried again at the next change or return to the app. */
  const save = () =>
    inTurn(async () => {
      try {
        if (signedOut !== 'no') return
        if (toCopy) await copy()
        if (!unsaved || !tokens) return
        unsaved = false
        await inTime(native.write({ item: toItem({ tokens }) }))
        // Any there are from before, and no longer count.
        forgetWebTokens()
      } catch {
        if (!toCopy) unsaved = true
      }
    })

  /** Copies web storage's tokens to the keychain. Only once the copy has been read back, and is the same, do they go. */
  async function copy() {
    const item = toItem({ tokens: webTokens(), copied: true })
    await inTime(native.write({ item }))
    const answer = await inTime(native.read())
    if (answer.found !== true || answer.item !== item) throw new Error('Not the same')
    toCopy = false
    forgetWebTokens()
  }

  /**
   * Amplify stores one token after another, with no wait between them. They are saved together once it is done, so
   * that the keychain never has some of one set and some of another.
   */
  function changed() {
    saving ??= setTimeout(() => void accept())
  }

  /** Saves what has changed. A renewal that began before signing out can end after signing in again: that is undone. */
  function accept(): Promise<void> {
    clearTimeout(saving)
    saving = undefined
    if (!tokens) return Promise.resolve()
    if (refreshTokens(tokens).some((token) => ended.has(token))) tokens = { ...accepted }
    accepted = { ...tokens }
    unsaved = true
    return save()
  }

  /**
   * Removes every token from the keychain, then from web storage. Whether none is left in either, as far as reading
   * them shows.
   *
   * An item with no tokens is left in the keychain, in one write. From then on, however soon the app ends, no launch
   * takes up any of web storage's.
   */
  async function empty(): Promise<boolean> {
    const item = toItem({ tokens: {} })
    try {
      // Whether this worked is for the keychain to say. It could be that nothing can be written, and nothing is there.
      await inTime(native.write({ item })).catch(() => {})
      const left = await inTime(native.read())
      if (left.found !== false && left.item !== item) return false
      forgetWebTokens()
      return Object.keys(webTokens()).length === 0
    } catch {
      return false
    }
  }

  async function runSignOut(cleanup?: SignOutCleanup): Promise<void> {
    // Amplify needs the tokens in memory to remove push registration and revoke at Cognito. If they can't be read,
    // they are only removed.
    await open(true)
    signedOut = 'asked'
    if (!(await inTurn(empty))) {
      throw new Error('Sign-out could not be confirmed')
    }
    // From here on, the phone no longer has them on disk, whatever happens.
    tokens ??= {}
    toCopy = false
    unsaved = false
    if (cleanup) {
      await Promise.allSettled([
        Promise.resolve().then(() => cleanup.clearPrivateData?.()),
        Promise.resolve().then(() => cleanup.disablePush?.()),
      ])
    }
    try {
      await auth.signOut()
    } finally {
      signedOut = 'done'
      refreshTokens(tokens).forEach((token) => ended.add(token))
      tokens = {}
      accepted = {}
    }
  }

  async function runSignInStep<T extends { isSignedIn: boolean }>(step: () => Promise<T>): Promise<T> {
    if (!(await open(true))) {
      throw new Error('Sign-in failed. Command can’t use this phone’s keychain. Try again.')
    }
    const before = signedOut
    signedOut = 'no'
    try {
      const result = await step()
      if (result.isSignedIn) {
        // Web storage's are from a session that is over.
        toCopy = false
        await accept()
      } else {
        signedOut = before
      }
      return result
    } catch (error) {
      signedOut = before
      throw error
    }
  }

  const onReturn = () => {
    if (disposed) return
    if (!tokens) void open(true)
    else if (toCopy || unsaved) void save()
  }

  const stopVisible = options.onVisible
    ? options.onVisible(onReturn)
    : subscribeDocumentVisibility(onReturn)

  async function opened(): Promise<Tokens> {
    if (!(await open()) || !tokens) throw new Error('The keychain can’t be read')
    return tokens
  }

  /** For Amplify to keep its tokens in. */
  const storage: KeyValueStorageInterface = {
    getItem: async (key) => (await opened())[key] ?? null,
    async setItem(key, value) {
      const all = await opened()
      if (signedOut === 'done') return
      all[key] = value
      changed()
    },
    async removeItem(key) {
      const all = await opened()
      if (signedOut === 'done') return
      delete all[key]
      changed()
    },
    async clear() {
      const all = await opened()
      if (signedOut === 'done') return
      for (const key of Object.keys(all)) delete all[key]
      changed()
    },
  }

  return {
    storage,
    open: () => open(),
    async currentUser() {
      if (!(await open())) return { status: 'unconfirmed' }
      return auth.getCurrentUser()
    },
    authenticatorServices: {
      getCurrentUser: (async () => {
        if (!(await open())) throw new Error('The keychain can’t be read')
        return auth.getCurrentUser()
      }) as typeof amplifyGetCurrentUser,
      handleSignIn: ((...args: [SignInInput] | [unknown, SignInInput]) =>
        runSignInStep(() => auth.signIn((args.length === 2 ? args[1] : args[0]) as SignInInput))) as typeof amplifySignIn,
      handleConfirmSignIn: ((...args: [ConfirmSignInInput] | [unknown, ConfirmSignInInput]) =>
        runSignInStep(() => auth.confirmSignIn((args.length === 2 ? args[1] : args[0]) as ConfirmSignInInput))) as typeof amplifyConfirmSignIn,
    },
    // One at a time, as asking twice has nothing more to do.
    signOut: (cleanup) => (signingOut ??= runSignOut(cleanup).finally(() => (signingOut = null))),
    dispose() {
      disposed = true
      clearTimeout(retry)
      clearTimeout(saving)
      stopVisible()
    },
  }
}

function subscribeDocumentVisibility(onReturn: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const listener = () => {
    if (document.visibilityState === 'visible') onReturn()
  }
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

const toItem = (item: Omit<Item, 'version'>) => JSON.stringify({ version: 1, ...item } satisfies Item)

const refreshTokens = (tokens: Tokens) =>
  Object.entries(tokens).flatMap(([key, token]) => (key.endsWith('.refreshToken') ? [token] : []))

/** Whether each of `some` is among `all`, and the same. */
const holds = (all: Tokens, some: Tokens) => Object.entries(some).every(([key, token]) => all[key] === token)

/** Returns what does one thing at a time, in the order given. */
function queueOfActs() {
  let last: Promise<unknown> = Promise.resolve()
  return <T>(act: () => Promise<T>): Promise<T> => {
    const done = last.then(act)
    last = done.catch(() => {})
    return done
  }
}

/** Rejects if there is no answer in time. */
function inTime<T>(answer: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No answer in time')), ANSWER_MS)
    answer.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** Never throws what parsing it did: that can quote what it was given. */
function fromItem(text: string): Item {
  try {
    const item: unknown = JSON.parse(text)
    if (isItem(item)) return item
  } catch {
    // Not JSON.
  }
  throw new NotUnderstood()
}

/** Whether this version of the app knows what it holds. A later one may have written it. */
function isItem(item: unknown): item is Item {
  const { version, tokens } = (item ?? {}) as Partial<Item>
  return (
    version === 1 &&
    typeof tokens === 'object' &&
    tokens !== null &&
    !Array.isArray(tokens) &&
    Object.values(tokens).every((token) => typeof token === 'string')
  )
}
