/**
 * Delivery: sends the planned notifications to the devices, through a sender for each kind of device, and decides
 * what counts as sent and which devices are forgotten. No AWS or web push imports: the notify function hands it the
 * real senders, the log and the way to forget a device; tests hand it stand-ins.
 */
import type { Note } from './plan'

/** What one device is sent for one notification: what the note shows, plus that device's own badge count. */
export type Message = Pick<Note, 'title' | 'body' | 'url' | 'tag'> & { badge: number }

/** A browser registered for web push. `badge` is its icon badge count for this run. */
export type WebPushDevice = { id: string; kind: 'web'; badge: number; endpoint: string; p256dh: string; auth: string }

/** Every kind of device. A new kind (an Apple device, ticket 07) joins this union and gets its own sender. */
export type Device = WebPushDevice

/**
 * How one send went: delivered, the push service says the address is gone for good (the device is forgotten), or
 * another failure (logged, the device kept).
 */
export type SendResult = { ok: true } | { ok: false; gone: boolean; reason: string }

export type Sender<D extends Device> = (device: D, message: Message) => Promise<SendResult>

/** One sender per kind of device. */
export type Senders = { [K in Device['kind']]: Sender<Extract<Device, { kind: K }>> }

export type DeliveryInput = {
  notes: Note[]
  devices: Device[]
  senders: Senders
  /** Records a notification as sent so later runs don't send it again (the NotificationLog). */
  markSent: (note: Note) => Promise<void>
  /** Forgets a device whose address is gone. */
  forget: (device: Device) => Promise<void>
  /** Logs a failure that keeps the device. */
  report: (device: Device, reason: string) => void
}

export async function deliver(input: DeliveryInput): Promise<{ sent: number }> {
  const { notes, senders } = input
  let devices = input.devices
  let sent = 0
  for (const note of notes) {
    // The log key is ours, not the device's.
    const { key: _key, ...shown } = note
    const gone = new Set<string>()
    const results = await Promise.all(
      devices.map(async (d): Promise<boolean> => {
        const message: Message = { ...shown, badge: d.badge }
        const result: SendResult = await senders[d.kind](d, message).catch((err: unknown) => ({ ok: false, gone: false, reason: String(err) }))
        if (result.ok) return true
        if (!result.gone) {
          input.report(d, result.reason)
          return false
        }
        gone.add(d.id)
        await input.forget(d).catch((err: unknown) => input.report(d, `couldn't forget it: ${String(err)}`))
        return false
      }),
    )
    // A forgotten device is sent nothing more this run.
    devices = devices.filter((d) => !gone.has(d.id))
    // Sent only when at least one device got it; otherwise the next run tries again.
    if (results.some(Boolean)) {
      await input.markSent(note)
      sent++
    }
  }
  return { sent }
}
