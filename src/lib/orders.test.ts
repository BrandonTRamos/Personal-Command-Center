import { describe, expect, it } from 'vitest'
import type { Order } from '../data/types'
import {
  APP_ORDER_NAMES,
  checkOrder,
  cleanStatus,
  deliveryProgress,
  doneOrders,
  duplicateOrder,
  arrivalLabel,
  isLate,
  orderLink,
  orderRowText,
  orderLabel,
  ordersByArrival,
  ordersSummary,
  orderTiming,
  outstandingGroups,
  trackingHref,
  windowLabel,
} from './orders'

// Thursday, Nov 13 2026, 10 AM New York.
const now = new Date(2026, 10, 13, 10, 0)
const today = '2026-11-13'
const order = (o: Partial<Order>): Order => ({ id: o.id ?? 'o', item: 'Desk lamp', status: 'ordered', ...o })

describe('deliveryProgress', () => {
  it('shows the standard stages, substitutes a delay and ends early on a return or cancellation', () => {
    const stages = ['ordered', 'shipped', 'out_for_delivery', 'arrived']
    expect(deliveryProgress('out_for_delivery')).toEqual({ stages, current: 2 })
    expect(deliveryProgress('arrived')).toEqual({ stages, current: 3 })
    expect(deliveryProgress('delayed')).toEqual({
      stages: ['ordered', 'delayed', 'out_for_delivery', 'arrived'],
      current: 1,
    })
    expect(deliveryProgress('returned')).toEqual({ stages: ['ordered', 'returned'], current: 1 })
    expect(deliveryProgress('cancelled')).toEqual({ stages: ['ordered', 'cancelled'], current: 1 })
  })
})

