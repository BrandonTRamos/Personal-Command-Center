import { useCallback, useState } from 'react'
import { toOrder } from './modelRows'
import { mockOrders } from '../data/mock'
import type { Order, OrderStatus } from '../data/types'
import { backendConfigured, client } from './backend'
import { orderLabel, statusLabel, type OrderFields } from './orders'
import { paged } from './pageSize'
import { listEdits, liveList, mapRows } from './useLiveList'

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

const useOrderList = liveList(
  'orders', 'Order',
  () => client!.models.Order.observeQuery(paged()),
  mapRows(toOrder),
)

const useOrderEdits = listEdits<Order, OrderFields>({
  label: orderLabel,
  newItem: (fields, id, now) => ({ id, ...fields, statusAt: now, createdAt: now, updatedAt: now }),
  edit: edited,
  create: (order) => client!.models.Order.create(row(order)),
  update: (order) => client!.models.Order.update(row(order)),
  remove: id => client!.models.Order.delete({ id }),
})

function useBackendOrders(): OrdersApi {
  const { items, ready, write } = useOrderList()
  const edits = useOrderEdits({ items, write })
  const setStatus = useCallback(
    (id: string, status: OrderStatus, statusAt?: string) => {
      const order = items.find(row => row.id === id)
      if (!order) return
      const at = statusAt ?? new Date().toISOString()
      // Only the status changes, so an agent's update to other fields meanwhile isn't overwritten. It's the user's own
      // change, so no agent is recorded (and nothing is pushed).
      void write(id, { ...order, status, statusAt: at, statusBy: undefined }, `mark “${orderLabel(order)}” ${statusLabel(status).toLowerCase()}`, () =>
        client!.models.Order.update({ id, status, statusAt: at, statusBy: null }),
      )
    },
    [items, write],
  )

  return { orders: items, ready, ...edits, setStatus }
}

/** The Orders screen's orders, and what can be done with them. */
export const useOrders = backendConfigured ? useBackendOrders : useLocalOrders
