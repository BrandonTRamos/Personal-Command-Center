// Orders (More > Orders): rules shared by the app and the MCP order tools. No DOM or AWS imports.
import type { Order, OrderStatus } from '../data/types'
import { dayLabel } from './briefings'
import { toISODate } from './dates'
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

/** The delivery rail illustrates progress. Only the current stage has carrier metadata. */
export function deliveryProgress(status: OrderStatus) {
  const stages: OrderStatus[] = status === 'returned' || status === 'cancelled'
    ? ['ordered', status]
    : ['ordered', status === 'delayed' ? 'delayed' : 'shipped', 'out_for_delivery', 'arrived']
  return { stages, current: stages.indexOf(status) }
}

/** Outstanding groups on the screen, soonest to arrive first. */
export const OPEN_ORDER: readonly OrderStatus[] = ['out_for_delivery', 'delayed', 'shipped', 'ordered']

export const ORDER_ITEM_MAX = 200
export const ORDER_STORE_MAX = 100
export const ORDER_CARRIER_MAX = 50
export const ORDER_TRACKING_MAX = 100
export const ORDER_NUMBER_MAX = 100
export const ORDER_URL_MAX = 2000
export const ORDER_NOTES_MAX = 2000

/** Everything about an order the user or an agent sets (not who added it or when). */
export type OrderFields = Pick<
  Order,
  'item' | 'store' | 'status' | 'eta' | 'etaLatest' | 'carrier' | 'tracking' | 'trackingUrl' | 'orderNumber' | 'orderUrl' | 'notes'
>
export type OrderInput = { [K in keyof OrderFields]?: unknown }

/** How each field is named in error messages: the MCP argument names by default. */
export const MCP_ORDER_NAMES: Record<keyof OrderFields, string> = {
  item: 'item', store: 'store', status: 'status', eta: 'eta', etaLatest: 'eta_latest', carrier: 'carrier',
  tracking: 'tracking_number', trackingUrl: 'tracking_url', orderNumber: 'order_number', orderUrl: 'order_url', notes: 'notes',
}
export const APP_ORDER_NAMES: Record<keyof OrderFields, string> = {
  item: 'Item', store: 'Store', status: 'Status', eta: 'Arrives', etaLatest: 'Latest', carrier: 'Carrier',
  tracking: 'Tracking number', trackingUrl: 'Tracking link', orderNumber: 'Order number', orderUrl: 'Order link', notes: 'Notes',
}

export const statusLabel = (status: OrderStatus): string => ORDER_STATUSES.find((s) => s.id === status)?.label ?? status
export const isOpenStatus = (status: OrderStatus): boolean => ORDER_STATUSES.some((s) => s.id === status && s.open)

// Words agents (or people) use for the same thing.
const STATUS_ALIASES: Record<string, OrderStatus> = {
  placed: 'ordered', processing: 'ordered', preparing: 'ordered',
  in_transit: 'shipped', dispatched: 'shipped', on_the_way: 'shipped',
  out: 'out_for_delivery', outfordelivery: 'out_for_delivery',
  late: 'delayed', exception: 'delayed',
  delivered: 'arrived', received: 'arrived',
  canceled: 'cancelled', refunded: 'returned', return: 'returned',
}

/** A status from loose wording ("Out for delivery", "delivered", "canceled"), or null when it isn't one. */
export function cleanStatus(value: unknown): OrderStatus | null {
  if (typeof value !== 'string') return null
  const key = value.trim().toLowerCase().replace(/[\s-]+/g, '_')
  if (ORDER_STATUSES.some((s) => s.id === key)) return key as OrderStatus
  return STATUS_ALIASES[key] ?? null
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const isDate = (value: string) => DATE.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)
const URL_RE = /^https?:\/\/\S+$/i

type Check = { ok: true; fields: OrderFields } | { ok: false; error: string }

/**
 * Trimmed fields, or why they can't be saved. Empty text is no value. Status defaults to ordered; an arrival window
 * needs its start, can't end before it, and a window that starts and ends on the same day is just that day.
 */
