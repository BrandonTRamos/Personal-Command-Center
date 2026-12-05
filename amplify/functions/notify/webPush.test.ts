import { describe, expect, it } from 'vitest'
import type { WebPushDevice } from './deliver'
import { webPushSender, type PushSubscription } from './webPush'

const phone: WebPushDevice = { id: 'phone', kind: 'web', badge: 2, endpoint: 'https://push/phone', p256dh: 'key', auth: 'secret' }
const message = { title: 'Out for delivery: Running shoes', body: 'Nike · Arriving today', url: '/?page=orders', tag: 'order:o1', badge: 2 }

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
})
