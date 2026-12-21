import type { Order, OrderStatus } from '../data/types'
import { dayLabel } from './briefings'
import { clockTime, toISODate } from './dates'
import { messageLabel } from './messageLabel'

export const ORDER_STATUSES: readonly { id: OrderStatus; label: string; open: boolean }[] = [
  { id: 'ordered', label: 'Ordered', open: true },
  { id: 'shipped', label: 'Shipped', open: true },
  { id: 'out_for_delivery', label: 'Out for delivery', open: true },
  { id: 'delayed', label: 'Delayed', open: true },
  { id: 'arrived', label: 'Arrived', open: false },
  { id: 'returned', label: 'Returned', open: false },
  { id: 'cancelled', label: 'Cancelled', open: false },
]
const OPEN_ORDER: readonly OrderStatus[] = ['out_for_delivery', 'delayed', 'shipped', 'ordered']

export function deliveryProgress(status: OrderStatus) {
  const stages: OrderStatus[] =
    status === 'returned' || status === 'cancelled'
      ? ['ordered', status]
      : ['ordered', status === 'delayed' ? 'delayed' : 'shipped', 'out_for_delivery', 'arrived']
  return { stages, current: stages.indexOf(status) }
}

export const ORDER_ITEM_MAX = 200
export const ORDER_STORE_MAX = 100
export const ORDER_CARRIER_MAX = 50
export const ORDER_TRACKING_MAX = 100
export const ORDER_NUMBER_MAX = 100
export const ORDER_URL_MAX = 2000
export const ORDER_NOTES_MAX = 2000

export type OrderFields = Pick<
  Order,
  | 'item'
  | 'store'
  | 'status'
  | 'eta'
  | 'etaLatest'
  | 'carrier'
  | 'tracking'
  | 'trackingUrl'
  | 'orderNumber'
  | 'orderUrl'
  | 'notes'
>
export type OrderInput = { [K in keyof OrderFields]?: unknown }

export const MCP_ORDER_NAMES: Record<keyof OrderFields, string> = {
  item: 'item',
  store: 'store',
  status: 'status',
  eta: 'eta',
  etaLatest: 'eta_latest',
  carrier: 'carrier',
  tracking: 'tracking_number',
  trackingUrl: 'tracking_url',
  orderNumber: 'order_number',
  orderUrl: 'order_url',
  notes: 'notes',
}
export const APP_ORDER_NAMES: Record<keyof OrderFields, string> = {
  item: 'Item',
  store: 'Store',
  status: 'Status',
  eta: 'Arrives',
  etaLatest: 'Latest',
  carrier: 'Carrier',
  tracking: 'Tracking number',
  trackingUrl: 'Tracking link',
  orderNumber: 'Order number',
  orderUrl: 'Order link',
  notes: 'Notes',
}

export const statusLabel = (status: OrderStatus) => ORDER_STATUSES.find((s) => s.id === status)?.label ?? status
export const isOpenStatus = (status: OrderStatus) => ORDER_STATUSES.some((s) => s.id === status && s.open)

const STATUS_ALIASES: Record<string, OrderStatus> = {
  placed: 'ordered',
  processing: 'ordered',
  preparing: 'ordered',
  in_transit: 'shipped',
  dispatched: 'shipped',
  on_the_way: 'shipped',
  out: 'out_for_delivery',
  outfordelivery: 'out_for_delivery',
  late: 'delayed',
  exception: 'delayed',
  delivered: 'arrived',
  received: 'arrived',
  canceled: 'cancelled',
  refunded: 'returned',
  return: 'returned',
}

export function cleanStatus(value: unknown): OrderStatus | null {
  if (typeof value !== 'string') return null
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  return ORDER_STATUSES.some((s) => s.id === key) ? (key as OrderStatus) : (STATUS_ALIASES[key] ?? null)
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (value: string) => DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)
const URL_RE = /^https?:\/\/\S+$/i

