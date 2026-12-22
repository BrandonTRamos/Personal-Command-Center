import { useTabMotion } from '../lib/useTabMotion'
import { useMemo, useState } from 'react'
import type { Order, OrderStatus } from '../data/types'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import { CheckIcon, ChevronLeftIcon, PackageIcon, PlusIcon } from '../components/Icons'
import { RowOpen } from '../components/Linkify'
import { NavTitle } from '../components/NavTitle'
import { OrderActions } from '../components/OrderActions'
import { OrderSheet } from '../components/OrderSheet'
import { SwipeRow } from '../components/SwipeRow'
import { toISODate } from '../lib/dates'
import { useUndoWindow } from '../lib/useJustDone'
import { useNow } from '../lib/now'
import {
  arrivalLabel,
  deliveryProgress,
  doneOrders,
  isOpenStatus,
  orderLabel,
  orderRowText,
  ordersByArrival,
  ordersSummary,
  orderTiming,
  statusLabel,
  type ArrivalGroup,
} from '../lib/orders'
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

export function Orders({
  desktop = false,
  onBack,
  open,
}: {
  desktop?: boolean
  onBack?: () => void
  open?: { id: string } | null
}) {
  const api = useOrders()
  const now = useNow()
  const today = toISODate(now)
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const [view, setView] = useState<'open' | 'done'>('open')
  const { content: motionRef, onClickCapture } = useTabMotion(view)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const { value: arrived, remember: setArrived, forget: forgetArrived } = useUndoWindow<Order>()
  const [opened, setOpened] = useState<object | null>(null)
  if (open && open !== opened && api.ready) {
    setOpened(open)
    const order = api.orders.find((o) => o.id === open.id)
    if (order) {
      setView(isOpenStatus(order.status) ? 'open' : 'done')
      setFocusedId(order.id)
      setEditing({ id: order.id })
    }
  }
  const editOrder = editing?.id ? api.orders.find((o) => o.id === editing.id) : undefined
  const deleteOrder = api.orders.find((o) => o.id === deleteId)

  const groups = useMemo(() => ordersByArrival(api.orders, today), [api.orders, today])
  const done = useMemo(() => doneOrders(api.orders), [api.orders])
  const visible = !desktop ? [] : view === 'done' ? done : groups.flatMap((group) => group.orders)
  const selected = visible.find((order) => order.id === focusedId) ?? visible[0]
  const openCount = groups.reduce((n, g) => n + g.orders.length, 0)

  const markArrived = (order: Order) => {
    api.setStatus(order.id, 'arrived')
    setArrived(order)
  }
  const undoArrived = () => {
    if (arrived) {
      api.setStatus(arrived.id, arrived.status, arrived.statusAt)
      forgetArrived()
    }
  }

  const summary = api.ready ? ordersSummary(api.orders, today) : 'Loading…'
  const row = (order: Order, group?: ArrivalGroup) => (
    <OrderRow
      key={order.id}
      order={order}
      now={now}
      group={group}
      selected={selected?.id === order.id}
      onFocus={desktop ? () => setFocusedId(order.id) : undefined}
      onOpen={() => {
        if (desktop) setFocusedId(order.id)
        setEditing({ id: order.id })
      }}
      onArrived={() => markArrived(order)}
    />
  )

  return (
    <>
      {!desktop && <NavTitle title="Orders" shown={!titleInView} />}
      <div className={desktop ? 'orders orders-desktop' : 'screen orders'}>
        {!desktop && onBack && (
          <div className="destination-back">
            <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
              <ChevronLeftIcon size={17} />
              More
            </button>
            <SearchButton />
          </div>
        )}
        <header className="destination-header">
          <div>
            <h1 ref={titleRef}>Orders</h1>
            <p>{summary}</p>
          </div>
          <button
            type="button"
            className={desktop ? 'btn primary' : 'icon-btn solid'}
            aria-label="New order"
            onClick={() => setEditing({ id: null })}
          >
            <PlusIcon />
            {desktop && 'Add order'}
          </button>
        </header>

        <div className="orders-layout">
          <div className="orders-feed">
            <div onClickCapture={onClickCapture} className="segmented destination-tabs" role="group" aria-label="Show">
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

            <div ref={motionRef} className="orders-feed">
              {view === 'open' &&
                (groups.length > 0
                  ? groups.map((group) => (
                      <section
                        key={group.id}
                        className="card order-group"
                        data-group={group.id}
                        aria-label={group.label}
                      >
                        <h2>{group.label}</h2>
                        {group.orders.map((order) => row(order, group.id))}
                      </section>
                    ))
                  : api.ready && (
                      <div className="empty">
                        Nothing on the way. Tap + to track an order; agents can add them from your email too.
                      </div>
                    ))}

              {view === 'done' &&
                (done.length > 0 ? (
                  <div className="card order-group">
                    {done.map((order) =>
                      desktop ? (
                        row(order)
                      ) : (
                        <SwipeRow
                          key={order.id}
                          className="order-swipe-content"
                          left={{ label: 'Delete', onSwipe: () => setDeleteId(order.id) }}
                        >
                          {row(order)}
                        </SwipeRow>
                      ),
                    )}
                  </div>
                ) : (
                  api.ready && <div className="empty">Orders you mark arrived, returned or cancelled show here.</div>
                ))}
            </div>
          </div>
          {selected && <DeliveryDetails order={selected} now={now} onArrived={() => markArrived(selected)} />}
        </div>
      </div>

      {editing && (editing.id === null || editOrder) && (
        <OrderSheet
          key={editing.id ?? 'new'}
          order={editOrder}
          onSave={(fields) => (editOrder ? api.update(editOrder.id, fields) : api.add(fields))}
          onArrived={
            editOrder
              ? () => {
                  setEditing(null)
                  markArrived(editOrder)
                }
              : undefined
          }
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

const illustrations: [RegExp, string, string][] = [
  [/\b(headphones?|headsets?)\b/i, headset, 'headset'],
  [/\b(bookshelf|bookcase|shelving)\b/i, shelf, 'shelf'],
  [/\b(shoes?|sneakers?|trainers?)\b/i, shoe, 'shoe'],
  [/\bcoffee beans?\b/i, coffee, 'coffee'],
  [/\bphone case\b/i, phone, 'phone'],
]

function ParcelArt({ item }: { item: string }) {
  const illustration = illustrations.find(([pattern]) => pattern.test(item))
  return (
    <span className="parcel-art" data-kind={illustration?.[2]} aria-hidden="true">
      {illustration ? <img src={illustration[1]} alt="" /> : <PackageIcon size={32} />}
    </span>
  )
}

const OrderPill = ({ status }: { status: OrderStatus }) => (
  <span className="order-pill">
    <span className="order-dot" />
    {statusLabel(status)}
  </span>
)
const storeLine = (order: Order) =>
  [order.store, order.orderNumber && `#${order.orderNumber}`].filter(Boolean).join(' · ')

function DeliveryDetails({ order, now, onArrived }: { order: Order; now: Date; onArrived: () => void }) {
  const timing = orderTiming(order, now),
    open = isOpenStatus(order.status),
    { stages, current } = deliveryProgress(order.status)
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
        <small>{open ? (timing.late ? 'Original estimate' : 'Estimated delivery') : 'Status'}</small>
        <strong data-late={timing.late}>{timing.text}</strong>
      </div>
      <ol aria-label="Delivery progress">
        {stages.map((status, index) => (
          <li key={status} data-reached={index <= current} aria-current={status === order.status ? 'step' : undefined}>
            <span>{index <= current && <CheckIcon size={13} />}</span>
            <div>
              <b>{statusLabel(status)}</b>
              {index === current && order.carrier && <small>{order.carrier}</small>}
            </div>
          </li>
        ))}
      </ol>
      {open && (
        <button className="btn primary" type="button" onClick={onArrived}>
          <CheckIcon size={17} />
          Mark arrived
        </button>
      )}
    </aside>
  )
}

function OrderRow({
  order,
  now,
  group,
  selected,
  onFocus,
  onOpen,
  onArrived,
}: {
  order: Order
  now: Date
  /** Its group in On the way. Done orders have none. */
  group?: ArrivalGroup
  selected: boolean
  onFocus?: () => void
  onOpen: () => void
  onArrived: () => void
}) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Only notes that focus reached the row's own buttons, to show that order's details.
    <article className="order-row" onFocus={onFocus} data-selected={selected} aria-label={orderLabel(order)}>
      <RowOpen onOpen={onOpen}>
        <span className="order-line">
          <ParcelArt item={order.item} />
          <span className="order-copy">
            <strong className="order-item">{order.item}</strong>
            <span className="order-detail">{orderRowText(order, now)}</span>
          </span>
          {group && <span className="order-when">{arrivalLabel(order, toISODate(now))}</span>}
        </span>
      </RowOpen>
      {group && group !== 'coming' && <OrderActions order={order} onArrived={onArrived} strong={group === 'late'} />}
    </article>
  )
}
