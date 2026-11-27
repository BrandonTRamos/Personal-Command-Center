import { useEffect, useId, useState, type KeyboardEvent, type SubmitEvent } from 'react'
import type { Account, AccountKind, Balance, FidelityLink, HoldingsRecord, UpdateRhythm } from '../data/types'
import { addDays, fromISODate, toISODate } from '../lib/dates'
import {
  ACCOUNT_HELD_AT_MAX,
  ACCOUNT_NAME_MAX,
  accountChanged,
  balanceOn,
  balanceUpdated,
  checkAccount,
  checkClose,
  checkReopen,
  closedLine,
  defaultRhythm,
  isClosed,
  KINDS,
  kindChangeWarning,
  kindLabel,
  recordBalance,
  RHYTHMS,
  type AccountFields,
} from '../lib/netWorth'
import { holdingsSection, replacesText } from '../lib/holdings'
import { useSheet } from '../lib/useSheet'
import { BalanceHistory } from './BalanceHistory'
import { FidelityLinkSection } from './FidelityLinkSection'
import { HoldingsList } from './HoldingsList'
import { Money } from './Money'

const RHYTHM_CHOICES: Record<UpdateRhythm, string> = { 1: 'Month', 3: '3 months', 6: '6 months', 12: 'Year' }

type Props = {
  /** The Account being edited; none for a new one. */
  account?: Account
  accounts: Account[]
  balances: Balance[]
  /** The Holdings records loaded so far (only ones that still count are shown). */
  holdings?: HoldingsRecord[]
  /** Loads this Account's Holdings when the sheet opens. */
  onLoadHoldings?: (accountId: string) => void
  /** Today in the app's timezone, `YYYY-MM-DD`. */
  today: string
  /** Hide amounts: the current Balance, Holdings and the history as dots (what's typed in Update balance still shows). */
  hidden?: boolean
  onAdd: (account: Account, first?: Balance) => void
  onUpdate: (id: string, fields: AccountFields) => void
  onBalance: (balance: Balance, replaces?: Balance) => void
  onDeleteBalance: (balance: Balance) => void
  /** Closes the Account from a checked day, or reopens it (null); saved at once, not with the sheet's Save. */
  onSetClosed: (id: string, closedOn: string | null) => void
  /** Asks before deleting the Account and its Balances. */
  onDelete: (account: Account) => void
  /** The Account's Fidelity link (`accountLink`), shown masked with Remove link; none for an unlinked Account. */
  link?: FidelityLink
  onRemoveLink?: (link: FidelityLink) => void
  onClose: () => void
}

/**
 * Adds an Account (name, Kind, where it's held and an optional first Balance with its day), or opens one: a new Balance
 * (today unless another day is picked), the Balance history, then its details. Changing the Kind says first that the
 * Account's whole history moves to the other group. At the bottom, Close account (on a day) or Reopen, and Delete.
 */