export function checkOrder(
  input: OrderInput,
  names: Record<keyof OrderFields, string> = MCP_ORDER_NAMES,
): { ok: true; fields: OrderFields } | { ok: false; error: string } {
  const fields: Partial<OrderFields> = {}
  const texts: [keyof OrderFields, number][] = [
    ['item', ORDER_ITEM_MAX],
    ['store', ORDER_STORE_MAX],
    ['carrier', ORDER_CARRIER_MAX],
    ['tracking', ORDER_TRACKING_MAX],
    ['orderNumber', ORDER_NUMBER_MAX],
    ['notes', ORDER_NOTES_MAX],
    ['trackingUrl', ORDER_URL_MAX],
    ['orderUrl', ORDER_URL_MAX],
    ['eta', 10],
    ['etaLatest', 10],
  ]
  for (const [key, max] of texts) {
    const value = input[key]
    if (value === undefined || value === null) continue
    if (typeof value !== 'string') return { ok: false, error: `${names[key]} must be a string` }
    const trimmed = value.trim()
    if (!trimmed) continue
    if (key === 'eta' || key === 'etaLatest') {
      if (!isDate(trimmed)) return { ok: false, error: `${names[key]} must be a date, YYYY-MM-DD` }
    } else if (trimmed.length > max) return { ok: false, error: `${names[key]} must be at most ${max} characters` }
    if ((key === 'trackingUrl' || key === 'orderUrl') && !URL_RE.test(trimmed))
      return { ok: false, error: `${names[key]} must start with https:// or http://` }
    ;(fields as Record<string, string>)[key] = trimmed
  }
  if (!fields.item) return { ok: false, error: `${names.item} is required` }
  let status: OrderStatus = 'ordered'
  if (input.status !== undefined && input.status !== null && input.status !== '') {
    const clean = cleanStatus(input.status)
    if (!clean)
      return { ok: false, error: `${names.status} must be one of ${ORDER_STATUSES.map((s) => s.id).join(', ')}` }
    status = clean
  }
  if (fields.etaLatest) {
    if (!fields.eta) return { ok: false, error: `${names.etaLatest} needs ${names.eta}` }
    if (fields.etaLatest < fields.eta) return { ok: false, error: `${names.etaLatest} can't be before ${names.eta}` }
    if (fields.etaLatest === fields.eta) delete fields.etaLatest
  }
  return { ok: true, fields: { ...fields, item: fields.item, status } }
}

export const orderLabel = (order: Pick<Order, 'item'>) => messageLabel(order.item)
const lastDay = (order: Pick<Order, 'eta' | 'etaLatest'>) => order.etaLatest ?? order.eta

export function byEta(a: Order, b: Order): number {
  const ae = lastDay(a),
    be = lastDay(b)
  if (ae !== be) return !ae ? 1 : !be ? -1 : ae.localeCompare(be)
  return (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
}

export const outstandingGroups = (orders: Order[]) =>
  OPEN_ORDER.map((status) => ({
    status,
    label: statusLabel(status),
    orders: orders.filter((o) => o.status === status).sort(byEta),
  })).filter((g) => g.orders.length > 0)

export function doneOrders(orders: Order[]): Order[] {
  const at = (o: Order) => o.statusAt ?? o.updatedAt ?? o.createdAt ?? ''
  return orders.filter((o) => !isOpenStatus(o.status)).sort((a, b) => at(b).localeCompare(at(a)))
}

export const isLate = (order: Order, today: string) => {
  const last = lastDay(order)
  return isOpenStatus(order.status) && !!last && last < today
}

export type ArrivalGroup = 'late' | 'today' | 'coming'
const ARRIVAL_GROUPS: readonly { id: ArrivalGroup; label: string }[] = [
  { id: 'late', label: 'Late' },
  { id: 'today', label: 'Today' },
  { id: 'coming', label: 'Coming up' },
]

function arrivalGroup(order: Order, today: string): ArrivalGroup {
  if (order.status === 'delayed' || isLate(order, today)) return 'late'
  const inWindow = !!order.eta && order.eta <= today
  return order.status === 'out_for_delivery' || inWindow ? 'today' : 'coming'
}

/** The On the way list: each outstanding order once, in the first group that fits, soonest first. */
export function ordersByArrival(orders: Order[], today: string) {
  const groups: Record<ArrivalGroup, Order[]> = { late: [], today: [], coming: [] }
  for (const order of orders) if (isOpenStatus(order.status)) groups[arrivalGroup(order, today)].push(order)
  // Out for delivery arrives today, whatever its date says.
  const sortable = (o: Order) =>
    o.status === 'out_for_delivery' && !isLate(o, today) ? { ...o, eta: today, etaLatest: undefined } : o
  return ARRIVAL_GROUPS.map((group) => ({
    ...group,
    orders: groups[group.id].sort((a, b) => byEta(sortable(a), sortable(b))),
  })).filter((group) => group.orders.length > 0)
}

export function ordersSummary(orders: Order[], today: string): string {
  const groups = ordersByArrival(orders, today)
  const count = (id: ArrivalGroup) => groups.find((g) => g.id === id)?.orders.length ?? 0
  const [late, dueToday] = [count('late'), count('today')]
  const open = late + dueToday + count('coming')
  if (!open) return 'Nothing on the way'
  return [`${open} on the way`, dueToday && `${dueToday} arriving today`, late && `${late} late`]
    .filter(Boolean)
    .join(' · ')
}

const fDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const fMonthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function windowLabel(start: string, end: string): string {
  const [a, b] = [utc(start), utc(end)]
  return `${fMonthDay.format(a)} – ${a.getUTCMonth() === b.getUTCMonth() ? String(b.getUTCDate()) : fMonthDay.format(b)}`
}

function dayName(iso: string, today: string): string {
  const diff = daysBetween(today, iso)
  return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : fDay.format(utc(iso))
}

export function orderTiming(order: Order, now: Date): { text: string; late: boolean } {
  if (!isOpenStatus(order.status)) {
    const label = statusLabel(order.status)
    if (!order.statusAt) return { text: label, late: false }
    const at = new Date(order.statusAt),
      day = dayLabel(at, now)
    return {
      text: `${label} ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day}, ${clockTime(at)}`,
      late: false,
    }
  }
  return arrivalTiming(order, toISODate(now))
}

export function arrivalTiming(order: Order, today: string): { text: string; late: boolean } {
  const verb = order.status === 'delayed' ? 'Now expected' : 'Arrives',
    { eta } = order,
    last = lastDay(order)
  if (!eta || !last)
    return { text: order.status === 'out_for_delivery' ? 'Arriving today' : 'No delivery date yet', late: false }
  if (last < today)
    return {
      text: `Expected ${order.etaLatest ? windowLabel(eta, last) : fMonthDay.format(utc(eta))} · ${plural(daysBetween(last, today), 'day')} late`,
      late: true,
    }
  if (order.status === 'out_for_delivery') return { text: 'Arriving today', late: false }
  if (!order.etaLatest || order.etaLatest === eta) {
    const diff = daysBetween(today, eta),
      name = dayName(eta, today)
    return { text: diff <= 1 ? `${verb} ${name}` : `${verb} ${name} · in ${plural(diff, 'day')}`, late: false }
  }
  if (last === today) return { text: `${verb} today at the latest`, late: false }
  if (eta <= today) return { text: `${verb} by ${dayName(last, today)}`, late: false }
  const diff = daysBetween(today, eta)
  return {
    text: `${verb} ${windowLabel(eta, last)} · ${diff === 1 ? 'from tomorrow' : `in ${plural(diff, 'day')}`}`,
    late: false,
  }
}

const fWeekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })

