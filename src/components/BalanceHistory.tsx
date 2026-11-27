import { useId, useState, type KeyboardEvent } from 'react'
import type { Account, Balance, HoldingsRecord } from '../data/types'
import { shownMoney } from '../lib/hideAmounts'
import { correctionWarning, holdingLines, holdingsFor, replacesText } from '../lib/holdings'
import { balanceHistory, correctBalance, formatMoney, recordedBy } from '../lib/netWorth'
import { chartDay } from '../lib/netWorthChart'
import { HoldingsList } from './HoldingsList'

type Props = {
  account: Account
  accounts: Account[]
  balances: Balance[]
  /** Loaded Holdings records: a "Fidelity file" entry with Holdings shows that day's when opened. */
  holdings?: HoldingsRecord[]
  today: string
  /** Hide amounts: each entry's amount as dots, and the editor starts empty instead of showing it. */
  hidden?: boolean
  onBalance: (balance: Balance, replaces?: Balance) => void
  onDelete: (balance: Balance) => void
}

/** How many Balances show before "Show all", so a long history doesn't push the Account's details far down. */
const SHOWN = 5

/**
 * The Account sheet's Balance history, newest first: the date, who recorded it and the amount. Tapping one opens it
 * to correct its amount or day, or delete it; each change is saved at once (not with the sheet's Save). One from a
 * Fidelity file opens with that day's Holdings, and says first that changing or deleting it removes them.
 */
export function BalanceHistory({ account, accounts, balances, holdings = [], today, hidden = false, onBalance, onDelete }: Props) {
  const history = balanceHistory(account.id, balances)
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  if (!history.length) return null
  const shown = all ? history : history.slice(0, SHOWN)
  return (
    <section className="balance-history" aria-label="Balance history">
      <h3 className="field-label">Balance history</h3>
      <ul className="balance-history-list">
        {shown.map((b) =>
          open === b.id ? (
            <BalanceEditor
              key={b.id}
              balance={b}
              accounts={accounts}
              balances={balances}
              holdings={holdings}
              today={today}
              hidden={hidden}
              onSave={(saved, replaces, removes) => {
                if (removes) onDelete(removes)
                onBalance(saved, replaces)
                setOpen(null)
              }}
              onDelete={() => {
                onDelete(b)
                setOpen(null)
              }}
              onCancel={() => setOpen(null)}
            />
          ) : (
            <li key={b.id}>
              <button type="button" className="balance-entry" aria-label={`${chartDay(b.date, today)}, ${hidden ? 'amount hidden' : formatMoney(b.amount)}, by ${recordedBy(b)}. Edit`} onClick={() => setOpen(b.id)}>
                <span className="balance-entry-text">
                  <span className="balance-entry-date">{chartDay(b.date, today)}</span>
                  <span className="balance-entry-by">{holdingsFor(b, holdings, balances) ? `${recordedBy(b)} · Holdings` : recordedBy(b)}</span>
                </span>
                <span className="balance-entry-amount" aria-hidden="true">
                  {shownMoney(b.amount, hidden)}
                </span>
              </button>
            </li>
          ),
        )}
      </ul>
      {shown.length < history.length && (
        <button type="button" className="link-btn balance-history-more" onClick={() => setAll(true)}>
          Show all {history.length} balances
        </button>
      )}
    </section>
  )
}

type EditorProps = {
  balance: Balance
  accounts: Account[]
  balances: Balance[]
  holdings: HoldingsRecord[]
  today: string
  hidden: boolean
  onSave: (balance: Balance, replaces: Balance | undefined, removes: Balance | undefined) => void
  onDelete: () => void
  onCancel: () => void
}

function BalanceEditor({ balance, accounts, balances, holdings, today, hidden, onSave, onDelete, onCancel }: EditorProps) {
  const id = useId()
  // With amounts hidden the box starts empty, and left empty keeps the amount (so only the day can be changed).
  const [amount, setAmount] = useState(hidden ? '' : formatMoney(balance.amount).replace('$', ''))
  const [date, setDate] = useState(balance.date)
  const typed = hidden && !amount.trim() ? balance.amount : amount
  const result = correctBalance(balance, { amount: typed, date }, { accounts, balances, today })
  const clash = result.ok && result.removes && result.replaces
  const kept = holdingsFor(balance, holdings, balances)
  const warning = correctionWarning(balance, holdings, balances)
  const save = () => {
    if (result.ok) onSave(result.balance, result.replaces, result.removes)
  }
  // The editor sits inside the sheet's form: Enter saves this entry, not the whole sheet.
  const enter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    save()
  }
  return (
    <li className="balance-editor" aria-label={`Edit the ${chartDay(balance.date, today)} balance`}>
      {kept && <HoldingsList heading={`Holdings · ${chartDay(kept.date, today)}`} lines={holdingLines(kept, hidden)} />}
      {warning && (
        <p className="field-hint account-warning" role="note">
          {warning}
        </p>
      )}
      <div className="balance-editor-fields">
        <label className="field-label" htmlFor={`${id}-amount`}>
          Amount
          <input id={`${id}-amount`} className="field" inputMode="decimal" autoComplete="off" placeholder={hidden ? 'Unchanged' : undefined} value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={enter} autoFocus />
        </label>
        <label className="field-label" htmlFor={`${id}-date`}>
          Date
          <input id={`${id}-date`} className="field" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} onKeyDown={enter} />
        </label>
      </div>
      {!result.ok && (
        <p className="field-hint account-error" role="alert">
          {result.error}
        </p>
      )}
      {clash && <p className="field-hint">{replacesText(result.replaces!, today, hidden, holdings, balances)}</p>}
      <div className="balance-editor-actions">
        <button type="button" className="btn danger-outline" onClick={onDelete}>
          Delete
        </button>
        <span className="balance-editor-spacer" />
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn primary" onClick={save}>
          Save
        </button>
      </div>
    </li>
  )
}
