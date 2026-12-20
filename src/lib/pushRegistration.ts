export type PushState = 'unavailable' | 'blocked' | 'off' | 'on' | 'unverified'
export type PushStatus = PushState | 'register'
export type Subscription = {
  endpoint: string
  keys: { p256dh?: string; auth?: string }
  unsubscribe: () => Promise<boolean>
}

export type RegistrationDeps = {
  isCurrent: () => boolean
  getSubscription: () => Promise<Subscription | null>
  subscribe: () => Promise<Subscription>
  findDevice: (endpoint: string) => Promise<string | null>
  createDevice: (sub: Subscription) => Promise<string>
  checked: (state: 'on' | 'off' | 'unverified') => void
}
export type Registration = { state: PushState; deviceId: string | null }
export const ENABLE_FAILED = "Couldn't turn notifications on. Check your connection and try again."

export function pushStatus({
  available,
  permission,
  subscribed,
  registered,
}: {
  available: boolean
  permission: NotificationPermission
  subscribed: boolean
  registered: boolean | null
}): PushStatus {
  if (!available) return 'unavailable'
  if (permission === 'denied') return 'blocked'
  if (!subscribed || permission !== 'granted') return 'off'
  return registered === null ? 'unverified' : registered ? 'on' : 'register'
}

let queue: Promise<unknown> = Promise.resolve()

// Serialized so toggle and app-open checks cannot create duplicate PushDevice rows.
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
  await (await deps.getSubscription().catch(() => null))?.unsubscribe().catch(() => false)
}

export async function enableDevice(deps: RegistrationDeps): Promise<Registration> {
  let deviceId: string | null
  try {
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

export async function readPushState(
  deps: RegistrationDeps,
  env: { available: boolean; permission: NotificationPermission },
): Promise<Registration> {
  const sub = env.available ? await deps.getSubscription() : null
  let registered: boolean | null = null,
    deviceId: string | null = null
  if (sub && env.permission === 'granted') {
    try {
      deviceId = await deps.findDevice(sub.endpoint)
      registered = deviceId !== null
    } catch {}
  }
  const status = pushStatus({ ...env, subscribed: Boolean(sub), registered })
  if (status !== 'register') return { state: status, deviceId }
  deviceId = await ensureRegistered(deps, { renew: true }).catch(() => null)
  return deviceId ? { state: 'on', deviceId } : { state: 'off', deviceId: null }
}

export async function markSeen(
  deps: RegistrationDeps & { recordSeen: (id: string) => Promise<boolean> },
  cachedId: string | null,
): Promise<string | null> {
  const seen = async (id: string) => {
    if (!(await deps.recordSeen(id))) return false
    if (deps.isCurrent()) deps.checked('on')
    return true
  }
  try {
    if (!(await deps.getSubscription())) {
      if (deps.isCurrent()) deps.checked('off')
      return null
    }
    if (cachedId && (await seen(cachedId))) return cachedId
    const id = await ensureRegistered(deps, { renew: true })
    return id && (await seen(id)) ? id : null
  } catch (err) {
    if (deps.isCurrent())
      deps.checked((await deps.getSubscription().catch(() => undefined)) === null ? 'off' : 'unverified')
    throw err
  }
}
