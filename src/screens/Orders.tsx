import { useEffect, useMemo, useState } from 'react'
import type { Order, OrderStatus } from '../data/types'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import { ArrowUpRightIcon, CheckSquareIcon, ChevronLeftIcon, ClockIcon, PlusIcon, SparkIcon, TruckIcon } from '../components/Icons'
import { RowOpen } from '../components/Linkify'
import { NavTitle } from '../components/NavTitle'
import { OrderSheet } from '../components/OrderSheet'
import { SwipeRow } from '../components/SwipeRow'
import { toISODate } from '../lib/dates'
import { linkAttrs } from '../lib/links'
import { useNow } from '../lib/now'
import {
  doneOrders,
  OPEN_ORDER,
  orderLabel,
  ordersSummary,
  orderTiming,
  outstandingGroups,
  statusLabel,
  trackingHref,
  isOpenStatus,
} from '../lib/orders'
import { isAppleMobile } from '../lib/platform'
import { useInView } from '../lib/useInView'
import { useOrders } from '../lib/useOrders'
import { SearchButton } from '../components/SearchButton'

type Props = {
  desktop?: boolean
  /** Phone: back to More. */
  onBack?: () => void
  /** An order picked in search: opened once the list has loaded (a new object opens it again). */
  open?: { id: string } | null
}

const UNDO_MS = 8000

/** More > Orders: what's on the way, grouped and coloured by status, with when each should arrive. */
export function Orders({ desktop = false, onBack, open }: Props) {
  const api = useOrders()
  const now = useNow()
  const today = toISODate(now)
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const [view, setView] = useState<'open' | 'done'>('open')
  // A status tile picked to show only that group.
  const [filter, setFilter] = useState<OrderStatus | null>(null)
  // The sheet: a new order (null id) or the one being edited.
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  // The order just marked arrived, as it was, for Undo.
  const [arrived, setArrived] = useState<Order | null>(null)
  // The order picked in search, opened once on the view that lists it (On the way / Done).
  const [opened, setOpened] = useState<object | null>(null)
  if (open && open !== opened && api.ready) {
    setOpened(open)
    const order = api.orders.find((o) => o.id === open.id)
    if (order) {
      setFilter(null)
      setView(isOpenStatus(order.status) ? 'open' : 'done')
      setEditing({ id: order.id })
    }
  }
  const editOrder = editing?.id ? api.orders.find((o) => o.id === editing.id) : undefined
  const deleteOrder = api.orders.find((o) => o.id === deleteId)

  const groups = useMemo(() => outstandingGroups(api.orders), [api.orders])
  const done = useMemo(() => doneOrders(api.orders), [api.orders])
  const shown = filter ? groups.filter((g) => g.status === filter) : groups
  const count = (status: OrderStatus) => groups.find((g) => g.status === status)?.orders.length ?? 0
  const openCount = groups.reduce((n, g) => n + g.orders.length, 0)


  useEffect(() => {
    if (!arrived) return
    const timer = window.setTimeout(() => setArrived(null), UNDO_MS)
    return () => window.clearTimeout(timer)
  }, [arrived])

  const markArrived = (order: Order) => {
    api.setStatus(order.id, 'arrived')
    setArrived(order)
  }

  const undoArrived = () => {
    if (!arrived) return
    api.setStatus(arrived.id, arrived.status, arrived.statusAt)
    setArrived(null)
  }

  const summary = api.ready ? ordersSummary(api.orders, today) : 'Loading…'
  const card = (order: Order) => (
    <OrderCard
      key={order.id}
      order={order}
      now={now}
      onOpen={() => setEditing({ id: order.id })}
      onArrived={isOpenStatus(order.status) ? () => markArrived(order) : undefined}
    />
  )

  return (
    <>
      {!desktop && <NavTitle title="Orders" shown={!titleInView} />}
      <div className={desktop ? 'dt-content orders-desktop' : 'screen stack-18'}>
        {!desktop && onBack && (
          <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
            <ChevronLeftIcon size={20} />
            More
          </button>
        )}
        <header className={desktop ? 'dt-head' : 'screen-head'}>
          <div className="stack-6">
            {desktop && <div className="eyebrow-date">{summary}</div>}
            <h1 ref={titleRef} className="title">
              Orders
            </h1>
            {!desktop && <div className="muted-13">{summary}</div>}
          </div>
          <div className="screen-top-actions">
            <button type="button" className="icon-btn solid" aria-label="New order" onClick={() => setEditing({ id: null })}>
              <PlusIcon />
            </button>
            <SearchButton />
          </div>
        </header>

        <div className="segmented" role="group" aria-label="Show">
          <button type="button" aria-pressed={view === 'open'} onClick={() => setView('open')}>
            On the way{openCount ? ` · ${openCount}` : ''}
          </button>
          <button type="button" aria-pressed={view === 'done'} onClick={() => setView('done')}>
            Done{done.length ? ` · ${done.length}` : ''}
          </button>
        </div>

        {arrived && (
          <div className="task-undo" role="status">
            <span>Arrived: “{orderLabel(arrived)}”</span>
            <button type="button" onClick={undoArrived}>
              Undo
            </button>
          </div>
        )}

        {view === 'open' && openCount > 0 && (
          <div className="order-tiles" role="group" aria-label="Filter by status">
            {OPEN_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                className="order-tile"
                data-order-status={status}
                aria-pressed={filter === status}
                disabled={count(status) === 0 && filter !== status}
                onClick={() => setFilter((f) => (f === status ? null : status))}
              >
                <strong>{count(status)}</strong>
                <span>
                  <span className="order-dot" />
                  {statusLabel(status)}
                </span>
              </button>
            ))}
          </div>
        )}

        {view === 'open' &&
          (shown.length > 0 ? (
            shown.map((group) => (
              <section key={group.status} className="stack-10" aria-label={group.label}>
                <h2 className="group-head order-group-head" data-order-status={group.status}>
                  <span className="order-dot" />
                  {group.label} · {group.orders.length}
                </h2>
                <div className="order-list">{group.orders.map(card)}</div>
              </section>
            ))
          ) : (
            api.ready && (
              <div className="empty">
                {filter ? (
                  <>
                    Nothing {statusLabel(filter).toLowerCase()} right now.{' '}
                    <button type="button" className="link-btn order-show-all" onClick={() => setFilter(null)}>
                      Show all
                    </button>
                  </>
                ) : (
                  'Nothing on the way. Tap + to track an order; agents can add them from your email too.'
                )}
              </div>
            )
          ))}

        {view === 'done' &&
          (done.length > 0 ? (
            <div className="order-list">
              {done.map((order) => desktop ? card(order) : (
                <SwipeRow key={order.id} className="order-swipe-content" left={{ label: 'Delete', onSwipe: () => setDeleteId(order.id) }}>
                  {card(order)}
                </SwipeRow>
              ))}
            </div>
          ) : (
            api.ready && <div className="empty">Orders you mark arrived, returned or cancelled show here.</div>
          ))}
      </div>

      {editing && (editing.id === null || editOrder) && (
        <OrderSheet
          key={editing.id ?? 'new'}
          order={editOrder}
          onSave={(fields) => (editOrder ? api.update(editOrder.id, fields) : api.add(fields))}
          onClose={() => setEditing(null)}
          onDelete={
            editOrder
              ? () => {
                  setEditing(null)
                  setDeleteId(editOrder.id)
                }
              : undefined
          }
        />
      )}
      {deleteOrder && (
        <ConfirmDeleteSheet
          title="Delete this order?"
          message={`“${orderLabel(deleteOrder)}” will be removed from every device. This can't be undone.`}
          onConfirm={() => {
            api.remove(deleteOrder.id)
            setDeleteId(null)
          }}
          onClose={() => setDeleteId(null)}
        />
      )}
    </>
  )
}

