import { describe, expect, it } from 'vitest'
import { deliver, type Device, type Message, type SendResult } from './deliver'
import type { Note } from './plan'

const note = (key: string): Note => ({ key, title: `Title ${key}`, body: `Body ${key}`, url: `/?note=${key}`, tag: `note:${key}` })
const device = (id: string, badge = 0): Device => ({ id, kind: 'web', badge, endpoint: `https://push/${id}`, p256dh: 'p', auth: 'a' })

/** A stand-in web push sender: records what each device was sent, and answers with `result` for that device. */
function standIn(result: (device: Device) => SendResult = () => ({ ok: true })) {
  const got: { device: string; message: Message }[] = []
  const send = async (d: Device, message: Message) => {
    got.push({ device: d.id, message })
    return result(d)
  }
  return { got, send }
}

/** Runs delivery with stand-ins for the log, forgetting a device and reporting a failure. */
async function run(notes: Note[], devices: Device[], send: (d: Device, m: Message) => Promise<SendResult>) {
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
    forget: async (d) => {
      forgotten.push(d.id)
    },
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

  it("gives each device its own badge count", async () => {
    const { got, send } = standIn()
    await run([note('a')], [device('phone', 3), device('laptop', 0)], send)
    expect(Object.fromEntries(got.map((g) => [g.device, g.message.badge]))).toEqual({ phone: 3, laptop: 0 })
  })

  it('still delivers to the others, and logs the notification, when one device fails', async () => {
    const { got, send } = standIn((d) => (d.id === 'old' ? { ok: false, gone: false, reason: '500 Server error' } : { ok: true }))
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
    const { got, send } = standIn((d) => (d.id === 'removed' ? { ok: false, gone: true, reason: '410 Gone' } : { ok: true }))
    const { logged, forgotten, failures } = await run([note('a'), note('b')], [device('removed'), device('phone')], send)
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
    const logged: string[] = []
    const failures: string[] = []
    const outcome = await deliver({
      notes: [note('a')],
      devices: [device('broken'), device('removed'), device('phone')],
      senders: { web: send },
      markSent: async (n) => {
        logged.push(n.key)
      },
      forget: async () => {
        throw new Error('delete refused')
      },
      report: (d, reason) => failures.push(`${d.id}: ${reason}`),
    })
    expect(outcome).toEqual({ sent: 1 })
    expect(logged).toEqual(['a'])
    expect(failures.sort()).toEqual(['broken: Error: socket hang up', "removed: couldn't forget it: Error: delete refused"])
  })

  it('sends and logs nothing with no devices', async () => {
    const { got, send } = standIn()
    const { outcome, logged } = await run([note('a')], [], send)
    expect(got).toEqual([])
    expect(logged).toEqual([])
    expect(outcome).toEqual({ sent: 0 })
  })
})
