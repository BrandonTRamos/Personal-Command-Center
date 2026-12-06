/**
 * Hands iOS's native notifications answers to the existing device registration rules (`src/lib/pushRegistration.ts`).
 * On iOS, permission stays `'granted'` even after Brandon turns notifications off in Command's Settings, so this
 * keeps a tiny local record of the registered Apple push address (cleared on off / sign-out / failed turn-on) to
 * act as the local subscription.
 */
import {
  enableDevice,
  markSeen,
  readPushState,
  type Registration,
  type RegistrationDeps,
  type Subscription,
} from '../lib/pushRegistration'
import { allowsNotifying, toNotificationPermission, type NativeNotifications } from './notifications'

export type ApplePushStorage = {
  get: () => string | null
  set: (address: string) => void
  clear: () => void
}

const DEFAULT_STORAGE_KEY = 'cc-apple-push'

export function localApplePushStorage(key = DEFAULT_STORAGE_KEY): ApplePushStorage {
  return {
    get() {
      try {
        return localStorage.getItem(key)
      } catch {
        return null
      }
    },
    set(address: string) {
      try {
        localStorage.setItem(key, address)
      } catch {
        // Storage unavailable: registration still runs, next launch checks again.
      }
    },
    clear() {
      try {
        localStorage.removeItem(key)
      } catch {
        // Ignore storage errors on clear.
      }
    },
  }
}

export type AppleRegistrationDeps = RegistrationDeps & {
  recordSeen: (id: string) => Promise<boolean>
}

export function appleRegistrationDeps({
  notifications,
  storage,
  isCurrent,
  findDevice,
  createDevice,
  checked,
  recordSeen,
}: {
  notifications: NativeNotifications
  storage: ApplePushStorage
  isCurrent: () => boolean
  findDevice: (endpoint: string) => Promise<string | null>
  createDevice: (sub: Subscription) => Promise<string>
  checked: (state: 'on' | 'off' | 'unverified') => void
  recordSeen: (id: string) => Promise<boolean>
}): AppleRegistrationDeps {
  const toSubscription = (address: string): Subscription => ({
    endpoint: address,
    keys: {},
    unsubscribe: async () => {
      if (storage.get() !== address) return false
      storage.clear()
      return true
    },
  })

  return {
    isCurrent,
    checked,
    findDevice,
    createDevice,
    recordSeen,
    getSubscription: async () => {
      const address = storage.get()
      return address ? toSubscription(address) : null
    },
    subscribe: async () => {
      const { address } = await notifications.register()
      storage.set(address)
      return toSubscription(address)
    },
  }
}

export async function readApplePushState(
  notifications: NativeNotifications,
  deps: RegistrationDeps,
  { available }: { available: boolean },
): Promise<Registration> {
  const permission = available
    ? await notifications.permission().then(
        ({ permission: p }) => toNotificationPermission(p),
        () => 'default' as const,
      )
    : 'default'
  return readPushState(deps, { available, permission })
}

export async function enableApplePush(
  notifications: NativeNotifications,
  deps: RegistrationDeps,
): Promise<Registration> {
  const { permission: raw } = await notifications.requestPermission()
  const permission = toNotificationPermission(raw)
  if (permission !== 'granted') return { state: permission === 'denied' ? 'blocked' : 'off', deviceId: null }
  return enableDevice(deps)
}

export async function markAppleDeviceSeen(
  notifications: NativeNotifications,
  deps: AppleRegistrationDeps,
  cachedId: string | null,
): Promise<string | null> {
  const allowed = await notifications.permission().then(
    ({ permission }) => allowsNotifying(permission),
    () => false,
  )
  if (!allowed) return null
  return markSeen(deps, cachedId)
}

/**
 * One app-open or visibility change on the iPhone: clears the icon badge while the app is visible, and records the
 * visit on this phone's PushDevice row through the existing `markSeen` rule. Clearing the badge still finishes when
 * recording fails (offline), and a badge error never blocks recording.
 */
export async function recordAppleVisit(
  notifications: Pick<NativeNotifications, 'setBadge'>,
  { visible, markSeen }: { visible: boolean; markSeen: () => Promise<void> },
): Promise<void> {
  const clear = visible ? notifications.setBadge({ count: 0 }).catch(() => {}) : undefined
  try {
    await markSeen()
  } finally {
    await clear
  }
}

/** Remote cleanup is best effort; a stalled connection must not hold sign-out open. */
async function boundedRemote(work: () => Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.resolve().then(work).catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 1500)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function cleanupApplePush(
  {
    notifications,
    storage,
    removeRemote,
  }: {
    notifications: NativeNotifications
    storage: ApplePushStorage
    removeRemote: (endpoint: string) => Promise<void>
  },
  remote: boolean,
): Promise<void> {
  const address = storage.get()
  storage.clear()
  const tasks: Promise<unknown>[] = [notifications.setBadge({ count: 0 })]
  if (remote && address) tasks.push(boundedRemote(() => removeRemote(address)))
  await Promise.allSettled(tasks)
}
