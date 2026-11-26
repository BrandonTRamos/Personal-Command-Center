import { useId, useState, type SubmitEvent } from 'react'
import type { Account, AccountKind, Balance, UpdateRhythm } from '../data/types'
import {
  ACCOUNT_HELD_AT_MAX,
  ACCOUNT_NAME_MAX,
  APP_ACCOUNT_NAMES,
  balanceOn,
  balanceUpdated,
  checkAccount,
  defaultRhythm,
  KINDS,
  kindChangeWarning,
  kindLabel,
  recordBalance,
  RHYTHMS,
  rhythmOf,
  type AccountFields,
} from '../lib/netWorth'
import { shownMoney } from '../lib/hideAmounts'
import { chartDay } from '../lib/netWorthChart'
import { useSheet } from '../lib/useSheet'
import { BalanceHistory } from './BalanceHistory'
import { Money } from './Money'

const RHYTHM_CHOICES: Record<UpdateRhythm, string> = { 1: 'Month', 3: '3 months', 6: '6 months', 12: 'Year' }

type Props = {
  /** The Account being edited; none for a new one. */
  account?: Account
  accounts: Account[]
  balances: Balance[]
  /** Today in the app's timezone, `YYYY-MM-DD`. */
  today: string
  /** Hide amounts: the current Balance and the history as dots (what's typed in Update balance still shows). */
  hidden?: boolean
  onAdd: (account: Account, first?: Balance) => void
  onUpdate: (id: string, fields: AccountFields) => void
  onBalance: (balance: Balance, replaces?: Balance) => void
  onDeleteBalance: (balance: Balance) => void
  onClose: () => void
}

/**
 * Adds an Account (name, Kind, where it's held and an optional first Balance with its day), or opens one: a new Balance
 * (today unless another day is picked), the Balance history, then its details. Changing the Kind says first that the
 * Account's whole history moves to the other group.
 */
export function AccountSheet({ account, accounts, balances, today, hidden = false, onAdd, onUpdate, onBalance, onDeleteBalance, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  const id = useId()
  const [name, setName] = useState(account?.name ?? '')
  const [kind, setKind] = useState<AccountKind | undefined>(account?.kind)
  const [heldAt, setHeldAt] = useState(account?.heldAt ?? '')
  // The update rhythm follows the Kind's default (monthly, every 6 months for Property) until one is picked.
  const [picked, setPicked] = useState<UpdateRhythm | undefined>(account?.updateEvery)
  const updateEvery = picked ?? defaultRhythm(kind ?? 'retirement')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  // A missing name or Kind is pointed out once Save is tried; a duplicate name shows while typing.
  const [tried, setTried] = useState(false)

  const check = checkAccount({ name, kind, heldAt, updateEvery }, { accounts, id: account?.id }, APP_ACCOUNT_NAMES)
  // A new Account's id is made now, so its first Balance can name it; it isn't in the list yet, so the Balance is
  // checked against it as it will be saved.
  const [newId] = useState(() => crypto.randomUUID())
  const accountId = account?.id ?? newId
  const draft: Account | undefined = check.ok ? { id: accountId, ...check.fields } : undefined
  const balance = amount.trim() ? recordBalance({ accountId, amount, date }, { accounts: draft ? [...accounts.filter((a) => a.id !== accountId), draft] : accounts, balances, today }) : undefined
  const error = !check.ok ? check.error : balance && !balance.ok ? balance.error : undefined
  const shownError = error && (tried || (!check.ok && !!check.existingId) || (balance && !balance.ok && check.ok))

  const history = account ? balances.filter((b) => b.accountId === account.id).length : 0
  const warning = account && kind ? kindChangeWarning(account, kind, history) : null
  const current = account ? balanceOn(account.id, balances, today) : undefined

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTried(true)
    if (!check.ok || (balance && !balance.ok)) return
    const recorded = balance?.ok ? balance : undefined
    if (account) {
      const changed =
        check.fields.name !== account.name ||
        check.fields.kind !== account.kind ||
        (check.fields.heldAt ?? '') !== (account.heldAt ?? '') ||
        updateEvery !== rhythmOf(account)
      if (changed) onUpdate(account.id, check.fields)
      if (recorded) onBalance(recorded.balance, recorded.replaces)
    } else {
      onAdd({ id: newId, ...check.fields }, recorded?.balance)
    }
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={sheetRef}
        className="sheet account-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={account ? account.name : 'New account'}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        noValidate
      >
        <h2>{account ? account.name : 'New account'}</h2>
        {account && (
          <div className="account-current">
            <span className="account-current-amount">{current ? <Money amount={current.amount} hidden={hidden} /> : '—'}</span>
            <span className="muted-13">{balanceUpdated(current, today)}</span>
          </div>
        )}

        <div className="account-balance-fields">
          <label className="field-label" htmlFor={`${id}-amount`}>
            {account ? 'Update balance' : 'Balance'}
            <input
              id={`${id}-amount`}
              className="field"
              inputMode="decimal"
              autoComplete="off"
              placeholder={kind === 'debt' ? 'What you owe, e.g. 268,400' : account ? 'e.g. 268,400.50' : 'Optional, e.g. 268,400.50'}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="field-label" htmlFor={`${id}-date`}>
            Date
            <input id={`${id}-date`} className="field" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        {balance?.ok && balance.replaces && (
          <p className="field-hint">
            This replaces the {chartDay(date, today)} balance of {shownMoney(balance.replaces.amount, hidden)}.
          </p>
        )}
        {account && <BalanceHistory account={account} accounts={accounts} balances={balances} today={today} hidden={hidden} onBalance={onBalance} onDelete={onDeleteBalance} />}

        <label className="field-label" htmlFor={`${id}-name`}>
          Name
          <input id={`${id}-name`} className="field" placeholder="e.g. Fidelity 401k" autoFocus={!account} maxLength={ACCOUNT_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="field-label">
          Kind
          <div className="account-kind-picker" role="radiogroup" aria-label="Kind">
            {KINDS.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} className="account-kind-option" data-kind={k} onClick={() => setKind(k)}>
                <span className="kind-dot" />
                {kindLabel(k)}
              </button>
            ))}
          </div>
        </div>
        {warning && (
          <p className="field-hint account-warning" role="status">
            {warning}
          </p>
        )}
        <label className="field-label" htmlFor={`${id}-held`}>
          Held at
          <input id={`${id}-held`} className="field" placeholder="Optional, e.g. Fidelity" maxLength={ACCOUNT_HELD_AT_MAX} value={heldAt} onChange={(e) => setHeldAt(e.target.value)} />
        </label>
        <div className="field-label">
          Update every
          <div className="account-kind-picker account-rhythm-picker" role="radiogroup" aria-label="Update every">
            {RHYTHMS.map((every) => (
              <button key={every} type="button" role="radio" aria-checked={updateEvery === every} className="account-kind-option" onClick={() => setPicked(every)}>
                {RHYTHM_CHOICES[every]}
              </button>
            ))}
          </div>
          <span className="field-hint">Marked Out of date when its balance is older than this.</span>
        </div>

        {shownError && (
          <p className="field-hint account-error" role="alert">
            {error}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            {account ? (warning ? 'Move and save' : 'Save') : 'Add account'}
          </button>
        </div>
      </form>
    </div>
  )
}
