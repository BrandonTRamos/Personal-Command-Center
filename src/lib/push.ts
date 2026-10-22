import { VAPID_PUBLIC_KEY } from '../../amplify/functions/notify/vapid-public-key'
import { backendConfigured, client } from './backend'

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
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const registration = await navigator.serviceWorker.ready
  const sub =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const keys = sub.toJSON().keys ?? {}
  const existing = await client!.models.PushDevice.list({ filter: { endpoint: { eq: sub.endpoint } } })
  if (existing.data.length === 0) {
    const res = await client!.models.PushDevice.create({
      endpoint: sub.endpoint,
      p256dh: keys.p256dh ?? '',
      auth: keys.auth ?? '',
      userAgent: navigator.userAgent.slice(0, 200),
    })
    if (res.errors) throw new Error(`Could not save this device: ${JSON.stringify(res.errors)}`)
  }
  return 'on'
}

/** This device's PushDevice id, looked up once. */
let deviceId: string | null = null

/** Records that the app is open on this device now, so its icon badge only counts what arrives after this. */
export async function markDeviceSeen(): Promise<void> {
  if (!pushAvailable() || Notification.permission !== 'granted') return
  if (!deviceId) {
    const sub = await currentSubscription()
    if (!sub) return
    const { data } = await client!.models.PushDevice.list({ filter: { endpoint: { eq: sub.endpoint } } })
    deviceId = data[0]?.id ?? null
    if (!deviceId) return
  }
  const res = await client!.models.PushDevice.update({ id: deviceId, seenAt: new Date().toISOString() })
  // The row is gone (notifications turned off, or the browser dropped the subscription): look it up again next time.
  if (!res.data) deviceId = null
}

export async function disablePush(): Promise<PushState> {
  deviceId = null
  const sub = await currentSubscription()
  if (sub) {
    const { data } = await client!.models.PushDevice.list({ filter: { endpoint: { eq: sub.endpoint } } })
    await Promise.all(data.map((d) => client!.models.PushDevice.delete({ id: d.id })))
    await sub.unsubscribe()
  }
  return 'off'
}
