import { describe, expect, it } from 'vitest'
import {
  deliver,
  deviceFromRecord,
  type AppleDevice,
  type Device,
  type Message,
  type SendResult,
  type Senders,
  type WebPushDevice,
} from './deliver'
import type { Note } from './plan'

const note = (key: string): Note => ({
  key,
  title: `Title ${key}`,
  body: `Body ${key}`,
  url: `/?note=${key}`,
  tag: `note:${key}`,
})
const device = (id: string, badge = 0): WebPushDevice => ({
  id,
  kind: 'web',
  badge,
  endpoint: `https://push/${id}`,
  p256dh: 'p',
  auth: 'a',
})
const iphone = (id: string, badge = 0): AppleDevice => ({
  id,
  kind: 'apple',
  badge,
  address: id.replace(/[^0-9a-f]/gi, '').padEnd(64, 'a'),
})

/** A stand-in web push sender: records what each device was sent, and answers with `result` for that device. */
function standIn(result: (device: Device) => SendResult = () => ({ ok: true })) {
  const got: { device: string; message: Message }[] = []
  const send = async (d: Device, message: Message) => {
    got.push({ device: d.id, message })
    return result(d)
  }
  return { got, send }
}

/**
 * Runs delivery with stand-ins for the log, forgetting a device and reporting a failure. `forget` replaces the
 * stand-in that records forgotten devices.
 */
async function run(
  notes: Note[],
  devices: Device[],
  send: (d: Device, m: Message) => Promise<SendResult>,
  forget?: (d: Device) => Promise<void>,
) {
  const logged: string[] = []
  const forgotten: string[] = []
  const failures: string[] = []
  const outcome = await deliver({
    notes,
    devices,
    senders: { web: send },
    markSent: async (n) => {
      logged.push(n.key)
    },
    forget:
      forget ??
      (async (d) => {
        forgotten.push(d.id)
      }),
    report: (d, reason) => failures.push(`${d.id}: ${reason}`),
  })
  return { outcome, logged, forgotten, failures }
}

describe('deliver', () => {
  it('sends every planned notification to every device', async () => {
    const { got, send } = standIn()
    const { outcome, logged } = await run([note('a'), note('b')], [device('phone'), device('laptop')], send)
    expect(got.map((g) => `${g.device} ${g.message.title}`).sort()).toEqual([
      'laptop Title a',
      'laptop Title b',
      'phone Title a',
      'phone Title b',
    ])
    expect(got[0].message).toEqual({ title: 'Title a', body: 'Body a', url: '/?note=a', tag: 'note:a', badge: 0 })
    expect(logged).toEqual(['a', 'b'])
    expect(outcome).toEqual({ sent: 2 })
  })

  it('gives each device its own badge count', async () => {
    const { got, send } = standIn()
    await run([note('a')], [device('phone', 3), device('laptop', 0)], send)
    expect(Object.fromEntries(got.map((g) => [g.device, g.message.badge]))).toEqual({ phone: 3, laptop: 0 })
  })

  it('still delivers to the others, and logs the notification, when one device fails', async () => {
    const { got, send } = standIn((d) =>
      d.id === 'old' ? { ok: false, gone: false, reason: '500 Server error' } : { ok: true },
    )
    const { outcome, logged, forgotten, failures } = await run([note('a')], [device('old'), device('phone')], send)
    expect(got.map((g) => g.device).sort()).toEqual(['old', 'phone'])
    expect(logged).toEqual(['a'])
    expect(outcome).toEqual({ sent: 1 })
    expect(forgotten).toEqual([])
    expect(failures).toEqual(['old: 500 Server error'])
  })

  it("doesn't log a notification no device got, so the next run tries again", async () => {
    const { send } = standIn(() => ({ ok: false, gone: false, reason: '503' }))
    const { outcome, logged, forgotten } = await run([note('a')], [device('phone'), device('laptop')], send)
    expect(logged).toEqual([])
    expect(outcome).toEqual({ sent: 0 })
    expect(forgotten).toEqual([])
  })

  it('forgets a device whose address is gone, and sends it nothing more', async () => {
    const { got, send } = standIn((d) =>
      d.id === 'removed' ? { ok: false, gone: true, reason: '410 Gone' } : { ok: true },
    )
    const { logged, forgotten, failures } = await run(
      [note('a'), note('b')],
      [device('removed'), device('phone')],
      send,
    )
    expect(forgotten).toEqual(['removed'])
    expect(failures).toEqual([])
    expect(got.filter((g) => g.device === 'removed').map((g) => g.message.title)).toEqual(['Title a'])
    expect(logged).toEqual(['a', 'b'])
  })

  it('keeps going when a sender throws or forgetting a device fails', async () => {
    const send = async (d: Device): Promise<SendResult> => {
      if (d.id === 'broken') throw new Error('socket hang up')
      if (d.id === 'removed') return { ok: false, gone: true, reason: '404' }
      return { ok: true }
    }
    const { outcome, logged, failures } = await run(
      [note('a')],
      [device('broken'), device('removed'), device('phone')],
      send,
      async () => {
        throw new Error('delete refused')
      },
    )
    expect(outcome).toEqual({ sent: 1 })
    expect(logged).toEqual(['a'])
    expect(failures.sort()).toEqual([
      'broken: Error: socket hang up',
      "removed: couldn't forget it: Error: delete refused",
    ])
  })

  it('sends and logs nothing with no devices', async () => {
    const { got, send } = standIn()
    const { outcome, logged } = await run([note('a')], [], send)
    expect(got).toEqual([])
    expect(logged).toEqual([])
    expect(outcome).toEqual({ sent: 0 })
  })
})