export function checkOrder(input: OrderInput, names: Record<keyof OrderFields, string> = MCP_ORDER_NAMES): Check {
  const fields: Partial<OrderFields> = {}
  const texts: [keyof OrderFields, number][] = [
    ['item', ORDER_ITEM_MAX], ['store', ORDER_STORE_MAX], ['carrier', ORDER_CARRIER_MAX], ['tracking', ORDER_TRACKING_MAX],
    ['orderNumber', ORDER_NUMBER_MAX], ['notes', ORDER_NOTES_MAX], ['trackingUrl', ORDER_URL_MAX], ['orderUrl', ORDER_URL_MAX],
    ['eta', 10], ['etaLatest', 10],
  ]
  for (const [key, max] of texts) {
    const value = input[key]
    if (value === undefined || value === null) continue
    if (typeof value !== 'string') return { ok: false, error: `${names[key]} must be a string` }
    const trimmed = value.trim()
    if (!trimmed) continue
    if (key === 'eta' || key === 'etaLatest') {
      if (!isDate(trimmed)) return { ok: false, error: `${names[key]} must be a date, YYYY-MM-DD` }
    } else if (trimmed.length > max) {
      return { ok: false, error: `${names[key]} must be at most ${max} characters` }
    }
    if ((key === 'trackingUrl' || key === 'orderUrl') && !URL_RE.test(trimmed)) {
      return { ok: false, error: `${names[key]} must start with https:// or http://` }
    }
    ;(fields as Record<string, string>)[key] = trimmed
  }
  if (!fields.item) return { ok: false, error: `${names.item} is required` }
  let status: OrderStatus = 'ordered'
  if (input.status !== undefined && input.status !== null && input.status !== '') {
    const clean = cleanStatus(input.status)
    if (!clean) return { ok: false, error: `${names.status} must be one of ${ORDER_STATUSES.map((s) => s.id).join(', ')}` }
    status = clean
  }
  if (fields.etaLatest) {
    if (!fields.eta) return { ok: false, error: `${names.etaLatest} needs ${names.eta}` }
    if (fields.etaLatest < fields.eta) return { ok: false, error: `${names.etaLatest} can't be before ${names.eta}` }
    if (fields.etaLatest === fields.eta) delete fields.etaLatest
  }
  return { ok: true, fields: { ...fields, item: fields.item, status } }
}

/** How an order is named in messages ("Couldn't delete “…”"). */
export function orderLabel(order: Pick<Order, 'item'>): string {
  return messageLabel(order.item)
}

/** Last day it's expected: the window's end, else the date. */
const lastDay = (order: Pick<Order, 'eta' | 'etaLatest'>) => order.etaLatest ?? order.eta

