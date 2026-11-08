import { VAPID_PUBLIC_KEY } from '../../amplify/functions/notify/vapid-public-key'
import { backendConfigured, client } from './backend'
import { cleanupPushDevice } from './pushCleanup'

/** unavailable: not set up, no backend, or the browser can't (on iPhone, push needs the home-screen app). */
export type PushState = 'unavailable' | 'blocked' | 'off' | 'on'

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

export async function pushState(): Promise<PushState> {
  if (!pushAvailable()) return 'unavailable'
  if (Notification.permission === 'denied') return 'blocked'
  return (await currentSubscription()) ? 'on' : 'off'
}

/** Asks for permission (must run from a tap), subscribes this device and saves it for the notify function. */
export async function enablePush(): Promise<PushState> {
  const session = pushGeneration
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  if (session !== pushGeneration) return 'off'
  const registration = await navigator.serviceWorker.ready
  if (session !== pushGeneration) return 'off'
  const sub =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const stillCurrent = async () => {
    if (session === pushGeneration) return true
    await sub.unsubscribe().catch(() => false)
    return false
  }
  if (!(await stillCurrent())) return 'off'
  const keys = sub.toJSON().keys ?? {}
  const existing = await client!.models.PushDevice.list({ filter: { endpoint: { eq: sub.endpoint } } })
  if (!(await stillCurrent())) return 'off'
  if (existing.data.length === 0) {
    const res = await client!.models.PushDevice.create({
      endpoint: sub.endpoint,
      p256dh: keys.p256dh ?? '',
      auth: keys.auth ?? '',
      userAgent: navigator.userAgent.slice(0, 200),
    })
    if (res.errors) throw new Error(`Could not save this device: ${JSON.stringify(res.errors)}`)
  }
  if (!(await stillCurrent())) return 'off'
  return 'on'
}

/** This device's PushDevice id, looked up once. */
let deviceId: string | null = null
let pushGeneration = 0

/** Records that the app is open on this device now, so its icon badge only counts what arrives after this. */
export async function markDeviceSeen(): Promise<void> {
  if (!pushAvailable() || Notification.permission !== 'granted') return
  const session = pushGeneration
  if (!deviceId) {
    const sub = await currentSubscription()
    if (!sub) return
    const { data } = await client!.models.PushDevice.list({ filter: { endpoint: { eq: sub.endpoint } } })
    if (session !== pushGeneration) return
    deviceId = data[0]?.id ?? null
    if (!deviceId) return
  }
  const res = await client!.models.PushDevice.update({ id: deviceId, seenAt: new Date().toISOString() })
  // The row is gone (notifications turned off, or the browser dropped the subscription): look it up again next time.
  if (!res.data) deviceId = null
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