describe('checkOrder', () => {
  it('trims fields, drops empty ones and defaults the status to ordered', () => {
    expect(checkOrder({ item: '  Desk lamp ', store: ' Amazon ', carrier: '', notes: '   ' })).toEqual({
      ok: true,
      fields: { item: 'Desk lamp', store: 'Amazon', status: 'ordered' },
    })
  })

  it('accepts loose status wording', () => {
    expect(cleanStatus('Out for delivery')).toBe('out_for_delivery')
    expect(cleanStatus('out-for-delivery')).toBe('out_for_delivery')
    expect(cleanStatus('Delivered')).toBe('arrived')
    expect(cleanStatus('canceled')).toBe('cancelled')
    expect(cleanStatus('in transit')).toBe('shipped')
    expect(cleanStatus('lost')).toBeNull()
    expect(checkOrder({ item: 'x', status: 'delivered' })).toMatchObject({ ok: true, fields: { status: 'arrived' } })
  })

  it('keeps a window and folds a one-day window into a date', () => {
    expect(checkOrder({ item: 'x', eta: '2026-11-18', etaLatest: '2026-11-20' })).toMatchObject({
      fields: { eta: '2026-11-18', etaLatest: '2026-11-20' },
    })
    const single = checkOrder({ item: 'x', eta: '2026-11-18', etaLatest: '2026-11-18' })
    expect(single.ok && single.fields).toEqual({ item: 'x', status: 'ordered', eta: '2026-11-18' })
  })

  it.each([
    [{}, /item is required/],
    [{ item: '  ' }, /item is required/],
    [{ item: 5 }, /item must be a string/],
    [{ item: 'x'.repeat(201) }, /at most 200/],
    [{ item: 'x', status: 'lost' }, /status must be one of ordered, shipped/],
    [{ item: 'x', eta: '2026-02-30' }, /eta must be a date/],
    [{ item: 'x', eta: 'Friday' }, /eta must be a date/],
    [{ item: 'x', etaLatest: '2026-11-20' }, /eta_latest needs eta/],
    [{ item: 'x', eta: '2026-11-20', etaLatest: '2026-11-18' }, /eta_latest can't be before eta/],
    [{ item: 'x', trackingUrl: 'ups.com/track' }, /tracking_url must start with https/],
    [{ item: 'x', orderUrl: 'javascript:alert(1)' }, /order_url must start with https/],
    [{ item: 'x', notes: 'x'.repeat(2001) }, /at most 2000/],
  ])('rejects %j', (input, message) => {
    const result = checkOrder(input)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toMatch(message)
  })

  it('names fields the app way when asked', () => {
    expect(checkOrder({ item: 'x', trackingUrl: 'nope' }, APP_ORDER_NAMES)).toEqual({
      ok: false,
      error: 'Tracking link must start with https:// or http://',
    })
  })
})

describe('lists', () => {
  const orders = [
    order({ id: 'a', status: 'shipped', eta: '2026-11-20' }),
    order({ id: 'b', status: 'shipped', eta: '2026-11-15' }),
    order({ id: 'c', status: 'shipped' }),
    order({ id: 'd', status: 'out_for_delivery' }),
    order({ id: 'e', status: 'arrived', statusAt: '2026-11-10T15:00:00Z' }),
    order({ id: 'f', status: 'cancelled', statusAt: '2026-11-12T15:00:00Z' }),
    order({ id: 'g', status: 'ordered', eta: '2026-11-18', etaLatest: '2026-11-21' }),
  ]

  it('groups outstanding orders soonest first, leaving out empty groups', () => {
    const groups = outstandingGroups(orders)
    expect(groups.map((g) => g.status)).toEqual(['out_for_delivery', 'shipped', 'ordered'])
    expect(groups[1].orders.map((o) => o.id)).toEqual(['b', 'a', 'c'])
  })

  it('lists done orders most recent first', () => {
    expect(doneOrders(orders).map((o) => o.id)).toEqual(['f', 'e'])
  })

  it('summarises what is on the way', () => {
    expect(ordersSummary(orders, today)).toBe('5 on the way · 1 arriving today')
    expect(ordersSummary([...orders, order({ status: 'shipped', eta: '2026-11-11' })], today)).toBe(
      '6 on the way · 1 arriving today · 1 late',
    )
    expect(ordersSummary([order({ status: 'delayed', eta: '2026-11-17' })], today)).toBe('1 on the way · 1 late')
    expect(ordersSummary([], today)).toBe('Nothing on the way')
  })
})

describe('ordersByArrival', () => {
  const ids = (orders: Order[]) => ordersByArrival(orders, today).map((g) => [g.label, g.orders.map((o) => o.id)])

  it('puts orders past their date or window, and any delayed one, under Late, soonest first', () => {
    expect(
      ids([
        order({ id: 'delayed-no-date', status: 'delayed' }),
        order({ id: 'delayed-future', status: 'delayed', eta: '2026-11-17' }),
        order({ id: 'delayed-today', status: 'delayed', eta: today }),
        order({ id: 'window-over', status: 'shipped', eta: '2026-11-10', etaLatest: '2026-11-12' }),
        order({ id: 'out-but-late', status: 'out_for_delivery', eta: '2026-11-11' }),
      ]),
    ).toEqual([['Late', ['out-but-late', 'window-over', 'delayed-today', 'delayed-future', 'delayed-no-date']]])
  })

  it('puts orders due today, out for delivery or inside their window under Today', () => {
    expect(
      ids([
        order({ id: 'inside-window', eta: '2026-11-12', etaLatest: '2026-11-15' }),
        order({ id: 'out-no-date', status: 'out_for_delivery', createdAt: '2026-11-03' }),
        order({ id: 'out-early', status: 'out_for_delivery', eta: '2026-11-18', createdAt: '2026-11-02' }),
        order({ id: 'due', status: 'shipped', eta: today, createdAt: '2026-11-01' }),
      ]),
    ).toEqual([['Today', ['due', 'out-early', 'out-no-date', 'inside-window']]])
  })

  it('puts the rest under Coming up, undated last, and leaves out done orders and empty groups', () => {
    expect(
      ids([
        order({ id: 'undated' }),
        order({ id: 'window', eta: '2026-11-14', etaLatest: '2026-11-18' }),
        order({ id: 'tomorrow', status: 'shipped', eta: '2026-11-14' }),
        order({ id: 'done', status: 'arrived', eta: '2026-11-10' }),
        order({ id: 'late', eta: '2026-11-12' }),
      ]),
    ).toEqual([
      ['Late', ['late']],
      ['Coming up', ['tomorrow', 'window', 'undated']],
    ])
    expect(ids([])).toEqual([])
  })
})

describe('order rows', () => {
  const arrival = (o: Partial<Order>) => arrivalLabel(order(o), today)

  it('says briefly when an order arrives', () => {
    expect(arrival({ eta: '2026-11-11' })).toBe('2 days late')
    expect(arrival({ eta: '2026-11-10', etaLatest: '2026-11-12' })).toBe('1 day late')
    expect(arrival({ eta: today })).toBe('Today')
    expect(arrival({ status: 'out_for_delivery', eta: '2026-11-15' })).toBe('Today')
    expect(arrival({ eta: '2026-11-14' })).toBe('Tomorrow')
    expect(arrival({ status: 'delayed', eta: '2026-11-18' })).toBe('Wed 18')
    expect(arrival({ eta: '2026-11-20' })).toBe('Nov 20')
    expect(arrival({})).toBe('No date')
  })

  it('says briefly when a window is', () => {
    expect(arrival({ eta: '2026-11-17', etaLatest: '2026-11-19' })).toBe('Tue 17 – 19')
    expect(arrival({ eta: '2026-11-28', etaLatest: '2026-12-02' })).toBe('Nov 28 – Dec 2')
    expect(arrival({ eta: '2026-11-12', etaLatest: '2026-11-17' })).toBe('By Tue 17')
    expect(arrival({ eta: '2026-11-12', etaLatest: '2026-11-14' })).toBe('By tomorrow')
    expect(arrival({ eta: '2026-11-12', etaLatest: today })).toBe('Today')
  })

  it('names the store, carrier and status', () => {
    const text = (o: Partial<Order>) => orderRowText(order(o), now)
    expect(text({ store: 'REI', carrier: 'UPS', status: 'shipped' })).toBe('REI · UPS, shipped')
    expect(text({ store: 'Amazon', carrier: 'amazon', status: 'out_for_delivery' })).toBe('Amazon · out for delivery')
    expect(text({ store: 'Trade' })).toBe('Trade · ordered')
    expect(text({ status: 'delayed' })).toBe('Delayed')
    const statusAt = new Date(2026, 10, 13, 9, 14).toISOString()
    expect(text({ store: 'Apple', status: 'arrived', statusAt })).toBe('Apple · arrived today, 9:14 AM')
  })

  it('links to tracking first, then the order page', () => {
    const orderUrl = 'https://shop.example/1'
    expect(orderLink(order({ orderUrl, trackingUrl: 'https://track.example/1' }))).toEqual({
      label: 'Track',
      href: 'https://track.example/1',
    })
    expect(orderLink(order({ orderUrl }))).toEqual({ label: 'View order', href: orderUrl })
    expect(orderLink(order({}))).toBeUndefined()
  })
})

describe('orderTiming', () => {
  const timing = (o: Partial<Order>) => orderTiming(order(o), now)

  it('says when a single date is', () => {
    expect(timing({ eta: today })).toEqual({ text: 'Arrives today', late: false })
    expect(timing({ eta: '2026-11-14' }).text).toBe('Arrives tomorrow')
    expect(timing({ eta: '2026-11-15' }).text).toBe('Arrives Sun, Nov 15 · in 2 days')
    expect(timing({ status: 'delayed', eta: '2026-11-17' }).text).toBe('Now expected Tue, Nov 17 · in 4 days')
  })

  it('says when a window is', () => {
    expect(timing({ eta: '2026-11-18', etaLatest: '2026-11-20' }).text).toBe('Arrives Nov 18 – 20 · in 5 days')
    expect(timing({ eta: '2026-11-14', etaLatest: '2026-11-16' }).text).toBe('Arrives Nov 14 – 16 · from tomorrow')
    expect(timing({ eta: '2026-11-12', etaLatest: '2026-11-14' }).text).toBe('Arrives by tomorrow')
    expect(timing({ eta: '2026-11-12', etaLatest: '2026-11-17' }).text).toBe('Arrives by Tue, Nov 17')
    expect(timing({ eta: '2026-11-11', etaLatest: today }).text).toBe('Arrives today at the latest')
    expect(windowLabel('2026-11-28', '2026-12-02')).toBe('Nov 28 – Dec 2')
  })

  it('flags late orders', () => {
    expect(timing({ eta: '2026-11-10' })).toEqual({ text: 'Expected Nov 10 · 3 days late', late: true })
    expect(timing({ eta: '2026-11-10', etaLatest: '2026-11-12' })).toEqual({
      text: 'Expected Nov 10 – 12 · 1 day late',
      late: true,
    })
    expect(isLate(order({ status: 'arrived', eta: '2026-11-10' }), today)).toBe(false)
  })

  it('covers no date, out for delivery and done orders', () => {
    expect(timing({}).text).toBe('No delivery date yet')
    expect(timing({ status: 'out_for_delivery' }).text).toBe('Arriving today')
    expect(timing({ status: 'out_for_delivery', eta: '2026-11-15' }).text).toBe('Arriving today')
    expect(timing({ status: 'arrived', statusAt: new Date(2026, 10, 13, 14, 14).toISOString() }).text).toBe(
      'Arrived today, 2:14 PM',
    )
    expect(timing({ status: 'returned' }).text).toBe('Returned')
  })
})

describe('trackingHref', () => {
  it('prefers the given link, else builds one for known carriers', () => {
    expect(trackingHref({ trackingUrl: 'https://track.example/1', carrier: 'UPS', tracking: '1Z' })).toBe(
      'https://track.example/1',
    )
    expect(trackingHref({ carrier: 'UPS', tracking: '1Z 999 AA1' })).toBe('https://www.ups.com/track?tracknum=1Z999AA1')
    expect(trackingHref({ carrier: 'USPS', tracking: '9400' })).toBe(
      'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400',
    )
    expect(trackingHref({ carrier: 'FedEx Ground', tracking: '7712' })).toBe(
      'https://www.fedex.com/fedextrack/?trknbr=7712',
    )
    expect(trackingHref({ carrier: 'OnTrac', tracking: '123' })).toBeUndefined()
    expect(trackingHref({ carrier: 'UPS' })).toBeUndefined()
  })
})

describe('duplicateOrder', () => {
  const orders = [
    order({ id: 'a', item: 'Desk lamp', store: 'Amazon', orderNumber: '112-1' }),
    order({ id: 'b', item: 'Coffee beans', store: 'Trade' }),
    order({ id: 'c', item: 'Socks', store: 'Target', status: 'arrived' }),
  ]

  it('matches the same order number, store and item, ignoring case', () => {
    expect(duplicateOrder(orders, { item: 'desk lamp', store: 'amazon', orderNumber: '112-1' })?.id).toBe('a')
    expect(duplicateOrder(orders, { item: 'Desk lamp', store: 'Amazon', orderNumber: '112-2' })).toBeUndefined()
    expect(duplicateOrder(orders, { item: 'Bulbs', store: 'Amazon', orderNumber: '112-1' })).toBeUndefined()
  })

  it('without an order number, matches only an outstanding one', () => {
    expect(duplicateOrder(orders, { item: 'Coffee Beans', store: 'Trade' })?.id).toBe('b')
    expect(duplicateOrder(orders, { item: 'Socks', store: 'Target' })).toBeUndefined()
    expect(duplicateOrder(orders, { item: 'Desk lamp', store: 'Amazon' })).toBeUndefined()
  })

  it('labels long items', () => {
    expect(orderLabel({ item: 'x'.repeat(50) })).toHaveLength(40)
  })
})
