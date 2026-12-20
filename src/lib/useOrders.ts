import { useCallback } from 'react'
import { toOrder } from './modelRows'
import { mockOrders } from '../data/mock'
import type { Order, OrderStatus } from '../data/types'
import { backendConfigured, client } from './backend'
import { orderLabel, statusLabel, type OrderFields } from './orders'
import { paged } from './pageSize'
import { listEdits, liveList, localList, mapRows } from './useLiveList'

export type OrdersApi = {
  orders: Order[]
  ready: boolean
  add: (fields: OrderFields) => void
  update: (id: string, fields: OrderFields) => void
  setStatus: (id: string, status: OrderStatus, statusAt?: string) => void
  remove: (id: string) => void
}

const newOrder = (fields: OrderFields, id: string, now: string): Order => ({
  id,
  ...fields,
  statusAt: now,
  createdAt: now,
  updatedAt: now,
})
function edited({ id, source, createdAt, status, statusAt, statusBy }: Order, fields: OrderFields, now: string): Order {
  const changed = fields.status !== status
  return {
    id,
    source,
    createdAt,
    ...fields,
    statusAt: changed ? now : statusAt,
    statusBy: changed ? undefined : statusBy,
    updatedAt: now,
  }
}
const row = (o: Order) => ({
  id: o.id,
  item: o.item,
  status: o.status,
  store: o.store ?? null,
  eta: o.eta ?? null,
  etaLatest: o.etaLatest ?? null,
  carrier: o.carrier ?? null,
  tracking: o.tracking ?? null,
  trackingUrl: o.trackingUrl ?? null,
  orderNumber: o.orderNumber ?? null,
  orderUrl: o.orderUrl ?? null,
  notes: o.notes ?? null,
  statusAt: o.statusAt ?? null,
  statusBy: o.statusBy ?? null,
})

const useOrderList = backendConfigured
  ? liveList('orders', 'Order', () => client!.models.Order.observeQuery(paged()), mapRows(toOrder))
  : localList(() => mockOrders(new Date()))
const useOrderEdits = listEdits<Order, OrderFields>({
  label: orderLabel,
  newItem: newOrder,
  edit: edited,
  create: (o) => client!.models.Order.create(row(o)),
  update: (o) => client!.models.Order.update(row(o)),
  remove: (id) => client!.models.Order.delete({ id }),
})

export function useOrders(): OrdersApi {
  const { items, ready, write } = useOrderList()
  const edits = useOrderEdits({ items, write })
  const setStatus = useCallback(
    (id: string, status: OrderStatus, statusAt?: string) => {
      const order = items.find((r) => r.id === id)
      if (!order) return
      const now = new Date().toISOString()
      const at = statusAt ?? now
      void write(
        id,
        { ...order, status, statusAt: at, statusBy: undefined, updatedAt: now },
        `mark “${orderLabel(order)}” ${statusLabel(status).toLowerCase()}`,
        () => client!.models.Order.update({ id, status, statusAt: at, statusBy: null }),
      )
    },
    [items, write],
  )
  return { orders: items, ready, ...edits, setStatus }
}
