import { HIDDEN_AMOUNT } from '../lib/hideAmounts'
import { formatMoney } from '../lib/netWorth'

/** A dollar amount on the Net worth page, or dots while amounts are hidden (read out as "Amount hidden"). */
export function Money({ amount, hidden }: { amount: number; hidden: boolean }) {
  if (!hidden) return <>{formatMoney(amount)}</>
  return (
    <>
      <span aria-hidden="true">{HIDDEN_AMOUNT}</span>
      <span className="sr-only">Amount hidden</span>
    </>
  )
}
