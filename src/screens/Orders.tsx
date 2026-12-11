import { useEffect, useMemo, useState } from 'react'
import type { Order, OrderStatus } from '../data/types'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import { ArrowUpRightIcon, CheckSquareIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, PackageIcon, PlusIcon, SparkIcon, TruckIcon } from '../components/Icons'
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
import './house-orders.css'
import './orders.css'
import headset from './order-headset.svg'
import shelf from './order-shelf.svg'
import shoe from './order-shoe.svg'
import coffee from './order-coffee.svg'
import phone from './order-phone.svg'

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
  // Desktop keeps the last focused parcel in view while its edit sheet is open.
  const [focusedId, setFocusedId] = useState<string | null>(null)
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
      setFocusedId(order.id)
      setEditing({ id: order.id })
    }
  }
  const editOrder = editing?.id ? api.orders.find((o) => o.id === editing.id) : undefined
  const deleteOrder = api.orders.find((o) => o.id === deleteId)

  const groups = useMemo(() => outstandingGroups(api.orders), [api.orders])
  const done = useMemo(() => doneOrders(api.orders), [api.orders])
  const shown = filter ? groups.filter((g) => g.status === filter) : groups
  const visible = !desktop ? [] : view === 'done' ? done : shown.flatMap(group => group.orders)
  const selected = visible.find(order => order.id === focusedId) ?? visible[0]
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
      selected={selected?.id === order.id}
      onFocus={desktop ? () => setFocusedId(order.id) : undefined}
      onOpen={() => {
        if (desktop) setFocusedId(order.id)
        setEditing({ id: order.id })
      }}
      onArrived={isOpenStatus(order.status) ? () => markArrived(order) : undefined}
    />
  )

  return (
    <>
      {!desktop && <NavTitle title="Orders" shown={!titleInView} />}
      <div className={desktop ? 'orders orders-desktop' : 'screen orders'}>
        {!desktop && onBack && (
          <div className="destination-back">
            <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
              <ChevronLeftIcon size={17} />More
            </button>
            <SearchButton />
          </div>
        )}
        <header className="destination-header">
          <div><h1 ref={titleRef}>Orders</h1><p>{summary}</p></div>
          <button type="button" className={desktop ? 'btn primary' : 'icon-btn solid'} aria-label="New order" onClick={() => setEditing({ id: null })}>
            <PlusIcon />{desktop && 'Add order'}
          </button>
        </header>

        <div className="orders-layout">
          <div className="orders-feed">
            <div className="segmented destination-tabs" role="group" aria-label="Show">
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
                    <span>{statusLabel(status)}</span>
                  </button>
                ))}
              </div>
            )}

            {view === 'open' &&
              (shown.length > 0 ? (
                shown.map((group) => (
                  <section key={group.status} aria-label={group.label}>
                    <h2 className="sr-only">{group.label} · {group.orders.length}</h2>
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
          {selected && <DeliveryDetails order={selected} now={now} onArrived={() => markArrived(selected)} />}
        </div>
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

// Local illustrations for broad product categories. No image URLs or product lookups.
const illustrations: [RegExp, string, string][] = [
  [/\b(headphones?|headsets?)\b/i, headset, 'headset'],
  [/\b(bookshelf|bookcase|shelving)\b/i, shelf, 'shelf'],
  [/\b(shoes?|sneakers?|trainers?)\b/i, shoe, 'shoe'],
  [/\bcoffee beans?\b/i, coffee, 'coffee'],
  [/\bphone case\b/i, phone, 'phone'],
]

function ParcelArt({ item }: { item: string }) {
  const illustration = illustrations.find(([pattern]) => pattern.test(item))
  return <span className="parcel-art" data-kind={illustration?.[2]} aria-hidden="true">
    {illustration ? <img src={illustration[1]} alt="" /> : <PackageIcon size={32} />}
  </span>
}

function OrderPill({ status }: { status: OrderStatus }) {
  return <span className="order-pill"><span className="order-dot" />{statusLabel(status)}</span>
}

const storeLine = (order: Order) => [order.store, order.orderNumber && `#${order.orderNumber}`].filter(Boolean).join(' · ')

// The rail illustrates progress, not a log of carrier events. Only the current status has metadata.
function DeliveryDetails({ order, now, onArrived }: { order: Order; now: Date; onArrived: () => void }) {
  const timing = orderTiming(order, now)
  const open = isOpenStatus(order.status)
  const stages: OrderStatus[] = order.status === 'returned' || order.status === 'cancelled'
    ? ['ordered', order.status]
    : ['ordered', order.status === 'delayed' ? 'delayed' : 'shipped', 'out_for_delivery', 'arrived']
  const current = stages.indexOf(order.status)
  return (
    <aside className="card delivery-details" aria-label="Delivery details" data-order-status={order.status}>
      <h2>Delivery details</h2>
      <div className="delivery-focus">
        <ParcelArt item={order.item} />
        <div>
          <OrderPill status={order.status} />
          <h3>{order.item}</h3>
          <small>{storeLine(order)}</small>
        </div>
      </div>
      <div className="delivery-estimate">
        <small>{open ? timing.late ? 'Original estimate' : 'Estimated delivery' : 'Status'}</small>
        <strong data-late={timing.late}>{timing.text}</strong>
      </div>
      <ol aria-label="Delivery progress">
        {stages.map((status, index) => (
          <li key={status} data-reached={index <= current} aria-current={status === order.status ? 'step' : undefined}>
            <span>{index <= current && <CheckIcon size={13} />}</span>
            <div><b>{statusLabel(status)}</b>{index === current && order.carrier && <small>{order.carrier}</small>}</div>
          </li>
        ))}
      </ol>
      {open && <button className="btn primary" type="button" onClick={onArrived}><CheckIcon size={17} />Mark arrived</button>}
    </aside>
  )
}

type CardProps = {
  order: Order
  now: Date
  selected: boolean
  onFocus?: () => void
  onOpen: () => void
  onArrived?: () => void
}

function OrderCard({ order, now, selected, onFocus, onOpen, onArrived }: CardProps) {
  const timing = orderTiming(order, now)
  const track = trackingHref(order)
  const from = storeLine(order)
  const shipping = [order.carrier, order.tracking].filter(Boolean).join(' · ')
  return (
    <article className="card order-card" onFocus={onFocus} data-selected={selected} data-order-status={order.status} aria-label={orderLabel(order)}>
      <RowOpen onOpen={onOpen}>
        <span className="order-head">
          <ParcelArt item={order.item} />
          <span className="order-copy">
            {from && <span className="order-from">{from}</span>}
            <strong className="order-item">{order.item}</strong>
            <span className="order-detail">
              <OrderPill status={order.status} />
              <span data-late={timing.late}>{timing.text}</span>
            </span>
          </span>
          <ChevronRightIcon size={17} />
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
