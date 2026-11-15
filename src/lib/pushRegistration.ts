/**
 * Whether this device gets push notifications, and keeping it that way. "On" needs two things: a browser push
 * subscription and a PushDevice row on the server for it (the notify function only sends to rows, and deletes one
 * when a push is rejected). No DOM or AWS imports: push.ts passes in the browser and the data client.
 */

/**
 * unavailable: not set up, no backend, or the browser can't (on iPhone, push needs the home-screen app).
 * unverified: subscribed, but the server couldn't be asked (offline), so neither on nor off is confirmed.
 */
export type PushState = 'unavailable' | 'blocked' | 'off' | 'on' | 'unverified'
/** register: subscribed in the browser, but the server has no row for it, so nothing would arrive. */
export type PushStatus = PushState | 'register'

export type Subscription = {
  endpoint: string
  keys: { p256dh?: string; auth?: string }
  unsubscribe: () => Promise<boolean>
}

export type RegistrationDeps = {
  /** False once the user signed out or turned notifications off after this work started. */
  isCurrent: () => boolean
  getSubscription: () => Promise<Subscription | null>
  /** pushManager.subscribe: returns the current subscription, or makes one (permission is already granted). */
  subscribe: () => Promise<Subscription>
  /** The PushDevice row for this endpoint, or null. Throws when the server can't be asked. */
  findDevice: (endpoint: string) => Promise<string | null>
  /** Saves a PushDevice row and returns its id. Throws when it can't be saved. */
  createDevice: (sub: Subscription) => Promise<string>
  /**
   * Tells an open Settings toggle what the app-open update found: on (the row was found or saved, including a
   * repair), off (re-registering left no subscription) or unverified (the server couldn't be reached).
   */
  checked: (state: 'on' | 'off' | 'unverified') => void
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
  // Can't tell (offline): say so rather than claim on or off; the subscription is kept as it is.
  if (registered === null) return 'unverified'
  return registered ? 'on' : 'register'
}

let queue: Promise<unknown> = Promise.resolve()

/**
 * The PushDevice row for this device's subscription, saved if missing. With `renew`, a subscription the server doesn't
 * know is swapped for a fresh one first: notify deletes a row when the push service says its address is dead, so
 * saving that address again would look on while nothing arrives. Runs one at a time, reading the subscription afresh,
 * so the toggle and the app-open check can't save two rows (every notification twice). Null when there's no
 * subscription or the user signed out / turned notifications off meanwhile; throws when the browser or server fails.
 */
export function ensureRegistered(deps: RegistrationDeps, { renew }: { renew: boolean }): Promise<string | null> {
  const work = async () => {
    if (!deps.isCurrent()) return null
    let sub = await deps.getSubscription()
    if (!sub) return null
    const id = await deps.findDevice(sub.endpoint)
    if (!deps.isCurrent()) return null
    if (id) return id
    if (renew) {
      await sub.unsubscribe()
      sub = await deps.subscribe()
      if (!deps.isCurrent()) {
        // Turned off or signed out while subscribing: don't leave a subscription it would no longer clean up.
        await sub.unsubscribe().catch(() => false)
        return null
      }
    }
    return deps.createDevice(sub)
  }
  const run = queue.then(work, work)
  queue = run.catch(() => undefined)
  return run
}

async function dropSubscription(deps: RegistrationDeps): Promise<void> {
  const sub = await deps.getSubscription().catch(() => null)
  await sub?.unsubscribe().catch(() => false)
}

/**
 * Turning on after the permission prompt: subscribe, then register. If either fails the subscription is removed, so
 * the toggle never reads "on" for a device the server doesn't know, and the error carries ENABLE_FAILED to show.
 */
export async function enableDevice(deps: RegistrationDeps): Promise<Registration> {
  let deviceId: string | null
  try {
    // A subscription left from before (no row, or the server dropped it) is replaced rather than trusted.
    const leftover = await deps.getSubscription()
    if (!leftover) await deps.subscribe()
    deviceId = await ensureRegistered(deps, { renew: Boolean(leftover) })
  } catch (err) {
    await dropSubscription(deps)
    throw new Error(ENABLE_FAILED, { cause: err })
  }
  if (!deviceId || !deps.isCurrent()) {
    await dropSubscription(deps)
    return { state: 'off', deviceId: null }
  }
  return { state: 'on', deviceId }
}

/** What the toggle shows. A subscribed device the server lost is registered again here, without asking anything. */
export async function readPushState(
  deps: RegistrationDeps,
  env: { available: boolean; permission: NotificationPermission },
): Promise<Registration> {
  const sub = env.available ? await deps.getSubscription() : null
  let registered: boolean | null = null
  let deviceId: string | null = null
  if (sub && env.permission === 'granted') {
    try {
      deviceId = await deps.findDevice(sub.endpoint)
      registered = deviceId !== null
    } catch {
      // Couldn't ask (offline): registered stays unknown.
    }
  }
  const status = pushStatus({ ...env, subscribed: Boolean(sub), registered })
  if (status !== 'register') return { state: status, deviceId }
  // Keeps the subscription if this fails, so the app-open update can try again; the toggle says off until then.
  deviceId = await ensureRegistered(deps, { renew: true }).catch(() => null)
  return deviceId ? { state: 'on', deviceId } : { state: 'off', deviceId: null }
}

/**
 * The app-open update (icon badge): records the visit on this device's row and tells an open toggle what it found
 * (off when the browser has no subscription, whatever row remains). If the row is gone but the browser is still
 * subscribed, registers the device again. Returns the row id to remember, or
 * null; throws (after telling the toggle) when the browser or server fails.
 */
export async function markSeen(
  deps: RegistrationDeps & {
    /** Sets the row's seenAt; false when the row no longer exists. */
    recordSeen: (id: string) => Promise<boolean>
  },
  cachedId: string | null,
): Promise<string | null> {
  const seen = async (id: string) => {
    if (!(await deps.recordSeen(id))) return false
    if (deps.isCurrent()) deps.checked('on')
    return true
  }
  try {
    // Never confirm on from the cached row alone: without a browser subscription nothing can arrive.
    if (!(await deps.getSubscription())) {
      if (deps.isCurrent()) deps.checked('off')
      return null
    }
    if (cachedId && (await seen(cachedId))) return cachedId
    const id = await ensureRegistered(deps, { renew: true })
    if (!id) return null
    return (await seen(id)) ? id : null
  } catch (err) {
    if (deps.isCurrent()) {
      // No subscription left (re-subscribing failed): off. Otherwise the server couldn't be reached or couldn't save
      // the row; the subscription stays as it is and the next check tries again.
      const sub = await deps.getSubscription().catch(() => undefined)
      deps.checked(sub === null ? 'off' : 'unverified')
    }
    throw err
  }
}
