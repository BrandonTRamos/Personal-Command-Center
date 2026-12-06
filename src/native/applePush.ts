/**
 * Hands iOS's native notifications answers to the existing device registration (`src/lib/pushRegistration.ts`) and
 * cleanup (`src/lib/pushCleanup.ts`) rules. On iOS, permission stays `'granted'` even after Brandon turns
 * notifications off in Command's Settings, so this keeps a tiny local record (`{ address, deviceId }`, cleared on
 * off / sign-out / failed turn-on) mirrored with native `UserDefaults` (`savedAddress`, surviving iOS web-storage
 * eviction) to act as the local subscription and to update the single existing `PushDevice` row in place whenever
 * Apple rotates the phone's push address.
 */
import { cleanupPushDevice } from '../lib/pushCleanup'
import {
  enableDevice,
  markSeen,
  readPushState,
  type PushState,
  type Registration,
  type RegistrationDeps,
  type Subscription,
} from '../lib/pushRegistration'
import { allowsNotifying, toNotificationPermission, type NativeNotifications } from './notifications'
import { createSerialQueue, type SerialQueue } from './serialize'

export type StoredApplePush = {
  address: string
  deviceId?: string
}

export type ApplePushStorage = {
  get: () => StoredApplePush | null
  set: (record: StoredApplePush) => void
  clear: () => void
}

const DEFAULT_STORAGE_KEY = 'cc-apple-push'

