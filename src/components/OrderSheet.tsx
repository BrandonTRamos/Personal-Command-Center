import { useState, type SubmitEvent } from 'react'
import type { Order, OrderStatus } from '../data/types'
import {
  APP_ORDER_NAMES,
  checkOrder,
  isOpenStatus,
  ORDER_CARRIER_MAX,
  ORDER_ITEM_MAX,
  ORDER_NOTES_MAX,
  ORDER_NUMBER_MAX,
  ORDER_STATUSES,
  ORDER_STORE_MAX,
  ORDER_TRACKING_MAX,
  ORDER_URL_MAX,
  orderMeta,
  statusLabel,
  type OrderFields,
} from '../lib/orders'
import { useNow } from '../lib/now'
import { OrderActions } from './OrderActions'
import { Sheet, SaveActions } from './Sheet'

type Props = {
  order?: Order
  onSave: (fields: OrderFields) => void
  onArrived?: () => void
  onClose: () => void
  onDelete?: () => void
}
type Draft = Record<Exclude<keyof OrderFields, 'status'>, string>

const draftOf = (order?: Order): Draft => ({
  item: order?.item ?? '',
  store: order?.store ?? '',
  eta: order?.eta ?? '',
  etaLatest: order?.etaLatest ?? '',
  carrier: order?.carrier ?? '',
  tracking: order?.tracking ?? '',
  trackingUrl: order?.trackingUrl ?? '',
  orderNumber: order?.orderNumber ?? '',
  orderUrl: order?.orderUrl ?? '',
  notes: order?.notes ?? '',
})

export function OrderSheet({ order, onSave, onArrived, onClose, onDelete }: Props) {
  const now = useNow()
  const [initial] = useState(() => ({ draft: draftOf(order), status: order?.status ?? 'ordered' }))
  const [draft, setDraft] = useState<Draft>(initial.draft)
  const [status, setStatus] = useState<OrderStatus>(initial.status)
  const edited =
    status !== initial.status ||
    (Object.keys(draft) as (keyof Draft)[]).some((key) => draft[key] !== initial.draft[key])
  const check = checkOrder({ ...draft, status }, APP_ORDER_NAMES)
  const set = (key: keyof Draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }))

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!check.ok) return
    onSave(check.fields)
    onClose()
  }

  const text = (key: keyof Draft, label: string, max: number, placeholder = 'Optional', type = 'text') => (
    <label className="field-label">
      {label}
      <input
        className="field"
        type={type}
        placeholder={placeholder}
        maxLength={max}
        value={draft[key]}
        onChange={set(key)}
      />
    </label>
  )

  return (
    <Sheet label={order ? 'Edit order' : 'New order'} onClose={onClose} onSubmit={submit}>
      <h2>{order ? 'Order' : 'New order'}</h2>
      {order && onArrived && (
        <>
          {/* Mark arrived saves only the status, so it waits rather than dropping unsaved edits. */}
          <OrderActions order={order} onArrived={onArrived} arrivedDisabled={edited} />
          {edited && isOpenStatus(order.status) && (
            <p className="field-hint order-hint">Save your changes before marking this arrived.</p>
          )}
        </>
      )}
      <input
        className="field"
        type="text"
        placeholder="What did you order?"
        aria-label="Item"
        autoFocus={!order}
        maxLength={ORDER_ITEM_MAX}
        value={draft.item}
        onChange={set('item')}
      />
      {text('store', 'Store', ORDER_STORE_MAX, 'e.g. Amazon')}

      <div className="field-label">
        Status
        <div className="order-status-picker" role="radiogroup" aria-label="Status">
          {ORDER_STATUSES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={status === s.id}
              className="order-status-option"
              data-order-status={s.id}
              onClick={() => setStatus(s.id)}
            >
              <span className="order-dot" />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="order-pair">
        <label className="field-label">
          Arrives
          <input
            className="field"
            type="date"
            value={draft.eta}
            // No date, no window: Latest is disabled then, so it's cleared here.
            onChange={(e) => {
              const eta = e.target.value
              setDraft((d) => ({ ...d, eta, etaLatest: eta ? d.etaLatest : '' }))
            }}
            onClick={(e) => e.currentTarget.showPicker?.()}
          />
        </label>
        <label className="field-label">
          Latest
          <input
            className="field"
            type="date"
            min={draft.eta || undefined}
            disabled={!draft.eta}
            value={draft.etaLatest}
            onChange={set('etaLatest')}
            onClick={(e) => e.currentTarget.showPicker?.()}
          />
        </label>
      </div>
      <p className="field-hint order-hint">Set Latest when the store gives a window, like Nov 18 – 20.</p>

      <div className="order-pair">
        {text('carrier', 'Carrier', ORDER_CARRIER_MAX, 'e.g. UPS')}
        {text('tracking', 'Tracking number', ORDER_TRACKING_MAX)}
      </div>
      {text('trackingUrl', 'Tracking link', ORDER_URL_MAX, 'Not needed for UPS, USPS, FedEx, DHL', 'url')}
      {text('orderNumber', 'Order number', ORDER_NUMBER_MAX)}
      {text('orderUrl', 'Order link', ORDER_URL_MAX, 'Optional', 'url')}
      <label className="field-label">
        Notes
        <textarea
          className="field"
          rows={3}
          placeholder="Optional"
          maxLength={ORDER_NOTES_MAX}
          value={draft.notes}
          onChange={set('notes')}
        />
      </label>

      {!check.ok && draft.item.trim() && (
        <p className="field-hint order-error" role="alert">
          {check.error}
        </p>
      )}
      {order && (
        <p className="muted-13">
          Added by {orderMeta(order, now)}
          {order.statusAt && order.status === status && (
            <>
              {' '}
              · {statusLabel(order.status)}{' '}
              {new Date(order.statusAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </>
          )}
        </p>
      )}
      <SaveActions onClose={onClose} onDelete={onDelete} disabled={!check.ok}>
        {order ? 'Save' : 'Add order'}
      </SaveActions>
    </Sheet>
  )
}
