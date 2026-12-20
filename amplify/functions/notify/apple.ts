import { createHash, createPrivateKey, sign } from 'node:crypto'
// `.js` names the .ts file for both tsconfig.node.json (nodenext) and amplify/tsconfig.json (bundler).
import { PUSH_TTL_SECONDS } from './pushExpiry.js'

export type AppleMessage = { title: string; body: string; url: string; tag: string; badge: number }
export const APPLE_HOSTS = { production: 'api.push.apple.com', sandbox: 'api.sandbox.push.apple.com' } as const
export const APPLE_TAG_BYTES = 64

export function appleRequest(message: AppleMessage, { topic, now }: { topic: string; now: Date }) {
  return {
    headers: {
      'apns-push-type': 'alert',
      'apns-topic': topic,
      'apns-priority': '10',
      'apns-collapse-id': appleTag(message.tag),
      'apns-expiration': String(Math.floor(now.getTime() / 1000) + PUSH_TTL_SECONDS),
    } as Record<string, string>,
    payload: JSON.stringify({
      // Without a sound iOS shows the notification silently.
      aps: { alert: { title: message.title, body: message.body }, badge: message.badge, sound: 'default' },
      url: appleUrl(message.url),
    }),
  }
}

export function appleUrl(url: string): string {
  const trimmed = url.trim()
  if (!trimmed) return '/'
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  if (!/^https?:\/\//i.test(trimmed)) return '/'
  try {
    const parsed = new URL(trimmed)
    const relative = `${parsed.pathname || '/'}${parsed.search}`
    return relative.startsWith('/') && !relative.startsWith('//') ? relative : '/'
  } catch {
    return '/'
  }
}

export function appleTag(tag: string): string {
  if (Buffer.byteLength(tag) <= APPLE_TAG_BYTES) return tag
  const kind = tag
    .split(':')[0]
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 20)
  return `${kind}#${createHash('sha256').update(tag).digest('base64url')}`
}

export function applePath(address: string): string {
  if (!/^[0-9A-Fa-f]+$/.test(address))
    throw new Error("That isn't an Apple push address (letters a to f and digits only).")
  return `/3/device/${address}`
}

export function appleProviderToken({
  keyId,
  teamId,
  key,
  now,
}: {
  keyId: string
  teamId: string
  key: string
  now: Date
}): string {
  let privateKey
  try {
    privateKey = createPrivateKey(key)
  } catch {
    throw new Error("The key file couldn't be read as Apple's push key (a .p8 file from Apple's developer site).")
  }
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now.getTime() / 1000) })}`
  return `${unsigned}.${sign('sha256', Buffer.from(unsigned), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
}

export type AppleAnswer = {
  outcome: 'accepted' | 'gone' | 'key-refused' | 'address-refused' | 'failed'
  reason: string
}

export function appleAnswer(status: number, body: string): AppleAnswer {
  let word = ''
  try {
    const parsed = JSON.parse(body) as { reason?: unknown }
    if (typeof parsed?.reason === 'string') word = parsed.reason
  } catch {
    /* empty body */
  }
  const reason = `${status}${word ? ` ${word}` : ''}`
  if (status === 200) return { outcome: 'accepted', reason }
  if (status === 410) return { outcome: 'gone', reason }
  if (status === 403 && /ProviderToken/.test(word)) return { outcome: 'key-refused', reason }
  if (status === 400 && (word === 'BadDeviceToken' || word === 'DeviceTokenNotForTopic'))
    return { outcome: 'address-refused', reason }
  return { outcome: 'failed', reason }
}

export function answerInWords({ outcome, reason }: AppleAnswer): string {
  if (outcome === 'accepted') return 'Accepted: Apple will deliver it to the phone.'
  if (outcome === 'gone')
    return `Address gone (${reason}): the app was removed from the phone or its notifications turned off. Turn notifications on in the iPhone app (Settings > Notifications), then take the new address from the PushDevice table: the endpoint of the row whose kind is apple.`
  if (outcome === 'key-refused')
    return `Key refused (${reason}): check the key file, the key ID and the team ID, and that the key hasn't been revoked.`
  if (outcome === 'address-refused')
    return `Address refused (${reason}): it isn't an address for this app on this push service. A TestFlight build's address is for production; one from Xcode is for the sandbox.`
  return `Not sent: Apple answered ${reason}.`
}
