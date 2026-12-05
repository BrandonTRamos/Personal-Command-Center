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
      const err = (e ?? {}) as { statusCode?: number }
      // 404/410: the browser dropped this subscription (app removed, permission revoked).
      const gone = err.statusCode === 404 || err.statusCode === 410
      return { ok: false, gone, reason: failureReason(e, device) }
    }
  }
}

/**
 * A failure in words for the log: the status and the push service's answer, else the error's message. Never the
 * device's push address or keys: they're blanked wherever they turn up, and an error object is never written out whole.
 */
export function failureReason(e: unknown, device: WebPushDevice): string {
  const err = (e ?? {}) as { statusCode?: unknown; body?: unknown; message?: unknown }
  const text =
    typeof err.statusCode === 'number'
      ? `${err.statusCode} ${typeof err.body === 'string' ? err.body : ''}`.trim()
      : typeof e === 'string'
        ? e
        : typeof err.message === 'string' && err.message
          ? err.message
          : 'unknown error'
  return [device.endpoint, device.p256dh, device.auth]
    .filter((secret) => secret.length > 0)
    .reduce((t, secret) => t.split(secret).join('[hidden]'), text)
}
