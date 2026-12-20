import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  APPLE_TAG_BYTES,
  appleAnswer,
  applePath,
  appleProviderToken,
  appleRequest,
  appleTag,
  answerInWords,
} from './apple'

const message = {
  title: 'Out for delivery: Running shoes',
  body: 'Nike · Arriving today',
  url: '/?page=orders',
  tag: 'order:o1',
  badge: 2,
}
const topic = 'com.example.app'
// Sat, Dec 5 2026, 12:00:00 UTC
const now = new Date('2026-12-05T12:00:00Z')

describe('appleRequest', () => {
  it('sends the title, body, tap address, tag and badge as an alert for the app, expiring after 15 minutes', () => {
    const { headers, payload } = appleRequest(message, { topic, now })
    expect(JSON.parse(payload)).toEqual({
      aps: {
        alert: { title: 'Out for delivery: Running shoes', body: 'Nike · Arriving today' },
        badge: 2,
        sound: 'default',
      },
      url: '/?page=orders',
    })
    expect(headers).toEqual({
      'apns-push-type': 'alert',
      'apns-topic': 'com.example.app',
      'apns-priority': '10',
      'apns-collapse-id': 'order:o1',
      // 12:15:00 UTC, in seconds since 1970
      'apns-expiration': '1796472900',
    })
  })

  it('sends a badge of 0, which clears the number on the icon', () => {
    expect(JSON.parse(appleRequest({ ...message, badge: 0 }, { topic, now }).payload).aps.badge).toBe(0)
  })

  it('strips the origin from full URLs so Push.swift accepts the tap target, and rejects protocol-relative or bad URLs', () => {
    const urlFor = (url: string) => JSON.parse(appleRequest({ ...message, url }, { topic, now }).payload).url
    expect(urlFor('https://main.d2bie18ezxg8tg.amplifyapp.com')).toBe('/')
    expect(urlFor('https://main.d2bie18ezxg8tg.amplifyapp.com/')).toBe('/')
    expect(urlFor('https://main.d2bie18ezxg8tg.amplifyapp.com/?page=orders')).toBe('/?page=orders')
    expect(urlFor('https://main.d2bie18ezxg8tg.amplifyapp.com/?briefing=b%201')).toBe('/?briefing=b%201')
    expect(urlFor('/?note=n1')).toBe('/?note=n1')
    expect(urlFor('//evil.example/?page=orders')).toBe('/')
    expect(urlFor('javascript:alert(1)')).toBe('/')
    expect(urlFor('')).toBe('/')
  })

  it("carries nothing it wasn't given: no address, key or ID", () => {
    const address = 'a'.repeat(64)
    const key = '-----BEGIN PRIVATE KEY-----\nsecret\n-----END PRIVATE KEY-----'
    const { headers, payload } = appleRequest(message, { topic, now })
    const sent = JSON.stringify(headers) + payload
    for (const secret of [address, key, 'secret', 'TEAMID1234', 'KEYID56789']) expect(sent).not.toContain(secret)
    const given = [message.title, message.body, message.url, message.tag, topic]
    const strings = [...Object.values(headers), ...Object.values(flat(JSON.parse(payload)))].filter(
      (v) => typeof v === 'string',
    )
    for (const s of strings) expect([...given, 'alert', '10', '1796472900', 'default']).toContain(s)
  })
})

describe('appleTag', () => {
  it("keeps today's short tags as they are", () => {
    for (const tag of ['brief', 'order:3f1c2b7e-9d4a-4c55-8f0e-1a2b3c4d5e6f', 'booked:maint-gutters', 'note:abc'])
      expect(appleTag(tag)).toBe(tag)
  })

  it('keeps a tag of exactly 64 bytes, and shortens one byte more', () => {
    const exactly = `task:${'x'.repeat(59)}`
    expect(Buffer.byteLength(exactly)).toBe(64)
    expect(appleTag(exactly)).toBe(exactly)
    expect(appleTag(`${exactly}x`)).not.toBe(`${exactly}x`)
  })

  // An Outlook event's tag holds its UID (often over 100 characters); a Google one its calendar's id; a build its branch.
  const long = [
    `event:outlook:040000008200E00074C5B7101A82E00800000000D0F3A1B2C3D4E5F6000000000000000010000000A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6:2026-12-07T15:00:00.000Z`,
    'event:en.usa#holiday@group.v.calendar.google.com:20261225_abcdefgh',
    'build:d2bie18ezxg8tg:t3/a-rather-long-branch-name-for-a-feature-under-way',
  ]

  it('shortens a longer tag to 64 bytes or less, the same way every time, so a newer notification still replaces it', () => {
    for (const tag of long) {
      expect(Buffer.byteLength(tag)).toBeGreaterThan(APPLE_TAG_BYTES)
      const short = appleTag(tag)
      expect(Buffer.byteLength(short)).toBeLessThanOrEqual(APPLE_TAG_BYTES)
      expect(appleTag(tag)).toBe(short)
      // Still says what it's about.
      expect(short.startsWith(tag.slice(0, tag.indexOf(':')))).toBe(true)
    }
    expect(appleRequest({ ...message, tag: long[0] }, { topic, now }).headers['apns-collapse-id']).toBe(
      appleTag(long[0]),
    )
  })

  it('shortens different tags differently, and never to a tag that is short already', () => {
    const shortened = long.map(appleTag)
    expect(new Set(shortened).size).toBe(long.length)
    expect(appleTag(`${long[0]}x`)).not.toBe(appleTag(long[0]))
    for (const s of shortened) expect(s).not.toContain(':')
  })

  it('counts bytes, not characters', () => {
    const tag = `note:${'é'.repeat(30)}` // 35 characters, 65 bytes
    expect(Buffer.byteLength(appleTag(tag))).toBeLessThanOrEqual(APPLE_TAG_BYTES)
    expect(appleTag(tag)).not.toBe(tag)
  })
})