type CardProps = { order: Order; now: Date; onOpen: () => void; onArrived?: () => void }

/** One order: item and status pill, store and order number, when it arrives, and Track / Mark arrived. */
function OrderCard({ order, now, onOpen, onArrived }: CardProps) {
  const timing = orderTiming(order, now)
  const track = trackingHref(order)
  const from = [order.store, order.orderNumber && `#${order.orderNumber}`].filter(Boolean).join(' · ')
  const shipping = [order.carrier, order.tracking].filter(Boolean).join(' · ')
  return (
    <article className="card order-card" data-order-status={order.status} aria-label={orderLabel(order)}>
      <RowOpen onOpen={onOpen}>
        <span className="order-head">
          <span className="order-item">{order.item}</span>
          <span className="order-pill" data-order-status={order.status}>
            <span className="order-dot" />
            {statusLabel(order.status)}
          </span>
        </span>
        {from && <span className="order-from">{from}</span>}
        <span className="order-eta" data-late={timing.late}>
          <ClockIcon size={14} />
          {timing.text}
        </span>
        {(shipping || order.source) && (
          <span className="order-meta">
            {order.source && (
              <span className="order-source">
                <SparkIcon size={12} />
                {order.source}
              </span>
            )}
            {shipping && (
              <span className="order-shipping">
                <TruckIcon size={13} />
                {shipping}
              </span>
            )}
          </span>
        )}
      </RowOpen>
      {(track || order.orderUrl || onArrived) && (
        <footer className="order-foot">
          {track ? (
            <a className="order-action" {...linkAttrs(track, isAppleMobile())}>
              <ArrowUpRightIcon size={15} />
              Track
            </a>
          ) : (
            order.orderUrl && (
              <a className="order-action" {...linkAttrs(order.orderUrl, isAppleMobile())}>
                <ArrowUpRightIcon size={15} />
                View order
              </a>
            )
          )}
          {onArrived && (
            <button type="button" className="order-action order-arrived" aria-label={`Mark “${orderLabel(order)}” arrived`} onClick={onArrived}>
              <CheckSquareIcon size={15} />
              Mark arrived
            </button>
          )}
        </footer>
      )}
    </article>
  )
}