async function runBoth(notes: Note[], devices: Device[], senders: Senders) {
  const logged: string[] = []
  const forgotten: string[] = []
  const failures: string[] = []
  const skipped: string[] = []
  const outcome = await deliver({
    notes,
    devices,
    senders,
    markSent: async (n) => void logged.push(n.key),
    forget: async (d) => void forgotten.push(d.id),
    report: (d, reason) => failures.push(`${d.id}: ${reason}`),
    skip: (kind, count) => skipped.push(`${kind}:${count}`),
  })
  return { outcome, logged, forgotten, failures, skipped }
}

describe('deliver across web and Apple devices', () => {
  it('sends each device through its own kind of sender, with its own badge', async () => {
    const web = standIn()
    const apple = standIn()
    const { outcome, logged } = await runBoth([note('a')], [device('laptop', 1), iphone('phone', 4)], {
      web: web.send,
      apple: apple.send,
    })
    expect(web.got).toEqual([
      { device: 'laptop', message: { title: 'Title a', body: 'Body a', url: '/?note=a', tag: 'note:a', badge: 1 } },
    ])
    expect(apple.got).toEqual([
      { device: 'phone', message: { title: 'Title a', body: 'Body a', url: '/?note=a', tag: 'note:a', badge: 4 } },
    ])
    expect(outcome).toEqual({ sent: 1 })
    expect(logged).toEqual(['a'])
  })

  it('counts as sent when either kind delivered, and one kind failing leaves the other delivered', async () => {
    const webFail = standIn(() => ({ ok: false, gone: false, reason: '503 Web push down' }))
    const appleOk = standIn()
    const first = await runBoth([note('a')], [device('laptop'), iphone('phone')], {
      web: webFail.send,
      apple: appleOk.send,
    })
    expect(first.outcome).toEqual({ sent: 1 })
    expect(first.logged).toEqual(['a'])
    expect(first.failures).toEqual(['laptop: 503 Web push down'])
    expect(appleOk.got.map((g) => g.device)).toEqual(['phone'])

    const webOk = standIn()
    const appleFail = standIn(() => ({ ok: false, gone: false, reason: '503 ServiceUnavailable' }))
    const second = await runBoth([note('b')], [device('laptop'), iphone('phone')], {
      web: webOk.send,
      apple: appleFail.send,
    })
    expect(second.outcome).toEqual({ sent: 1 })
    expect(second.logged).toEqual(['b'])
    expect(second.failures).toEqual(['phone: 503 ServiceUnavailable'])
    expect(webOk.got.map((g) => g.device)).toEqual(['laptop'])
  })

  it('forgets an Apple device whose address is gone, and sends it nothing more', async () => {
    const web = standIn()
    const apple = standIn((d) =>
      d.id === 'old-phone' ? { ok: false, gone: true, reason: '410 Unregistered' } : { ok: true },
    )
    const { outcome, logged, forgotten, failures } = await runBoth(
      [note('a'), note('b')],
      [device('laptop'), iphone('old-phone'), iphone('new-phone')],
      { web: web.send, apple: apple.send },
    )
    expect(outcome).toEqual({ sent: 2 })
    expect(logged).toEqual(['a', 'b'])
    expect(forgotten).toEqual(['old-phone'])
    expect(failures).toEqual([])
    expect(apple.got.filter((g) => g.device === 'old-phone')).toHaveLength(1)
    expect(apple.got.filter((g) => g.device === 'new-phone')).toHaveLength(2)
  })

  it('skips Apple devices only, reported once per run, when no Apple sender is configured', async () => {
    const web = standIn()
    const { outcome, logged, forgotten, failures, skipped } = await runBoth(
      [note('a'), note('b')],
      [device('laptop'), iphone('phone-1'), iphone('phone-2')],
      { web: web.send },
    )
    expect(outcome).toEqual({ sent: 2 })
    expect(logged).toEqual(['a', 'b'])
    expect(web.got.map((g) => g.device)).toEqual(['laptop', 'laptop'])
    expect(forgotten).toEqual([])
    expect(failures).toEqual([])
    expect(skipped).toEqual(['apple:2'])
  })

  it('delivers to iPhone-app devices alone, with no browser devices or web sender', async () => {
    const apple = standIn()
    const { outcome, logged, skipped } = await runBoth([note('a')], [iphone('phone', 2)], { apple: apple.send })
    expect(outcome).toEqual({ sent: 1 })
    expect(logged).toEqual(['a'])
    expect(apple.got).toEqual([
      { device: 'phone', message: { title: 'Title a', body: 'Body a', url: '/?note=a', tag: 'note:a', badge: 2 } },
    ])
    expect(skipped).toEqual([])
  })
})