export function AccountSheet({ account, accounts, balances, holdings = [], onLoadHoldings, today, hidden = false, onAdd, onUpdate, onBalance, onDeleteBalance, onSetClosed, onDelete, link, onRemoveLink, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  const id = useId()
  const [name, setName] = useState(account?.name ?? '')
  const [kind, setKind] = useState<AccountKind | undefined>(account?.kind)
  const [heldAt, setHeldAt] = useState(account?.heldAt ?? '')
  // The update rhythm follows the Kind's default (monthly, every 6 months for Property) until one is picked.
  const [picked, setPicked] = useState<UpdateRhythm | undefined>(account?.updateEvery)
  const updateEvery = picked ?? defaultRhythm(kind ?? 'retirement')
  const closed = !!account && isClosed(account, today)
  // A Closed Account takes Balances only before its closing day, so its date box starts on (and stops at) the day before.
  const lastDay = closed ? toISODate(addDays(fromISODate(account.closedOn!), -1)) : today
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(lastDay)
  // A missing name or Kind is pointed out once Save is tried; a duplicate name shows while typing.
  const [tried, setTried] = useState(false)

  const check = checkAccount({ name, kind, heldAt, updateEvery }, { accounts, id: account?.id })
  // A new Account's id is made now, so its first Balance can name it; it isn't in the list yet, so the Balance is
  // checked against it as it will be saved.
  const [newId] = useState(() => crypto.randomUUID())
  const accountId = account?.id ?? newId
  const draft: Account | undefined = check.ok ? { id: accountId, ...(account?.closedOn ? { closedOn: account.closedOn } : {}), ...check.fields } : undefined
  const balance = amount.trim() ? recordBalance({ accountId, amount, date }, { accounts: draft ? [...accounts.filter((a) => a.id !== accountId), draft] : accounts, balances, today }) : undefined
  const error = !check.ok ? check.error : balance && !balance.ok ? balance.error : undefined
  const shownError = error && (tried || (!check.ok && !!check.existingId) || (balance && !balance.ok && check.ok))

  const history = account ? balances.filter((b) => b.accountId === account.id).length : 0
  const warning = account && kind ? kindChangeWarning(account, kind, history) : null
  const current = account ? balanceOn(account.id, balances, today) : undefined
  const section = account ? holdingsSection(account.id, holdings, balances, today, hidden) : null
  // Holdings load when the sheet needs them, not with the page (the device's saved copy shows meanwhile).
  const accountKey = account?.id
  useEffect(() => {
    if (accountKey) onLoadHoldings?.(accountKey)
  }, [accountKey, onLoadHoldings])

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTried(true)
    if (!check.ok || (balance && !balance.ok)) return
    const recorded = balance?.ok ? balance : undefined
    if (account) {
      if (accountChanged(account, check.fields)) onUpdate(account.id, check.fields)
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
            <span className="muted-13">{closed ? `${closedLine(account, today)} · ${balanceUpdated(current, today)}` : balanceUpdated(current, today)}</span>
          </div>
        )}

        <div className="account-balance-fields">
          <label className="field-label" htmlFor={`${id}-amount`}>
            {closed ? 'Add an earlier balance' : account ? 'Update balance' : 'Balance'}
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
            <input id={`${id}-date`} className="field" type="date" max={lastDay} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        {balance?.ok && balance.replaces && <p className="field-hint">{replacesText(balance.replaces, today, hidden, holdings, balances)}</p>}
        {section && <HoldingsList heading={section.heading} note={section.updatedSince} lines={section.lines} />}
        {account && (
          <BalanceHistory account={account} accounts={accounts} balances={balances} holdings={holdings} today={today} hidden={hidden} onBalance={onBalance} onDelete={onDeleteBalance} />
        )}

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

        {account && link && onRemoveLink && <FidelityLinkSection account={account} link={link} onRemove={onRemoveLink} />}
        {account && <AccountLifecycle account={account} accounts={accounts} balances={balances} today={today} onSetClosed={onSetClosed} onDelete={() => onDelete(account)} />}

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

type LifecycleProps = {
  account: Account
  accounts: Account[]
  balances: Balance[]
  today: string
  onSetClosed: (id: string, closedOn: string | null) => void
  onDelete: () => void
}

/**
 * The Account's ending: Close account on a day (today unless changed; it counts as nothing from then, and its earlier
 * Balances stay), or Reopen a Closed one; and Delete, which asks first. Each is saved at once.
 */
function AccountLifecycle({ account, accounts, balances, today, onSetClosed, onDelete }: LifecycleProps) {
  const id = useId()
  const closed = isClosed(account, today)
  const [closing, setClosing] = useState(false)
  const [closedOn, setClosedOn] = useState(today)
  const [reopenError, setReopenError] = useState<string | null>(null)
  const check = checkClose(account, closedOn, { balances, today })
  const close = () => {
    if (!check.ok) return
    onSetClosed(account.id, check.closedOn)
    setClosing(false)
  }
  const reopen = () => {
    const result = checkReopen(account, accounts)
    if (!result.ok) return setReopenError(result.error)
    setReopenError(null)
    onSetClosed(account.id, null)
  }
  // The box sits inside the sheet's form: Enter closes the Account, not the whole sheet's Save.
  const enter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    close()
  }
  return (
    <section className="account-lifecycle" aria-label="Close or delete">
      {closed ? (
        <div className="account-closed stack-10">
          <p className="field-hint">{closedLine(account, today)}. It counts as nothing from then on; its earlier balances stay in the history and the chart.</p>
          {reopenError && (
            <p className="field-hint account-error" role="alert">
              {reopenError}
            </p>
          )}
          <button type="button" className="btn" onClick={reopen}>
            Reopen account
          </button>
        </div>
      ) : closing ? (
        <div className="account-closing stack-10">
          <label className="field-label" htmlFor={`${id}-closed`}>
            Closing date
            <input id={`${id}-closed`} className="field" type="date" max={today} value={closedOn} onChange={(e) => setClosedOn(e.target.value)} onKeyDown={enter} autoFocus />
          </label>
          <p className="field-hint">From this day it counts as nothing, and it moves to Closed. Its earlier balances stay in the history and the chart.</p>
          {!check.ok && (
            <p className="field-hint account-error" role="alert">
              {check.error}
            </p>
          )}
          <div className="account-lifecycle-actions">
            <button type="button" className="link-btn" onClick={() => setClosing(false)}>
              Keep it open
            </button>
            <button type="button" className="btn" onClick={close}>
              Close account
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn" onClick={() => setClosing(true)}>
          Close account…
        </button>
      )}
      <button type="button" className="btn danger-outline" onClick={onDelete}>
        Delete account
      </button>
    </section>
  )
}
