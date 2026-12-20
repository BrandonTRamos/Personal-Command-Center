import { describe, expect, it } from 'vitest'
import type { WebPushDevice } from './deliver'
import { webPushSender, type PushSubscription } from './webPush'

const phone: WebPushDevice = {
  id: 'phone',
  kind: 'web',
  badge: 2,
  endpoint: 'https://push/phone',
  p256dh: 'key',
  auth: 'secret',
}
const message = {
  title: 'Out for delivery: Running shoes',
  body: 'Nike · Arriving today',
  url: '/?page=orders',
  tag: 'order:o1',
  badge: 2,
}

describe('webPushSender', () => {
  it('sends the title, body, tap address, tag and badge, expiring after 15 minutes', async () => {
    const calls: { subscription: PushSubscription; payload: string; options: { TTL: number } }[] = []
    const send = webPushSender(async (subscription, payload, options) => {
      calls.push({ subscription, payload, options })
    })
    expect(await send(phone, message)).toEqual({ ok: true })
    expect(calls).toHaveLength(1)
    expect(calls[0].subscription).toEqual({ endpoint: 'https://push/phone', keys: { p256dh: 'key', auth: 'secret' } })
    expect(JSON.parse(calls[0].payload)).toEqual({
      title: 'Out for delivery: Running shoes',
      body: 'Nike · Arriving today',
      url: '/?page=orders',
      tag: 'order:o1',
      badge: 2,
    })
    expect(calls[0].options).toEqual({ TTL: 900 })
  })

  it('says the address is gone when the push service answers 404 or 410', async () => {
    for (const statusCode of [404, 410]) {
      const send = webPushSender(() => Promise.reject({ statusCode, body: 'expired' }))
      expect(await send(phone, message)).toEqual({ ok: false, gone: true, reason: `${statusCode} expired` })
    }
  })

  it('keeps the address on any other failure', async () => {
    const send = webPushSender(() => Promise.reject({ statusCode: 500, body: 'Server error' }))
    expect(await send(phone, message)).toEqual({ ok: false, gone: false, reason: '500 Server error' })
  })

  it('words a failure with no status by its message, never as [object Object]', async () => {
    const reasonFor = async (thrown: unknown) => {
      const result = await webPushSender(() => Promise.reject(thrown))(phone, message)
      return result.ok ? null : result.reason
    }
    expect(await reasonFor(new Error('socket hang up'))).toBe('socket hang up')
    expect(await reasonFor('timed out')).toBe('timed out')
    expect(await reasonFor({ code: 'ECONNRESET', endpoint: phone.endpoint, keys: { auth: phone.auth } })).toBe(
      'unknown error',
    )
    expect(await reasonFor(undefined)).toBe('unknown error')
  })

  it("never puts the device's push address or keys in the reason", async () => {
    const thrown = [
      new Error(`Request to https://push/phone failed (key ${phone.p256dh}, auth ${phone.auth})`),
      { statusCode: 400, body: `Bad subscription https://push/phone` },
    ]
    for (const e of thrown) {
      const result = await webPushSender(() => Promise.reject(e))(phone, message)
      expect(result.ok).toBe(false)
      const reason = result.ok ? '' : result.reason
      for (const secret of [phone.endpoint, 'key ' + phone.p256dh, phone.auth]) expect(reason).not.toContain(secret)
      expect(reason).toContain('[hidden]')
    }
  })
})