/** A row's short arrival: "2 days late", "Today", "Wed 23", "Fri 25 – 27", "Jan 4" or "No date". */
export function arrivalLabel(order: Order, today: string): string {
  const { eta } = order,
    last = lastDay(order)
  if (last && last < today) return `${plural(daysBetween(last, today), 'day')} late`
  if (order.status === 'out_for_delivery') return 'Today'
  if (!eta || !last) return 'No date'
  const day = (iso: string) => {
    const diff = daysBetween(today, iso)
    if (diff === 0) return 'Today'
    if (diff === 1) return 'Tomorrow'
    return diff < 7 ? `${fWeekday.format(utc(iso))} ${utc(iso).getUTCDate()}` : fMonthDay.format(utc(iso))
  }
  if (last === today) return 'Today'
  if (last === eta) return day(eta)
  if (eta <= today) return `By ${day(last).replace('Tomorrow', 'tomorrow')}`
  const sameMonth = eta.slice(0, 7) === last.slice(0, 7)
  return sameMonth && daysBetween(today, eta) < 7
    ? `${fWeekday.format(utc(eta))} ${utc(eta).getUTCDate()} – ${utc(last).getUTCDate()}`
    : windowLabel(eta, last)
}

/** A row's second line, with the status in words: "REI · UPS, shipped". Done orders say when. */
export function orderRowText(order: Order, now: Date): string {
  const status = isOpenStatus(order.status) ? statusLabel(order.status) : orderTiming(order, now).text
  const carrier = same(order.carrier, order.store) ? undefined : order.carrier
  if (!order.store && !carrier) return status
  const lower = status[0].toLowerCase() + status.slice(1)
  return [order.store, carrier ? `${carrier}, ${lower}` : lower].filter(Boolean).join(' · ')
}

export function orderMeta(order: Order, now: Date): string {
  const who = order.source || 'You'
  if (!order.createdAt) return who
  const at = new Date(order.createdAt)
  return `${who} · ${dayLabel(at, now)}, ${clockTime(at)}`
}

const CARRIER_LINKS: [RegExp, (n: string) => string][] = [
  [/^ups$/i, (n) => `https://www.ups.com/track?tracknum=${n}`],
  [/^usps|postal service/i, (n) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`],
  [/^fedex/i, (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}`],
  [/^dhl/i, (n) => `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${n}`],
]

export function trackingHref(order: Pick<Order, 'carrier' | 'tracking' | 'trackingUrl'>): string | undefined {
  if (order.trackingUrl) return order.trackingUrl
  const carrier = order.carrier?.trim(),
    number = order.tracking?.replace(/\s+/g, '')
  const match = carrier && number ? CARRIER_LINKS.find(([re]) => re.test(carrier)) : undefined
  return match ? match[1](encodeURIComponent(number!)) : undefined
}

/** Where Track goes, or View order when there's nothing to track with. */
export function orderLink(order: Order): { label: 'Track' | 'View order'; href: string } | undefined {
  const track = trackingHref(order)
  if (track) return { label: 'Track', href: track }
  return order.orderUrl ? { label: 'View order', href: order.orderUrl } : undefined
}

const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

export function duplicateOrder(
  orders: Order[],
  fields: Pick<OrderFields, 'item' | 'store' | 'orderNumber'>,
): Order | undefined {
  return orders.find(
    (o) =>
      same(o.item, fields.item) &&
      same(o.store, fields.store) &&
      (fields.orderNumber ? same(o.orderNumber, fields.orderNumber) : !o.orderNumber && isOpenStatus(o.status)),
  )
}
