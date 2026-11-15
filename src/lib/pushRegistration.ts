/**
 * Whether this device gets push notifications, and keeping it that way. "On" needs two things: a browser push
 * subscription and a PushDevice row on the server for it (the notify function only sends to rows, and deletes one
 * when a push is rejected). No DOM or AWS imports: push.ts passes in the browser and the data client.
 */

/** unavailable: not set up, no backend, or the browser can't (on iPhone, push needs the home-screen app). */
export type PushState = 'unavailable' | 'blocked' | 'off' | 'on'
/** register: subscribed in the browser, but the server has no row for it, so nothing would arrive. */
export type PushStatus = PushState | 'register'

export type Subscription = {
  endpoint: string
  keys: { p256dh?: string; auth?: string }
  unsubscribe: () => Promise<boolean>
}

export type RegistrationDeps = {
  /** False once the user signed out (or turned notifications off) after this work started. */
  isCurrent: () => boolean
  /** The PushDevice row for this endpoint, or null. Throws when the server can't be asked. */
  findDevice: (endpoint: string) => Promise<string | null>
  /** Saves a PushDevice row and returns its id. Throws when it can't be saved. */
  createDevice: (sub: Subscription) => Promise<string>
}

export type Registration = { state: PushState; deviceId: string | null }

export const ENABLE_FAILED = "Couldn't turn notifications on. Check your connection and try again."

/** The rule for the Settings toggle: on, off, or needs registering again. */
export function pushStatus({
  available,
  permission,
  subscribed,
  registered,
}: {
  available: boolean
  permission: NotificationPermission
  subscribed: boolean
  /** Whether the server has a row for this subscription; null when it couldn't be asked. */
  registered: boolean | null
}): PushStatus {
  if (!available) return 'unavailable'
  if (permission === 'denied') return 'blocked'
  if (!subscribed || permission !== 'granted') return 'off'
  // Can't tell (offline): trust the subscription; the app-open check registers it again if it's missing.
  if (registered === false) return 'register'
  return 'on'
}

let queue: Promise<unknown> = Promise.resolve()

/**
 * The PushDevice row for this subscription, saved if missing. One at a time, so the toggle and the app-open check
 * can't both find nothing and save two rows (which would send every notification twice). Null after sign-out.
 */
export function ensureRegistered(deps: RegistrationDeps, sub: Subscription): Promise<string | null> {
  const work = async () => {
    if (!deps.isCurrent()) return null
    const id = await deps.findDevice(sub.endpoint)
    if (!deps.isCurrent()) return null
    return id ?? (await deps.createDevice(sub))
  }
  const run = queue.then(work, work)
  queue = run.catch(() => undefined)
  return run
}

/**
 * Turning on after the permission prompt: subscribe, then register. If registering fails the subscription is removed
 * again, so the toggle never reads "on" for a device the server doesn't know, and the error says what happened.
 */
export async function enableDevice(deps: RegistrationDeps & { subscribe: () => Promise<Subscription> }): Promise<Registration> {
  const sub = await deps.subscribe().catch((err: unknown) => {
    throw new Error(ENABLE_FAILED, { cause: err })
  })
  const backOut = () => sub.unsubscribe().catch(() => false)
  let deviceId: string | null
  try {
    deviceId = await ensureRegistered(deps, sub)
  } catch (err) {
    await backOut()
    throw new Error(ENABLE_FAILED, { cause: err })
  }
  if (!deviceId || !deps.isCurrent()) {
    await backOut()
    return { state: 'off', deviceId: null }
  }
  return { state: 'on', deviceId }
}

/** What the toggle shows. A subscribed device the server lost is registered again here, without asking anything. */
export async function readPushState(
  deps: RegistrationDeps & { getSubscription: () => Promise<Subscription | null> },
  env: { available: boolean; permission: NotificationPermission },
): Promise<Registration> {
  const sub = env.available ? await deps.getSubscription() : null
  let registered: boolean | null = null
  let deviceId: string | null = null
  if (sub && env.permission === 'granted') {
    // undefined: the server couldn't be asked.
    const found = await deps.findDevice(sub.endpoint).catch(() => undefined)
    registered = found === undefined ? null : found !== null
    deviceId = found ?? null
  }
  const status = pushStatus({ ...env, subscribed: Boolean(sub), registered })
  if (status !== 'register') return { state: status, deviceId }
  deviceId = await ensureRegistered(deps, sub!).catch(() => null)
  return deviceId ? { state: 'on', deviceId } : { state: 'off', deviceId: null }
}

/**
 * The app-open update (icon badge): records the visit on this device's row. If the row is gone but the browser is
 * still subscribed, registers the device again. Returns the row id to remember, or null.
 */
export async function markSeen(
  deps: RegistrationDeps & {
    getSubscription: () => Promise<Subscription | null>
    /** Sets seenAt; false when the row no longer exists. */
    touch: (id: string) => Promise<boolean>
  },
  cachedId: string | null,
): Promise<string | null> {
  if (cachedId && (await deps.touch(cachedId))) return cachedId
  const sub = await deps.getSubscription()
  if (!sub) return null
  const id = await ensureRegistered(deps, sub)
  if (!id) return null
  return (await deps.touch(id)) ? id : null
}