export function localApplePushStorage(key = DEFAULT_STORAGE_KEY): ApplePushStorage {
  return {
    get() {
      try {
        const raw = localStorage.getItem(key)
        if (!raw) return null
        if (raw.startsWith('{')) {
          const parsed: unknown = JSON.parse(raw)
          if (
            typeof parsed === 'object' &&
            parsed !== null &&
            typeof (parsed as { address?: unknown }).address === 'string' &&
            (parsed as { address: string }).address.length > 0
          ) {
            const { address, deviceId } = parsed as { address: string; deviceId?: unknown }
            return typeof deviceId === 'string' && deviceId.length > 0 ? { address, deviceId } : { address }
          }
          return null
        }
        // Earlier builds stored the raw Apple push address hex directly.
        return { address: raw }
      } catch {
        return null
      }
    },
    set(record: StoredApplePush) {
      try {
        const value = record.deviceId ? { address: record.address, deviceId: record.deviceId } : { address: record.address }
        localStorage.setItem(key, JSON.stringify(value))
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
  checked: (state: PushState) => void
  /** Checks Apple's current push address and updates the single existing PushDevice row in place if it rotated. */
  syncAddress: () => Promise<void>
}

let addressSyncQueue: SerialQueue | null = null

function serializeAddressSync<T>(work: () => Promise<T>): Promise<T> {
  return (addressSyncQueue ??= createSerialQueue())(work)
}

function readNativeAddress(notifications: Pick<NativeNotifications, 'savedAddress'>): Promise<string | null> {
  return notifications.savedAddress().then(
    (res) => (typeof res?.address === 'string' && res.address.length > 0 ? res.address : null),
    () => null,
  )
}

async function storedOrSaved(
  storage: ApplePushStorage,
  notifications: Pick<NativeNotifications, 'savedAddress'>,
  isCurrent: () => boolean,
): Promise<StoredApplePush | null> {
  const local = storage.get()
  if (local) return local
  if (!isCurrent()) return null
  const address = await readNativeAddress(notifications)
  if (!address || !isCurrent()) return null
  const hydrated: StoredApplePush = { address }
  storage.set(hydrated)
  return hydrated
}

export function appleRegistrationDeps({
  notifications,
  storage,
  isCurrent,
  findDevice,
  createDevice,
  updateDevice,
  checked,
  recordSeen,
}: {
  notifications: NativeNotifications
  storage: ApplePushStorage
  isCurrent: () => boolean
  findDevice: (endpoint: string) => Promise<string | null>
  createDevice: (sub: Subscription) => Promise<string>
  /** Updates an existing PushDevice row's endpoint; false when the row no longer exists. Throws when unreachable. */
  updateDevice: (id: string, endpoint: string) => Promise<boolean>
  checked: (state: PushState) => void
  recordSeen: (id: string) => Promise<boolean>
}): AppleRegistrationDeps {
  const toSubscription = (address: string): Subscription => ({
    endpoint: address,
    keys: {},
    unsubscribe: async () => {
      const current = storage.get()
      if (current && current.address !== address) return false
      storage.clear()
      await notifications.unregister().catch(() => undefined)
      return true
    },
  })

  const syncAddress = async (): Promise<void> => {
    if (!isCurrent()) return
    const before = await storedOrSaved(storage, notifications, isCurrent)
    if (!before || !isCurrent()) return
    const fresh = await notifications.register().then(
      ({ address }) => address,
      () => null,
    )
    if (!fresh || !isCurrent()) return
    if (storage.get()?.address === fresh) return

    await serializeAddressSync(async () => {
      if (!isCurrent()) return
      const current = storage.get()
      if (!current || current.address === fresh) return

      const alreadyNew = await findDevice(fresh)
      if (!isCurrent()) return
      if (alreadyNew) {
        storage.set({ address: fresh, deviceId: alreadyNew })
        return
      }

      const existingId = current.deviceId ?? (await findDevice(current.address))
      if (!isCurrent()) return
      if (existingId) {
        const updated = await updateDevice(existingId, fresh)
        if (!isCurrent()) return
        if (updated) {
          storage.set({ address: fresh, deviceId: existingId })
          return
        }
      }

      // The old row was already dropped on the server: move local address forward without a deviceId so the
      // registration rules create the single fresh row.
      storage.set({ address: fresh })
    })
  }

  return {
    isCurrent,
    checked,
    syncAddress,
    findDevice: async (endpoint: string) => {
      const id = await findDevice(endpoint)
      if (id && isCurrent() && storage.get()?.address === endpoint) {
        storage.set({ address: endpoint, deviceId: id })
      }
      return id
    },
    createDevice: async (sub: Subscription) => {
      const id = await createDevice(sub)
      if (isCurrent() && storage.get()?.address === sub.endpoint) {
        storage.set({ address: sub.endpoint, deviceId: id })
      }
      return id
    },
    recordSeen: async (id: string) => {
      const ok = await recordSeen(id)
      const current = storage.get()
      if (isCurrent() && current) {
        if (ok && current.deviceId !== id) storage.set({ address: current.address, deviceId: id })
        else if (!ok && current.deviceId === id) storage.set({ address: current.address })
      }
      return ok
    },
    getSubscription: async () => {
      const stored = await storedOrSaved(storage, notifications, isCurrent)
      return stored ? toSubscription(stored.address) : null
    },
    subscribe: async () => {
      const { address } = await notifications.register()
      storage.set({ address })
      return toSubscription(address)
    },
  }
}

export async function readApplePushState(
  notifications: NativeNotifications,
  deps: AppleRegistrationDeps,
  { available }: { available: boolean },
): Promise<Registration> {
  const permission = available
    ? await notifications.permission().then(
        ({ permission: p }) => toNotificationPermission(p),
        () => 'default' as const,
      )
    : 'default'
  if (available && permission === 'granted') {
    try {
      await deps.syncAddress()
    } catch {
      return { state: 'unverified', deviceId: null }
    }
  }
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
  const raw = await notifications.permission().then(
    ({ permission }) => permission,
    () => null,
  )
  if (raw === null) return null
  if (!allowsNotifying(raw)) {
    if (deps.isCurrent()) deps.checked(raw === 'denied' ? 'blocked' : 'off')
    return null
  }
  try {
    await deps.syncAddress()
  } catch (err) {
    if (deps.isCurrent()) deps.checked('unverified')
    throw err
  }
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

export async function cleanupApplePush(
  {
    notifications,
    storage,
    removeRemote,
    deviceId,
  }: {
    notifications: NativeNotifications
    storage: ApplePushStorage
    removeRemote: (target: { endpoint: string; deviceId?: string }) => Promise<void>
    deviceId?: string | null
  },
  remote: boolean,
): Promise<void> {
  const local = storage.get()
  const storedDeviceId = local?.deviceId ?? deviceId ?? undefined
  await cleanupPushDevice(
    {
      getRegistration: async () => ({
        pushManager: {
          getSubscription: async () => {
            const address = local?.address ?? (await readNativeAddress(notifications))
            return {
              endpoint: address ?? '',
              unsubscribe: async () => {
                storage.clear()
                await notifications.unregister()
                return true
              },
            }
          },
        },
        getNotifications: async () => {
          await notifications.removeDelivered()
          return []
        },
      }),
      removeRemote: async (endpoint) => {
        if (!endpoint && !storedDeviceId) return
        await removeRemote({ endpoint, deviceId: storedDeviceId })
      },
      clearBadge: () => notifications.setBadge({ count: 0 }),
    },
    remote,
  )
}