describe('applePath', () => {
  it("is the device's address on Apple's push service", () => {
    expect(applePath('0123abcdEF')).toBe('/3/device/0123abcdEF')
  })

  it('refuses anything but an address, without repeating it', () => {
    for (const bad of ['', 'abc/../x', 'not hex', '12 34']) {
      expect(() => applePath(bad)).toThrow(/isn.t an Apple push address/)
      try {
        applePath(bad)
      } catch (e) {
        if (bad) expect(String(e)).not.toContain(bad)
      }
    }
  })
})

describe('appleProviderToken', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

  it('is signed with the key, names the key ID and team ID, and is dated now', () => {
    const token = appleProviderToken({ keyId: 'KEYID56789', teamId: 'TEAMID1234', key: pem, now })
    const [header, claims, signature] = token.split('.')
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'ES256', kid: 'KEYID56789' })
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ iss: 'TEAMID1234', iat: 1796472000 })
    const signed = verify(
      'sha256',
      Buffer.from(`${header}.${claims}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    )
    expect(signed).toBe(true)
  })

  it("never shows the key when it can't be read", () => {
    const bad = '-----BEGIN PRIVATE KEY-----\nnot-a-key-secret\n-----END PRIVATE KEY-----'
    expect(() => appleProviderToken({ keyId: 'K', teamId: 'T', key: bad, now })).toThrow(
      "The key file couldn't be read as Apple's push key",
    )
    try {
      appleProviderToken({ keyId: 'K', teamId: 'T', key: bad, now })
    } catch (e) {
      expect(String(e)).not.toContain('not-a-key-secret')
    }
  })
})

describe("Apple's answer", () => {
  it('accepted', () => {
    const answer = appleAnswer(200, '')
    expect(answer).toEqual({ outcome: 'accepted', reason: '200' })
    expect(answerInWords(answer)).toBe('Accepted: Apple will deliver it to the phone.')
  })

  it('the address is gone', () => {
    const answer = appleAnswer(410, JSON.stringify({ reason: 'Unregistered', timestamp: 1796472000000 }))
    expect(answer).toEqual({ outcome: 'gone', reason: '410 Unregistered' })
    expect(answerInWords(answer)).toMatch(/^Address gone \(410 Unregistered\)/)
  })

  it('the key refused', () => {
    for (const reason of ['InvalidProviderToken', 'ExpiredProviderToken', 'MissingProviderToken']) {
      const answer = appleAnswer(403, JSON.stringify({ reason }))
      expect(answer).toEqual({ outcome: 'key-refused', reason: `403 ${reason}` })
      expect(answerInWords(answer)).toMatch(/^Key refused/)
    }
  })

  it('the address refused, which can mean the other push service', () => {
    for (const reason of ['BadDeviceToken', 'DeviceTokenNotForTopic']) {
      const answer = appleAnswer(400, JSON.stringify({ reason }))
      expect(answer).toEqual({ outcome: 'address-refused', reason: `400 ${reason}` })
      expect(answerInWords(answer)).toMatch(/^Address refused/)
    }
  })

  it('anything else, in its own words', () => {
    expect(appleAnswer(429, JSON.stringify({ reason: 'TooManyRequests' }))).toEqual({
      outcome: 'failed',
      reason: '429 TooManyRequests',
    })
    expect(appleAnswer(500, 'not json')).toEqual({ outcome: 'failed', reason: '500' })
    expect(answerInWords(appleAnswer(503, JSON.stringify({ reason: 'ServiceUnavailable' })))).toBe(
      'Not sent: Apple answered 503 ServiceUnavailable.',
    )
  })
})

function flat(value: unknown, out: Record<string, unknown> = {}, at = ''): Record<string, unknown> {
  if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flat(v, out, `${at}.${k}`)
  else out[at] = value
  return out
}
