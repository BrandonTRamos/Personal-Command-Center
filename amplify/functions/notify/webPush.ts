/**
 * The web push sender that delivery is handed. Handed `web-push`'s `sendNotification` in turn, so it has no import of
 * its own and what it sends is tested.
 */
import type { Sender, WebPushDevice } from './deliver'

export type PushSubscription = { endpoint: string; keys: { p256dh: string; auth: string } }
export type SendNotification = (subscription: PushSubscription, payload: string, options: { TTL: number }) => Promise<unknown>

/** An undelivered notification expires after 15 minutes. */
export const PUSH_TTL_SECONDS = 15 * 60

export function webPushSender(sendNotification: SendNotification): Sender<WebPushDevice> {
  return async (device, { title, body, url, tag, badge }) => {
    const subscription = { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }
    const payload = JSON.stringify({ title, body, url, tag, badge })
    try {
      await sendNotification(subscription, payload, { TTL: PUSH_TTL_SECONDS })
      return { ok: true }
    } catch (e) {
      const err = (e ?? {}) as { statusCode?: number; body?: string }
      // 404/410: the browser dropped this subscription (app removed, permission revoked).
      const gone = err.statusCode === 404 || err.statusCode === 410
      return { ok: false, gone, reason: err.statusCode ? `${err.statusCode} ${err.body ?? ''}`.trim() : String(e) }
    }
  }
}
