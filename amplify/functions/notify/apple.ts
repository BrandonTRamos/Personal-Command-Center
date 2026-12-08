/**
 * What is sent to Apple's push service for one notification, and what its answer means. Pure apart from hashing and
 * signing, which need no network: `scripts/iphone/send-test-push.ts` uses it today, and the notify function's Apple
 * sender (ticket 07) is to use it too. The call to Apple itself is `appleHttp.ts`.
 *
 * Imports only Node's own modules, so the script (run by tsx, type-checked by tsconfig.node.json) can import it.
 *
 * Apple's reference: https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
 */
import { createHash, createPrivateKey, sign } from 'node:crypto'
// `.js` names the .ts file for both tsconfig.node.json (nodenext) and amplify/tsconfig.json (bundler).
import { PUSH_TTL_SECONDS } from './pushExpiry.js'

/**
 * What one device is sent for one notification: the same shape as `Message` in `deliver.ts`, which isn't imported
 * because `deliver.ts` reaches `plan.ts` and the app's code, which tsconfig.node.json (nodenext) can't check.
 */
export type AppleMessage = { title: string; body: string; url: string; tag: string; badge: number }

/** Apple's two push services. A TestFlight or App Store build uses production; one run from Xcode uses the sandbox. */
export const APPLE_HOSTS = { production: 'api.push.apple.com', sandbox: 'api.sandbox.push.apple.com' } as const

/** Apple's limit on `apns-collapse-id`, the tag that lets a newer notification replace an older one. */
export const APPLE_TAG_BYTES = 64

/**
 * The request for one notification: its headers (apart from the provider token, which `appleProviderToken` makes) and
 * its body. `topic` is the app's bundle ID. The tap address goes as `url` beside `aps`, where the app reads it.
 */
export function appleRequest(message: AppleMessage, { topic, now }: { topic: string; now: Date }) {
  const headers: Record<string, string> = {
    'apns-push-type': 'alert',
    'apns-topic': topic,
    'apns-priority': '10',
    'apns-collapse-id': appleTag(message.tag),
    'apns-expiration': String(Math.floor(now.getTime() / 1000) + PUSH_TTL_SECONDS),
  }
  const payload = JSON.stringify({
    // Without a sound iOS shows the notification silently.
    aps: { alert: { title: message.title, body: message.body }, badge: message.badge, sound: 'default' },
    url: appleUrl(message.url),
  })
  return { headers, payload }
}

/**
 * The tap address the iPhone app accepts: a path and query starting with `/` (never `//`). `plan.ts` builds full web
 * URLs (`https://.../?page=orders`), while `Push.swift` only takes relative paths. Anything else opens Today (`/`).
 */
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

/**
 * A tag Apple accepts. Today's are kept as they are when they fit; a longer one (an Outlook event's, which holds its
 * UID; a Google event's, which holds its calendar's id; a build's, which holds its branch) becomes its kind and a hash
 * of the whole tag. The same tag always gives the same result, so a newer notification still replaces the older one.
 * A shortened tag has `#` and no `:`, so it can't be one that was kept.
 */
export function appleTag(tag: string): string {
  if (Buffer.byteLength(tag) <= APPLE_TAG_BYTES) return tag
  const kind = tag.split(':')[0].replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20)
  // 43 characters: 20 + 1 + 43 = 64 at most.
  return `${kind}#${createHash('sha256').update(tag).digest('base64url')}`
}

/** Where a notification for this device goes. Refuses anything but an address, without repeating what it was given. */
export function applePath(address: string): string {
  if (!/^[0-9A-Fa-f]+$/.test(address)) throw new Error("That isn't an Apple push address (letters a to f and digits only).")
  return `/3/device/${address}`
}

/**
 * The provider token Apple's push service is shown with each request: a JSON Web Token signed with the push key (the
 * `.p8` file's text), naming the key's ID and the team's. Apple accepts one for an hour and asks that it be made no more
 * than every 20 minutes. Never shows the key, even when it can't be read.
 */
export function appleProviderToken({ keyId, teamId, key, now }: { keyId: string; teamId: string; key: string; now: Date }): string {
  let privateKey
  try {
    privateKey = createPrivateKey(key)
  } catch {
    throw new Error("The key file couldn't be read as Apple's push key (a .p8 file from Apple's developer site).")
  }
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${part({ alg: 'ES256', kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now.getTime() / 1000) })}`
  const signature = sign('sha256', Buffer.from(unsigned), { key: privateKey, dsaEncoding: 'ieee-p1363' })
  return `${unsigned}.${signature.toString('base64url')}`
}

/**
 * What Apple's answer means. `reason` is the status and Apple's own word for it, which never holds the address.
 * - accepted: Apple has it and will deliver it
 * - gone: the address no longer reaches the app (removed, or notifications turned off). Forget the device
 * - key-refused: the provider token was refused (wrong key, key ID or team ID; a revoked key; a token over an hour old)
 * - address-refused: not an address for this app on this push service. Often a sandbox address sent to production, or
 *   the other way round, so not proof that it's gone
 * - failed: anything else (too many requests, Apple unavailable)
 */
export type AppleAnswer = { outcome: 'accepted' | 'gone' | 'key-refused' | 'address-refused' | 'failed'; reason: string }

export function appleAnswer(status: number, body: string): AppleAnswer {
  let word = ''
  try {
    const parsed = JSON.parse(body) as { reason?: unknown }
    if (typeof parsed?.reason === 'string') word = parsed.reason
  } catch {
    // An empty or unreadable body: the status says enough.
  }
  const reason = `${status}${word ? ` ${word}` : ''}`
  if (status === 200) return { outcome: 'accepted', reason }
  if (status === 410) return { outcome: 'gone', reason }
  if (status === 403 && /ProviderToken/.test(word)) return { outcome: 'key-refused', reason }
  if (status === 400 && (word === 'BadDeviceToken' || word === 'DeviceTokenNotForTopic')) return { outcome: 'address-refused', reason }
  return { outcome: 'failed', reason }
}

/** The answer in plain words, for the person running the test script. */
export function answerInWords({ outcome, reason }: AppleAnswer): string {
  switch (outcome) {
    case 'accepted':
      return 'Accepted: Apple will deliver it to the phone.'
    case 'gone':
      return `Address gone (${reason}): the app was removed from the phone or its notifications turned off. Turn notifications on in the iPhone app (Settings > Notifications), then take the new address from the PushDevice table: the endpoint of the row whose kind is apple.`
    case 'key-refused':
      return `Key refused (${reason}): check the key file, the key ID and the team ID, and that the key hasn't been revoked.`
    case 'address-refused':
      return `Address refused (${reason}): it isn't an address for this app on this push service. A TestFlight build's address is for production; one from Xcode is for the sandbox.`
    case 'failed':
      return `Not sent: Apple answered ${reason}.`
  }
}
