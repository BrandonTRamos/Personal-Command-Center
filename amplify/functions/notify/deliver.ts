import type { Note } from './plan'

export type Message = Pick<Note, 'title' | 'body' | 'url' | 'tag'> & { badge: number }
export type WebPushDevice = { id: string; kind: 'web'; badge: number; endpoint: string; p256dh: string; auth: string }
export type AppleDevice = { id: string; kind: 'apple'; badge: number; address: string }
export type Device = WebPushDevice | AppleDevice
export type DeviceRecord = {
  id: string
  kind?: 'web' | 'apple' | null
  endpoint: string
  p256dh?: string | null
  auth?: string | null
}
export type SendResult = { ok: true } | { ok: false; gone: boolean; reason: string }
export type Sender<D extends Device> = (device: D, message: Message) => Promise<SendResult>
export type Senders = { [K in Device['kind']]?: Sender<Extract<Device, { kind: K }>> }

export type DeliveryInput = {
  notes: Note[]
  devices: Device[]
  senders: Senders
  markSent: (note: Note) => Promise<void>
  forget: (device: Device) => Promise<void>
  report: (device: Device, reason: string) => void
  skip?: (kind: Device['kind'], count: number) => void
}

export function deviceFromRecord(record: DeviceRecord, badge: number): Device | null {
  if (!record.endpoint) return null
  if (record.kind === 'apple') return { id: record.id, kind: 'apple', badge, address: record.endpoint }
  if (!record.p256dh || !record.auth) return null
  return { id: record.id, kind: 'web', badge, endpoint: record.endpoint, p256dh: record.p256dh, auth: record.auth }
}

export function partitionDevices<T extends { kind: Device['kind'] }>(
  devices: readonly T[],
  senders: Senders,
): { deliverable: T[]; skipped: Map<Device['kind'], number> } {
  const deliverable: T[] = []
  const skipped = new Map<Device['kind'], number>()
  for (const device of devices) {
    if (senders[device.kind]) deliverable.push(device)
    else skipped.set(device.kind, (skipped.get(device.kind) ?? 0) + 1)
  }
  return { deliverable, skipped }
}

export async function deliver(input: DeliveryInput): Promise<{ sent: number }> {
  const { notes, senders } = input
  const { deliverable, skipped } = partitionDevices(input.devices, senders)
  let devices = deliverable
  for (const [kind, count] of skipped) input.skip?.(kind, count)
  let sent = 0
  for (const note of notes) {
    const { key: _key, ...shown } = note
    const gone = new Set<string>()
    const results = await Promise.all(
      devices.map(async (d): Promise<boolean> => {
        const msg: Message = { ...shown, badge: d.badge }
        const send = d.kind === 'web' ? senders.web!(d, msg) : senders.apple!(d, msg)
        const result: SendResult = await send.catch((err: unknown) => ({ ok: false, gone: false, reason: String(err) }))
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
    devices = devices.filter((d) => !gone.has(d.id))
    if (results.some(Boolean)) {
      await input.markSent(note)
      sent++
    }
  }
  return { sent }
}
