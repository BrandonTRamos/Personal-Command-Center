import { VAPID_PUBLIC_KEY } from '../../amplify/functions/notify/vapid-public-key'
import { backendConfigured, client } from './backend'
import { PAGE_SIZE } from './pageSize'
import { followPushState as follow, pushAnnouncer } from './pushAnnounce'
import { cleanupPushDevice } from './pushCleanup'
import { enableDevice, markSeen, readPushState, type PushState, type Subscription } from './pushRegistration'
import {
  appleRegistrationDeps,
  cleanupApplePush,
  enableApplePush,
  localApplePushStorage,
  markAppleDeviceSeen,
  readApplePushState,
} from '../native/applePush'
import { waitForBridge } from '../native/bridgeState'

export type { PushState } from './pushRegistration'

export function pushAvailable(): boolean {
  if (import.meta.env.MODE === 'iphone') return backendConfigured
  return (
    backendConfigured &&
    Boolean(VAPID_PUBLIC_KEY) &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function pushUnavailableReason(): string {
  if (!backendConfigured) return 'Not available in demo mode.'
  if (import.meta.env.MODE === 'iphone') return 'Notifications are unavailable right now.'
  if (!VAPID_PUBLIC_KEY) return 'Not set up yet: see docs/push-notifications.txt.'
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !('PushManager' in window)) {
    return 'On iPhone, open Command Center from your home screen to turn these on.'
  }
  return "This browser doesn't support notifications."
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const raw = atob((base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null
  return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null
}

const toSubscription = (sub: PushSubscription): Subscription => ({
  endpoint: sub.endpoint,
  keys: sub.toJSON().keys ?? {},
  unsubscribe: () => sub.unsubscribe(),
})

let deviceId: string | null = null
let pushGeneration = 0
const push = pushAnnouncer()
const announce = push.announce

export const onPushStateChange = (listener: (state: PushState) => void) => push.listen(listener)
export const followPushState = (show: (state: PushState) => void) => follow(pushState, push.listen, show)

async function findDevice(endpoint: string) {
  const res = await client!.models.PushDevice.list({ filter: { endpoint: { eq: endpoint } }, limit: PAGE_SIZE })
  if (res.errors?.length) throw new Error(`Could not look up this device: ${JSON.stringify(res.errors)}`)
  return res.data[0]?.id ?? null
}

async function recordSeen(id: string) {
  const res = await client!.models.PushDevice.update({ id, seenAt: new Date().toISOString() })
  return Boolean(res.data)
}

function registrationDeps(session = pushGeneration) {
  return {
    isCurrent: () => session === pushGeneration,
    getSubscription: async () => {
      const sub = await currentSubscription()
      return sub ? toSubscription(sub) : null
    },
    subscribe: async () =>
      toSubscription(
        await (
          await navigator.serviceWorker.ready
        ).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }),
      ),
    findDevice,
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
    checked: announce,
    recordSeen,
  }
}

function appleDeps(
  notifications: Awaited<ReturnType<typeof waitForBridge>>['notifications'],
  session = pushGeneration,
) {
  return appleRegistrationDeps({
    notifications,
    storage: localApplePushStorage(),
    isCurrent: () => session === pushGeneration,
    findDevice,
    createDevice: async (sub: Subscription) => {
      const res = await client!.models.PushDevice.create({
        kind: 'apple',
        endpoint: sub.endpoint,
        userAgent: navigator.userAgent.slice(0, 200),
      })
      if (res.errors?.length || !res.data) throw new Error(`Could not save this device: ${JSON.stringify(res.errors)}`)
      return res.data.id
    },
    updateDevice: async (id: string, endpoint: string) => {
      const res = await client!.models.PushDevice.update({ id, endpoint })
      if (res.data) return true
      const missing = res.errors?.some(
        (err) => (err as { errorType?: string }).errorType === 'DynamoDB:ConditionalCheckFailedException',
      )
      if (missing || !res.errors?.length) return false
      throw new Error(`Could not update this device: ${JSON.stringify(res.errors)}`)
    },
    checked: announce,
    recordSeen,
  })
}

export async function pushState(): Promise<PushState> {
  const mark = push.mark()
  if (import.meta.env.MODE === 'iphone') {
    if (!backendConfigured) return 'unavailable'
    const { notifications } = await waitForBridge()
    const deps = appleDeps(notifications)
    const result = await readApplePushState(notifications, deps, { available: true })
    if (!deps.isCurrent()) return result.state
    if (result.deviceId) deviceId = result.deviceId
    return push.announceUnlessNewer(mark, result.state)
  }
  const available = pushAvailable(),
    deps = registrationDeps()
  const result = await readPushState(deps, { available, permission: available ? Notification.permission : 'default' })
  if (!deps.isCurrent()) return result.state
  if (result.deviceId) deviceId = result.deviceId
  return push.announceUnlessNewer(mark, result.state)
}

export async function enablePush(): Promise<PushState> {
  if (import.meta.env.MODE === 'iphone') {
    const session = pushGeneration
    const { notifications } = await waitForBridge()
    const deps = appleDeps(notifications, session)
    const result = await enableApplePush(notifications, deps)
    if (!deps.isCurrent()) return result.state
    if (result.deviceId) deviceId = result.deviceId
    return announce(result.state)
  }
  const session = pushGeneration
  const permission = await Notification.requestPermission()
  const state = permission === 'denied' ? 'blocked' : 'off'
  if (permission !== 'granted') return session === pushGeneration ? announce(state) : state
  const deps = registrationDeps(session)
  const result = await enableDevice(deps)
  if (!deps.isCurrent()) return result.state
  if (result.deviceId) deviceId = result.deviceId
  return announce(result.state)
}

export async function markDeviceSeen(): Promise<void> {
  if (import.meta.env.MODE === 'iphone') {
    if (!backendConfigured) return
    const { notifications } = await waitForBridge()
    const deps = appleDeps(notifications)
    const id = await markAppleDeviceSeen(notifications, deps, deviceId)
    if (deps.isCurrent()) deviceId = id
    return
  }
  if (!pushAvailable() || Notification.permission !== 'granted') return
  const deps = registrationDeps()
  const id = await markSeen(deps, deviceId)
  if (deps.isCurrent()) deviceId = id
}

async function cleanupDevice(remote: boolean): Promise<void> {
  pushGeneration += 1
  if (import.meta.env.MODE === 'iphone') {
    const previousId = deviceId
    deviceId = null
    const { notifications } = await waitForBridge()
    await cleanupApplePush(
      {
        notifications,
        storage: localApplePushStorage(),
        deviceId: previousId,
        removeRemote: async ({ endpoint, deviceId: storedId }) => {
          if (!client) return
          const ids = new Set<string>(storedId ? [storedId] : [])
          if (endpoint) {
            const { data } = await client.models.PushDevice.list({
              filter: { endpoint: { eq: endpoint } },
              limit: PAGE_SIZE,
            })
            for (const device of data) ids.add(device.id)
          }
          await Promise.allSettled([...ids].map((id) => client!.models.PushDevice.delete({ id })))
        },
      },
      remote,
    )
    return
  }
  deviceId = null
  await cleanupPushDevice(
    {
      getRegistration: async () =>
        'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined,
      removeRemote: async (endpoint) => {
        if (!client) return
        const { data } = await client.models.PushDevice.list({ filter: { endpoint: { eq: endpoint } } })
        await Promise.allSettled(data.map((device) => client!.models.PushDevice.delete({ id: device.id })))
      },
      clearBadge: async () => {
        if ('clearAppBadge' in navigator) await navigator.clearAppBadge()
      },
    },
    remote,
  )
}

export function clearLocalPush(): Promise<void> {
  const done = cleanupDevice(false)
  announce('off')
  return done
}

export async function disablePush(): Promise<PushState> {
  await cleanupDevice(true)
  return announce('off')
}
