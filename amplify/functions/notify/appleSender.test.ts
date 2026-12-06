import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { targetIn } from '../../../src/lib/openFromNotification'
import { APPLE_HOSTS, APPLE_TAG_BYTES, appleTag } from './apple'
import type { AppleCall } from './appleHttp'
import { appleConfig, appleSender, createTokenCache, TOKEN_TTL_MS } from './appleSender'
import { deliver, type AppleDevice, type WebPushDevice } from './deliver'
import { DEFAULT_SETTINGS, plan } from './plan'
import { webPushSender, type PushSubscription } from './webPush'

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const { privateKey: rsaKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const rsaPem = rsaKey.export({ type: 'pkcs8', format: 'pem' }).toString()

const baseEnv = {
  key: pem,
  keyId: 'KEYID56789',
  teamId: 'TEAMID1234',
  topic: 'com.brandontramos.commandcenter',
}

const iphone: AppleDevice = { id: 'iphone-1', kind: 'apple', badge: 4, address: 'a1b2c3d4'.repeat(8) }
const browser: WebPushDevice = { id: 'web-1', kind: 'web', badge: 1, endpoint: 'https://push.example/web-1', p256dh: 'p256', auth: 'auth' }
const sampleMessage = {
  title: 'Out for delivery: Running shoes',
  body: 'Nike · Arriving today',
  url: 'https://main.d2bie18ezxg8tg.amplifyapp.com/?page=orders',
  tag: 'order:o1',
  badge: 4,
}

describe('appleConfig', () => {
  it('accepts multiline PEM, escaped \\n PEM, space-flattened PEM and base64-encoded .p8', () => {
    expect(appleConfig(baseEnv)).toMatchObject({ keyId: 'KEYID56789', teamId: 'TEAMID1234', topic: 'com.brandontramos.commandcenter' })

    const escaped = pem.replace(/\n/g, '\\n')
    expect(appleConfig({ ...baseEnv, key: escaped })).not.toBeNull()

    const flattened = pem.trim().replace(/\s+/g, ' ')
    expect(appleConfig({ ...baseEnv, key: flattened })).not.toBeNull()

    const base64 = Buffer.from(pem, 'utf8').toString('base64')
    expect(appleConfig({ ...baseEnv, key: base64 })).not.toBeNull()
  })

  it('treats unset values, Amplify placeholder text, bad IDs and non-EC keys as unconfigured', () => {
    expect(appleConfig({ ...baseEnv, key: undefined })).toBeNull()
    expect(appleConfig({ ...baseEnv, key: '' })).toBeNull()
    expect(appleConfig({ ...baseEnv, key: '<amplify-secret-placeholder>' })).toBeNull()
    expect(appleConfig({ ...baseEnv, key: 'Secret APPLE_PUSH_KEY is not set' })).toBeNull()
    expect(appleConfig({ ...baseEnv, key: rsaPem })).toBeNull()
    expect(appleConfig({ ...baseEnv, keyId: '<amplify-secret>' })).toBeNull()
    expect(appleConfig({ ...baseEnv, keyId: 'short' })).toBeNull()
    expect(appleConfig({ ...baseEnv, teamId: 'not-a-team-id' })).toBeNull()
    expect(appleConfig({ ...baseEnv, topic: '' })).toBeNull()
  })
})

describe('appleSender', () => {
  it('sends to Apple production with a valid ES256 provider token, headers and relative tap URL', async () => {
    const config = appleConfig(baseEnv)!
    const now = new Date('2026-12-05T12:00:00Z')
    const calls: AppleCall[] = []
    const send = appleSender(
      config,
      async (call) => {
        calls.push(call)
        return { status: 200, body: '' }
      },
      { now: () => now },
    )

    expect(await send(iphone, sampleMessage)).toEqual({ ok: true })
    expect(calls).toHaveLength(1)
    expect(calls[0].host).toBe(APPLE_HOSTS.production)
    expect(calls[0].path).toBe(`/3/device/${iphone.address}`)
    expect(JSON.parse(calls[0].payload)).toEqual({
      aps: { alert: { title: sampleMessage.title, body: sampleMessage.body }, badge: 4, sound: 'default' },
      url: '/?page=orders',
    })
    expect(calls[0].headers['apns-topic']).toBe('com.brandontramos.commandcenter')
    expect(calls[0].headers['apns-collapse-id']).toBe('order:o1')
    expect(calls[0].headers['apns-expiration']).toBe(String(Math.floor(now.getTime() / 1000) + 900))

    const [header, claims, sig] = calls[0].token.split('.')
    expect(verify('sha256', Buffer.from(`${header}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url'))).toBe(
      true,
    )
  })

  it('reuses the provider token across calls and warm runs within its lifetime, then refreshes it', async () => {
    const config = appleConfig(baseEnv)!
    const cache = createTokenCache()
    let current = new Date('2026-12-05T12:00:00Z')
    const tokens: string[] = []
    const post = async (call: AppleCall) => {
      tokens.push(call.token)
      return { status: 200, body: '' }
    }

    const firstRun = appleSender(config, post, { now: () => current, cache })
    await firstRun(iphone, sampleMessage)
    current = new Date(current.getTime() + 5 * 60_000)
    await firstRun(iphone, sampleMessage)

    // Next warm Lambda invocation sharing the cache still reuses the token.
    const secondRun = appleSender(config, post, { now: () => current, cache })
    current = new Date(current.getTime() + 10 * 60_000)
    await secondRun(iphone, sampleMessage)
    expect(tokens[1]).toBe(tokens[0])
    expect(tokens[2]).toBe(tokens[0])

    // Past TOKEN_TTL_MS, a fresh token is minted.
    current = new Date(current.getTime() + TOKEN_TTL_MS)
    await secondRun(iphone, sampleMessage)
    expect(tokens[3]).not.toBe(tokens[0])
  })

  it('clears the cached token if Apple refuses it as expired or invalid', async () => {
    const config = appleConfig(baseEnv)!
    const cache = createTokenCache()
    let current = new Date('2026-12-05T12:00:00Z')
    const tokens: string[] = []
    let failNext = true
    const send = appleSender(
      config,
      async (call) => {
        tokens.push(call.token)
        if (failNext) {
          failNext = false
          return { status: 403, body: JSON.stringify({ reason: 'ExpiredProviderToken' }) }
        }
        return { status: 200, body: '' }
      },
      { now: () => current, cache },
    )

    expect(await send(iphone, sampleMessage)).toEqual({ ok: false, gone: false, reason: '403 ExpiredProviderToken' })
    current = new Date(current.getTime() + 1000)
    expect(await send(iphone, sampleMessage)).toEqual({ ok: true })
    expect(tokens[1]).not.toBe(tokens[0])
  })

  it('maps Apple answers: 410 is gone, 400 address-refused and 403/5xx keep the device', async () => {
    const config = appleConfig(baseEnv)!
    const answerFor = (status: number, body: string) =>
      appleSender(config, async () => ({ status, body }))(iphone, sampleMessage)

    expect(await answerFor(410, JSON.stringify({ reason: 'Unregistered' }))).toEqual({
      ok: false,
      gone: true,
      reason: '410 Unregistered',
    })
    expect(await answerFor(400, JSON.stringify({ reason: 'BadDeviceToken' }))).toEqual({
      ok: false,
      gone: false,
      reason: '400 BadDeviceToken',
    })
    expect(await answerFor(400, JSON.stringify({ reason: 'DeviceTokenNotForTopic' }))).toEqual({
      ok: false,
      gone: false,
      reason: '400 DeviceTokenNotForTopic',
    })
    expect(await answerFor(503, JSON.stringify({ reason: 'ServiceUnavailable' }))).toEqual({
      ok: false,
      gone: false,
      reason: '503 ServiceUnavailable',
    })
  })

  it('never leaks key, provider token, IDs or push address when a request fails or address is invalid', async () => {
    const config = appleConfig(baseEnv)!
    let minted = ''
    const send = appleSender(config, async (call) => {
      minted = call.token
      throw new Error(`failed ${iphone.address} bearer ${call.token} key ${config.keyId} team ${config.teamId}`)
    })
    const result = await send(iphone, sampleMessage)
    expect(result.ok).toBe(false)
    const reason = result.ok ? '' : result.reason
    for (const secret of [iphone.address, minted, config.key, config.keyId, config.teamId]) expect(reason).not.toContain(secret)
    expect(reason).toContain('[hidden]')

    const badDevice: AppleDevice = { id: 'bad', kind: 'apple', badge: 0, address: 'not-a-valid-hex-token-secret' }
    const badResult = await appleSender(config, async () => ({ status: 200, body: '' }))(badDevice, sampleMessage)
    expect(badResult.ok).toBe(false)
    expect(badResult.ok ? '' : badResult.reason).not.toContain(badDevice.address)
  })
})

describe('every notification kind: Apple push vs web push', () => {
  it('sends the same title, body, tap target, tag and 15-minute expiry to Apple as to web push for all 10 kinds', async () => {
    const appUrl = 'https://main.d2bie18ezxg8tg.amplifyapp.com'
    // Mon, Dec 7 2026, 7:30 AM EST (12:30:00Z)
    const now = new Date('2026-12-07T12:30:00Z')
    const longEventId =
      'outlook:040000008200E00074C5B7101A82E00800000000D0F3A1B2C3D4E5F6000000000000000010000000A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6'
    const longBranch = 't3/a-rather-long-branch-name-for-a-feature-under-way-testing-collapse-id'

    const notes = plan({
      now,
      timeZone: 'America/New_York',
      settings: { ...DEFAULT_SETTINGS, briefTime: '07:30', briefingsEnabled: true },
      appUrl,
      sent: new Set(),
      brief: { count: 2, first: 'Reply to electrician' },
      tasksDueToday: 3,
      events: [
        { id: longEventId, title: 'Dentist', location: 'Main St', allDay: false, startsAt: '2026-12-07T12:40:00Z' },
        { id: 'bday', title: "Mom's birthday", allDay: true, startsAt: '2026-12-07', calendar: 'Birthdays' },
      ],
      briefings: [{ id: 'brief-1', title: 'Weekly Digest', source: 'Grokbot', publishedAt: '2026-12-07T12:20:00Z' }],
      tasks: [
        { id: 't-rem', title: 'Take meds', due: '2026-12-07', dueTime: '08:00', remindBefore: 30 },
        { id: 't-wait', title: 'Roof quote', waitingSince: '2026-12-05T14:00:00Z', waitingOn: 'Acme', followUp: '2026-12-07' },
        {
          id: 't-house',
          title: 'Clean the gutters',
          due: '2026-12-10',
          dueTime: '09:00',
          maintenanceId: 'job-gutters',
          done: false,
          bookingState: 'booked',
          bookingVendorId: 'v1',
          bookingBy: 'House agent',
          bookingAt: '2026-12-07T12:15:00Z',
        },
      ],
      vendors: [{ id: 'v1', name: 'Lawn Doctor' }],
      orders: [
        {
          id: 'ord-1',
          item: 'Running shoes',
          store: 'Nike',
          status: 'out_for_delivery',
          eta: '2026-12-07',
          statusAt: '2026-12-07T12:20:00Z',
          statusBy: 'Order agent',
          createdAt: '2026-12-05T12:00:00Z',
        },
      ],
      apps: [
        {
          id: 'd2bie18ezxg8tg',
          name: 'Command Center',
          region: 'us-east-1',
          defaultDomain: 'd2bie18ezxg8tg.amplifyapp.com',
          repository: null,
          productionBranch: 'main',
          jobs: [],
          branches: [
            {
              name: longBranch,
              stage: null,
              latest: {
                id: '58',
                status: 'FAILED',
                startedAt: '2026-12-07T12:10:00Z',
                endedAt: '2026-12-07T12:15:00Z',
                commitId: 'abc1234',
                commitMessage: 'WIP',
                jobType: 'RELEASE',
              },
            },
          ],
        },
      ],
      research: {
        findings: [
          {
            id: 'note-1',
            title: 'Water softener',
            text: 'Compare brands',
            findings: 'Fleck 5600SXT is reliable.',
            researchSource: 'Research agent',
            researchedAt: '2026-12-07T12:22:00Z',
          },
        ],
        answers: [
          {
            id: 'fu-1',
            note: { id: 'note-2', title: 'Lawn care', text: 'When to aerate?' },
            answer: 'Early fall is best.',
            answeredBy: 'Research agent',
            answeredAt: '2026-12-07T12:25:00Z',
          },
        ],
      },
    })

    // All 10 notification kinds must be present.
    expect(notes.map((n) => n.key.split(':')[0]).sort()).toEqual([
      'answer',
      'booked',
      'brief',
      'briefing',
      'build',
      'event',
      'followup',
      'order',
      'research',
      'task',
    ])

    const webCalls: { subscription: PushSubscription; payload: Record<string, unknown>; options: { TTL: number } }[] = []
    const appleCalls: { headers: Record<string, string>; payload: { aps: { alert: { title: string; body: string }; badge: number; sound: string }; url: string } }[] = []

    const { sent } = await deliver({
      notes,
      devices: [browser, iphone],
      senders: {
        web: webPushSender(async (subscription, payload, options) => {
          webCalls.push({ subscription, payload: JSON.parse(payload), options })
        }),
        apple: appleSender(
          appleConfig(baseEnv)!,
          async (call) => {
            appleCalls.push({ headers: call.headers, payload: JSON.parse(call.payload) })
            return { status: 200, body: '' }
          },
          { now: () => now },
        ),
      },
      markSent: async () => {},
      forget: async () => {},
      report: (_d, reason) => {
        throw new Error(`unexpected failure: ${reason}`)
      },
    })

    expect(sent).toBe(10)
    expect(webCalls).toHaveLength(10)
    expect(appleCalls).toHaveLength(10)

    const nowSec = Math.floor(now.getTime() / 1000)
    for (let i = 0; i < 10; i++) {
      const w = webCalls[i]
      const a = appleCalls[i]
      expect(a.payload.aps.alert.title).toBe(w.payload.title)
      expect(a.payload.aps.alert.body).toBe(w.payload.body)
      expect(a.payload.aps.badge).toBe(iphone.badge)
      expect(w.payload.badge).toBe(browser.badge)
      expect(a.payload.aps.sound).toBe('default')

      // Push.swift only accepts paths starting with `/` and not `//`.
      expect(a.payload.url.startsWith('/') && !a.payload.url.startsWith('//')).toBe(true)
      expect(targetIn(a.payload.url, appUrl)).toEqual(targetIn(String(w.payload.url), appUrl))

      // Collapse ID matches appleTag and fits Apple's 64-byte limit.
      expect(a.headers['apns-collapse-id']).toBe(appleTag(String(w.payload.tag)))
      expect(Buffer.byteLength(a.headers['apns-collapse-id'])).toBeLessThanOrEqual(APPLE_TAG_BYTES)

      // Expiry matches web push's 15-minute TTL.
      expect(Number(a.headers['apns-expiration']) - nowSec).toBe(w.options.TTL)
    }
  })
})
