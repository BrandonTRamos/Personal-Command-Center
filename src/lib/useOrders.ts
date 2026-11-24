import { useCallback, useEffect, useState } from 'react'
import { mockOrders } from '../data/mock'
import type { Order, OrderStatus } from '../data/types'
import { backendConfigured, client } from './backend'
import { orderLabel, statusLabel, type OrderFields } from './orders'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

export type OrdersApi = {
  /** Every order, outstanding and done. */
  orders: Order[]
  /** False until the first list (saved or live) has arrived. */
  ready: boolean
  add: (fields: OrderFields) => void
  /** Saves the sheet's fields; a new status stamps `statusAt`. */
  update: (id: string, fields: OrderFields) => void
  /** Sets just the status (Mark arrived), or puts back an earlier one with its time (Undo). */
  setStatus: (id: string, status: OrderStatus, statusAt?: string) => void
  remove: (id: string) => void
}

/** The order as shown after an edit: the sheet's fields replace the old ones (cleared ones go). */
function edited(order: Order, fields: OrderFields, now: string): Order {
  const { id, source, createdAt } = order
  // A status set here is the user's own, so it's stamped with no agent (and isn't pushed).
  const changed = fields.status !== order.status
  return {
    id,
    source,
    createdAt,
    ...fields,
    statusAt: changed ? now : order.statusAt,
    statusBy: changed ? undefined : order.statusBy,
    updatedAt: now,
  }
}

/** Every field, with null for cleared ones (undefined would leave the stored value as it was). */
function row(order: Order) {
  return {
    id: order.id,
    item: order.item,
    status: order.status,
    store: order.store ?? null,
    eta: order.eta ?? null,
    etaLatest: order.etaLatest ?? null,
    carrier: order.carrier ?? null,
    tracking: order.tracking ?? null,
    trackingUrl: order.trackingUrl ?? null,
    orderNumber: order.orderNumber ?? null,
    orderUrl: order.orderUrl ?? null,
    notes: order.notes ?? null,
    statusAt: order.statusAt ?? null,
    statusBy: order.statusBy ?? null,
  }
}

function useLocalOrders(): OrdersApi {
  const [orders, setOrders] = useState<Order[]>(() => mockOrders(new Date()))
  const patch = useCallback(
    (id: string, change: (o: Order) => Order) => setOrders((prev) => prev.map((o) => (o.id === id ? change(o) : o))),
    [],
  )
  return {
    orders,
    ready: true,
    add: useCallback((fields: OrderFields) => {
      const now = new Date().toISOString()
      setOrders((prev) => [...prev, { id: crypto.randomUUID(), ...fields, statusAt: now, createdAt: now, updatedAt: now }])
    }, []),
    update: useCallback((id: string, fields: OrderFields) => patch(id, (o) => edited(o, fields, new Date().toISOString())), [patch]),
    setStatus: useCallback(
      (id: string, status: OrderStatus, statusAt?: string) =>
        patch(id, (o) => ({ ...o, status, statusAt: statusAt ?? new Date().toISOString(), statusBy: undefined, updatedAt: new Date().toISOString() })),
      [patch],
    ),
    remove: useCallback((id: string) => setOrders((prev) => prev.filter((o) => o.id !== id)), []),
  }
}

// Like notes: changes show at once (useOptimisticList), and a cold start shows the copy saved on this device.
function useBackendOrders(): OrdersApi {
  const { saved, accept } = useSavedCopy<Order>('orders')
  const { items, receive, write } = useOptimisticList<Order>(() => saved ?? [])
  const [ready, setReady] = useState(saved !== null)
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Order.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = accept(
          () =>
            items.map((o): Order => ({
              id: o.id,
              item: o.item,
              store: o.store ?? undefined,
              status: o.status ?? 'ordered',
              eta: o.eta ?? undefined,
              etaLatest: o.etaLatest ?? undefined,
              carrier: o.carrier ?? undefined,
              tracking: o.tracking ?? undefined,
              trackingUrl: o.trackingUrl ?? undefined,
              orderNumber: o.orderNumber ?? undefined,
              orderUrl: o.orderUrl ?? undefined,
              notes: o.notes ?? undefined,
              source: o.source ?? undefined,
              statusAt: o.statusAt ?? undefined,
              statusBy: o.statusBy ?? undefined,
              createdAt: o.createdAt,
              updatedAt: o.updatedAt,
            })),
          isSynced,
        )
        if (!list) return
        receive(list)
        setReady(true)
      },
      error: (err) => {
        setReady(true)
        console.error('Order subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [accept, receive, resumed])

  const find = useCallback((id: string) => items.find((o) => o.id === id), [items])

  const add = useCallback(
    (fields: OrderFields) => {
      // The id is made here so the card shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const order: Order = { id, ...fields, statusAt: now, createdAt: now, updatedAt: now }
      void write(id, order, `add “${orderLabel(order)}”`, () => client!.models.Order.create(row(order)), { creates: true })
    },
    [write],
  )

  const update = useCallback(
    (id: string, fields: OrderFields) => {
      const order = find(id)
      if (!order) return
      const shown = edited(order, fields, new Date().toISOString())
      void write(id, shown, `save “${orderLabel(shown)}”`, () => client!.models.Order.update(row(shown)))
    },
    [find, write],
  )

  const setStatus = useCallback(
    (id: string, status: OrderStatus, statusAt?: string) => {
      const order = find(id)
      if (!order) return
      const at = statusAt ?? new Date().toISOString()
      // Only the status changes, so an agent's update to other fields meanwhile isn't overwritten. It's the user's own
      // change, so no agent is recorded (and nothing is pushed).
      void write(id, { ...order, status, statusAt: at, statusBy: undefined }, `mark “${orderLabel(order)}” ${statusLabel(status).toLowerCase()}`, () =>
        client!.models.Order.update({ id, status, statusAt: at, statusBy: null }),
      )
    },
    [find, write],
  )

  const remove = useCallback(
    (id: string) => {
      const order = find(id)
      if (!order) return
      void write(id, null, `delete “${orderLabel(order)}”`, () => client!.models.Order.delete({ id }))
    },
    [find, write],
  )

  return { orders: items, ready, add, update, setStatus, remove }
}

/** The Orders screen's orders, and what can be done with them. */
export const useOrders = backendConfigured ? useBackendOrders : useLocalOrders