describe('deviceFromRecord', () => {
  it('reads records with no kind, as the Web app saves them, as web push devices', () => {
    expect(deviceFromRecord({ id: 'old', endpoint: 'https://push/1', p256dh: 'p', auth: 'a' }, 3)).toEqual({
      id: 'old',
      kind: 'web',
      badge: 3,
      endpoint: 'https://push/1',
      p256dh: 'p',
      auth: 'a',
    })
  })

  it('reads explicit web and Apple records', () => {
    expect(deviceFromRecord({ id: 'w', kind: 'web', endpoint: 'https://push/2', p256dh: 'p2', auth: 'a2' }, 0)).toEqual(
      {
        id: 'w',
        kind: 'web',
        badge: 0,
        endpoint: 'https://push/2',
        p256dh: 'p2',
        auth: 'a2',
      },
    )
    expect(
      deviceFromRecord({ id: 'a', kind: 'apple', endpoint: 'ab'.repeat(32), p256dh: null, auth: null }, 5),
    ).toEqual({
      id: 'a',
      kind: 'apple',
      badge: 5,
      address: 'ab'.repeat(32),
    })
  })

  it('ignores incomplete records', () => {
    expect(
      deviceFromRecord({ id: 'bad-web', kind: 'web', endpoint: 'https://push/3', p256dh: null, auth: 'a' }, 0),
    ).toBeNull()
    expect(deviceFromRecord({ id: 'bad-apple', kind: 'apple', endpoint: '', p256dh: null, auth: null }, 0)).toBeNull()
  })
})
