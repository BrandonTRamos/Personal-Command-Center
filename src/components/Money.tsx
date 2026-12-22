import { HIDDEN_AMOUNT } from '../lib/hideAmounts'
import { formatMoney } from '../lib/netWorth'

const Hidden = () => (
  <>
    <span aria-hidden="true">{HIDDEN_AMOUNT}</span>
    <span className="sr-only">Amount hidden</span>
  </>
)

/** A dollar amount on the Net worth page, or dots while amounts are hidden (read out as "Amount hidden"). */
export function Money({ amount, hidden }: { amount: number; hidden: boolean }) {
  return hidden ? <Hidden /> : <>{formatMoney(amount)}</>
}

/** The page's total: its cents are smaller and quieter, and a screen reader hears one amount. */
export function TotalMoney({ amount, hidden }: { amount: number; hidden: boolean }) {
  if (hidden) return <Hidden />
  const text = formatMoney(amount)
  const [whole, cents] = text.split('.')
  return (
    <>
      <span aria-hidden="true">
        {whole}
        {cents && (
          <>
            <wbr />
            <span className="money-cents">.{cents}</span>
          </>
        )}
      </span>
      <span className="sr-only">{text}</span>
    </>
  )
}