/** Soonest expected first; undated last; then oldest first. */
function byEta(a: Order, b: Order): number {
  const ae = lastDay(a)
  const be = lastDay(b)
  if (ae !== be) return !ae ? 1 : !be ? -1 : ae.localeCompare(be)
  return (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
}

/** Outstanding orders by status (out for delivery, delayed, shipped, ordered), each soonest first; empty groups left out. */
export function outstandingGroups(orders: Order[]): { status: OrderStatus; label: string; orders: Order[] }[] {
  return OPEN_ORDER.map((status) => ({
    status,
    label: statusLabel(status),
    orders: orders.filter((o) => o.status === status).sort(byEta),
  })).filter((g) => g.orders.length > 0)
}

/** Arrived, returned and cancelled orders, most recent first. */
export function doneOrders(orders: Order[]): Order[] {
  const at = (o: Order) => o.statusAt ?? o.updatedAt ?? o.createdAt ?? ''
  return orders.filter((o) => !isOpenStatus(o.status)).sort((a, b) => at(b).localeCompare(at(a)))
}

/** Outstanding orders that should have arrived by now (the expected day, or the window's end, has passed). */
export function isLate(order: Order, today: string): boolean {
  const last = lastDay(order)
  return isOpenStatus(order.status) && !!last && last < today
}

/** Outstanding orders expected today (out for delivery counts, whatever its date says). */
export function arrivingToday(order: Order, today: string): boolean {
  if (!isOpenStatus(order.status) || isLate(order, today)) return false
  if (order.status === 'out_for_delivery') return true
  return !!order.eta && order.eta <= today && today <= (lastDay(order) ?? '')
}

/** The screen's summary line: "3 on the way · 1 arriving today · 1 late", or "Nothing on the way". */
export function ordersSummary(orders: Order[], today: string): string {
  const open = orders.filter((o) => isOpenStatus(o.status))
  if (!open.length) return 'Nothing on the way'
  const parts = [`${open.length} on the way`]
  const todayCount = open.filter((o) => arrivingToday(o, today)).length
  const late = open.filter((o) => isLate(o, today)).length
  if (todayCount) parts.push(`${todayCount} arriving today`)
  if (late) parts.push(`${late} late`)
  return parts.join(' · ')
}

const fDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const fMonthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "Nov 18 – 20", or "Nov 28 – Dec 2" across months. */
export function windowLabel(start: string, end: string): string {
  const [a, b] = [utc(start), utc(end)]
  const endText = a.getUTCMonth() === b.getUTCMonth() ? String(b.getUTCDate()) : fMonthDay.format(b)
  return `${fMonthDay.format(a)} – ${endText}`
}

/** A day relative to today: "today", "tomorrow", else "Sat, Nov 15". */
function dayName(iso: string, today: string): string {
  const diff = daysBetween(today, iso)
  if (diff === 0) return 'today'
  if (diff === 1) return 'tomorrow'
  return fDay.format(utc(iso))
}

/**
 * When it's coming, for the card: "Arrives tomorrow", "Arrives Sat, Nov 15 · in 2 days", "Arrives Nov 18 – 20",
 * "Arrives by Thu, Nov 20", "Expected Nov 10 · 3 days late" (`late`), "No delivery date yet". Done orders say when
 * that happened: "Arrived today, 2:14 PM".
 */
export function orderTiming(order: Order, now: Date): { text: string; late: boolean } {
  const today = toISODate(now)
  if (!isOpenStatus(order.status)) {
    const label = statusLabel(order.status)
    if (!order.statusAt) return { text: label, late: false }
    const at = new Date(order.statusAt)
    const day = dayLabel(at, now)
    // Mid-sentence: "Arrived today", "Arrived yesterday", "Arrived Mon, Nov 9".
    const when = day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day
    return { text: `${label} ${when}, ${fTime.format(at)}`, late: false }
  }
  return arrivalTiming(order, today)
}

/**
 * When an outstanding order is coming, as of `today` (`YYYY-MM-DD`): the open-order half of `orderTiming`. Takes the
 * date rather than a clock so the notify function can pass the app's day (it runs in UTC).
 */
export function arrivalTiming(order: Order, today: string): { text: string; late: boolean } {
  const verb = order.status === 'delayed' ? 'Now expected' : 'Arrives'
  const { eta } = order
  const last = lastDay(order)
  if (!eta || !last) {
    return { text: order.status === 'out_for_delivery' ? 'Arriving today' : 'No delivery date yet', late: false }
  }
  if (last < today) {
    const late = daysBetween(last, today)
    const when = order.etaLatest ? windowLabel(eta, last) : fMonthDay.format(utc(eta))
    return { text: `Expected ${when} · ${plural(late, 'day')} late`, late: true }
  }
  if (order.status === 'out_for_delivery') return { text: 'Arriving today', late: false }
  if (!order.etaLatest || order.etaLatest === eta) {
    const diff = daysBetween(today, eta)
    const name = dayName(eta, today)
    return { text: diff <= 1 ? `${verb} ${name}` : `${verb} ${name} · in ${plural(diff, 'day')}`, late: false }
  }
  if (last === today) return { text: `${verb} today at the latest`, late: false }
  if (eta <= today) return { text: `${verb} by ${dayName(last, today)}`, late: false }
  const diff = daysBetween(today, eta)
  return { text: `${verb} ${windowLabel(eta, last)} · ${diff === 1 ? 'from tomorrow' : `in ${plural(diff, 'day')}`}`, late: false }
}

/** "Inbox agent · Today, 9:14 AM" or "You · Yesterday, 6:02 PM": who added it and when. */
export function orderMeta(order: Order, now: Date): string {
  const who = order.source || 'You'
  if (!order.createdAt) return who
  const at = new Date(order.createdAt)
  return `${who} · ${dayLabel(at, now)}, ${fTime.format(at)}`
}

const CARRIER_LINKS: [RegExp, (n: string) => string][] = [
  [/^ups$/i, (n) => `https://www.ups.com/track?tracknum=${n}`],
  [/^usps|postal service/i, (n) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`],
  [/^fedex/i, (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}`],
  [/^dhl/i, (n) => `https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=${n}`],
]

/** The order's tracking link, else one made from a known carrier (UPS, USPS, FedEx, DHL) and the tracking number. */
export function trackingHref(order: Pick<Order, 'carrier' | 'tracking' | 'trackingUrl'>): string | undefined {
  if (order.trackingUrl) return order.trackingUrl
  const carrier = order.carrier?.trim()
  const number = order.tracking?.replace(/\s+/g, '')
  if (!carrier || !number) return undefined
  const match = CARRIER_LINKS.find(([re]) => re.test(carrier))
  return match ? match[1](encodeURIComponent(number)) : undefined
}

const same = (a?: string, b?: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

/**
 * An order already tracked for the same thing (so an agent reading the same email twice doesn't add it twice): same
 * store, item and order number; without an order number, an outstanding one with the same store and item.
 */
export function duplicateOrder(orders: Order[], fields: Pick<OrderFields, 'item' | 'store' | 'orderNumber'>): Order | undefined {
  return orders.find((o) => {
    if (!same(o.item, fields.item) || !same(o.store, fields.store)) return false
    if (fields.orderNumber) return same(o.orderNumber, fields.orderNumber)
    return !o.orderNumber && isOpenStatus(o.status)
  })
}
