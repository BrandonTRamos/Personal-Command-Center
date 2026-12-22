import type { Order } from '../data/types'
import { linkAttrs } from '../lib/links'
import { isOpenStatus, orderLabel, orderLink } from '../lib/orders'
import { isAppleMobile } from '../lib/platform'
import { ArrowUpRightIcon, CheckIcon, TruckIcon } from './Icons'

type Props = {
  order: Order
  onArrived: () => void
  /** Fill in the link, for an order that needs a look. */
  strong?: boolean
  arrivedDisabled?: boolean
}

/** Track (or View order) and Mark arrived, for an order's row and its sheet. */
export function OrderActions({ order, onArrived, strong, arrivedDisabled }: Props) {
  const link = orderLink(order),
    open = isOpenStatus(order.status)
  if (!link && !open) return null
  return (
    <div className="order-actions">
      {link && (
        <a className={strong ? 'btn primary' : 'btn'} {...linkAttrs(link.href, isAppleMobile())}>
          {link.label === 'Track' ? <TruckIcon size={17} /> : <ArrowUpRightIcon size={17} />}
          {link.label}
        </a>
      )}
      {open && (
        <button
          type="button"
          className="btn"
          aria-label={`Mark “${orderLabel(order)}” arrived`}
          disabled={arrivedDisabled}
          onClick={onArrived}
        >
          <CheckIcon size={17} />
          Mark arrived
        </button>
      )}
    </div>
  )
}
