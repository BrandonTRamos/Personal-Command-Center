import { VAPID_PUBLIC_KEY } from '../../amplify/functions/notify/vapid-public-key'
import { backendConfigured, client } from './backend'
import { PAGE_SIZE } from './pageSize'
import { cleanupPushDevice } from './pushCleanup'
import { enableDevice, markSeen, readPushState, type PushState, type Subscription } from './pushRegistration'

export type { PushState } from './pushRegistration'

export function pushAvailable(): boolean {
  return (
    backendConfigured &&
    Boolean(VAPID_PUBLIC_KEY) &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Why this device can't turn notifications on, for the Settings sheet. */
export function pushUnavailableReason(): string {
  if (!backendConfigured) return 'Not available in demo mode.'
  if (!VAPID_PUBLIC_KEY) return 'Not set up yet: see docs/push-notifications.txt.'
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !('PushManager' in window)) {
    return 'On iPhone, open Command Center from your home screen to turn these on.'
  }
  return "This browser doesn't support notifications."
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

function toSubscription(sub: PushSubscription): Subscription {
  return { endpoint: sub.endpoint, keys: sub.toJSON().keys ?? {}, unsubscribe: () => sub.unsubscribe() }
}

/** This device's PushDevice id, looked up once. */
let deviceId: string | null = null
let pushGeneration = 0

const listeners = new Set<(state: PushState) => void>()

/** Lets an open toggle follow what the app-open update confirms, e.g. registering this device again once online. */
export function onPushStateChange(listener: (state: PushState) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The browser and the data client, for the rules in pushRegistration.ts. Work for `session` stops once it changes. */
function registrationDeps(session = pushGeneration) {
  return {
    isCurrent: () => session === pushGeneration,
    getSubscription: async () => {
      const sub = await currentSubscription()
      return sub ? toSubscription(sub) : null
    },
    subscribe: async () => {
      const registration = await navigator.serviceWorker.ready
      return toSubscription(
        await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }),
      )
    },
    findDevice: async (endpoint: string) => {
      const res = await client!.models.PushDevice.list({ filter: { endpoint: { eq: endpoint } }, limit: PAGE_SIZE })
      if (res.errors?.length) throw new Error(`Could not look up this device: ${JSON.stringify(res.errors)}`)
      return res.data[0]?.id ?? null
    },
    createDevice: async (sub: Subscription) => {
      const res = await client!.models.PushDevice.create({
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh ?? '',
        auth: sub.keys.auth ?? '',
        userAgent: navigator.userAgent.slice(0, 200),
      })
      if (res.errors?.length || !res.data) throw new Error(`Could not save this device: ${JSON.stringify(res.errors)}`)
      return res.data.id
    },
    confirmed: (state: PushState) => {
      for (const listener of listeners) listener(state)
    },
    recordSeen: async (id: string) => {
      const res = await client!.models.PushDevice.update({ id, seenAt: new Date().toISOString() })
      return Boolean(res.data)
    },
  }
}

/** On only when this device is subscribed and registered; a lost registration is restored here (no prompt). */
export async function pushState(): Promise<PushState> {
  const available = pushAvailable()
  const deps = registrationDeps()
  const result = await readPushState(deps, { available, permission: available ? Notification.permission : 'default' })
  if (result.deviceId && deps.isCurrent()) deviceId = result.deviceId
  return result.state
}

/**
 * Asks for permission (must run from a tap), subscribes this device and saves it for the notify function. If that
 * fails the subscription is removed again and it throws; the toggle then shows ENABLE_FAILED.
 */
export async function enablePush(): Promise<PushState> {
  const session = pushGeneration
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const deps = registrationDeps(session)
  const result = await enableDevice(deps)
  if (result.deviceId && deps.isCurrent()) deviceId = result.deviceId
  return result.state
}

/**
 * Records that the app is open on this device now, so its icon badge only counts what arrives after this. If the
 * server dropped this device's registration while the browser is still subscribed, registers it again.
 */
export async function markDeviceSeen(): Promise<void> {
  if (!pushAvailable() || Notification.permission !== 'granted') return
  const deps = registrationDeps()
  const id = await markSeen(deps, deviceId)
  if (deps.isCurrent()) deviceId = id
}

async function cleanupDevice(remote: boolean): Promise<void> {
  pushGeneration += 1
  deviceId = null
  await cleanupPushDevice({
    getRegistration: async () => 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined,
    removeRemote: async (endpoint) => {
      if (!client) return
      const { data } = await client.models.PushDevice.list({ filter: { endpoint: { eq: endpoint } } })
      await Promise.allSettled(data.map((device) => client!.models.PushDevice.delete({ id: device.id })))
    },
    clearBadge: async () => { if ('clearAppBadge' in navigator) await navigator.clearAppBadge() },
  }, remote)
}

/** Also works after credentials disappear; never needs an authenticated backend request. */
export function clearLocalPush(): Promise<void> {
  return cleanupDevice(false)
}

export async function disablePush(): Promise<PushState> {
  await cleanupDevice(true)
  return 'off'
}
