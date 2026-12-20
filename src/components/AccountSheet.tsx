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
import { Sheet, SaveActions } from './Sheet'
import { BalanceHistory } from './BalanceHistory'
import { FidelityLinkSection } from './FidelityLinkSection'
import { HoldingsList } from './HoldingsList'
import { Money } from './Money'

const RHYTHM_CHOICES: Record<UpdateRhythm, string> = { 1: 'Month', 3: '3 months', 6: '6 months', 12: 'Year' }

type Props = {
  account?: Account
  accounts: Account[]
  balances: Balance[]
  holdings?: HoldingsRecord[]
  onLoadHoldings?: (accountId: string) => void
  today: string
  hidden?: boolean
  onAdd: (account: Account, first?: Balance) => void
  onUpdate: (id: string, fields: AccountFields) => void
  onBalance: (balance: Balance, replaces?: Balance) => void
  onDeleteBalance: (balance: Balance) => void
  onSetClosed: (id: string, closedOn: string | null) => void
  onDelete: (account: Account) => void
  link?: FidelityLink
  onRemoveLink?: (link: FidelityLink) => void
  onClose: () => void
}

export function AccountSheet({
  account,
  accounts,
  balances,
  // oxlint-disable-next-line react/no-object-type-as-default-prop -- to review: preserve the account sheet fallback holdings array
  holdings = [],
  onLoadHoldings,
  today,
  hidden = false,
  onAdd,
  onUpdate,
  onBalance,
  onDeleteBalance,
  onSetClosed,
  onDelete,
  link,
  onRemoveLink,
  onClose,
}: Props) {
  const id = useId()
  const [name, setName] = useState(account?.name ?? '')
  const [kind, setKind] = useState<AccountKind | undefined>(account?.kind)
  const [heldAt, setHeldAt] = useState(account?.heldAt ?? '')
  const [picked, setPicked] = useState<UpdateRhythm | undefined>(account?.updateEvery)
  const updateEvery = picked ?? defaultRhythm(kind ?? 'retirement')
  const closed = !!account && isClosed(account, today)
  const lastDay = closed ? toISODate(addDays(fromISODate(account.closedOn!), -1)) : today
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(lastDay)
  const [tried, setTried] = useState(false)

  const check = checkAccount({ name, kind, heldAt, updateEvery }, { accounts, id: account?.id })
  const [newId] = useState(() => crypto.randomUUID())
  const accountId = account?.id ?? newId
  const draft: Account | undefined = check.ok
    ? { id: accountId, ...(account?.closedOn ? { closedOn: account.closedOn } : {}), ...check.fields }
    : undefined
  const balance = amount.trim()
    ? recordBalance(
        { accountId, amount, date },
        { accounts: draft ? [...accounts.filter((a) => a.id !== accountId), draft] : accounts, balances, today },
      )
    : undefined
  const error = !check.ok ? check.error : balance && !balance.ok ? balance.error : undefined
  const shownError = error && (tried || (!check.ok && !!check.existingId) || (balance && !balance.ok && check.ok))

  const history = account ? balances.filter((b) => b.accountId === account.id).length : 0
  const warning = account && kind ? kindChangeWarning(account, kind, history) : null
  const current = account ? balanceOn(account.id, balances, today) : undefined
  const section = account ? holdingsSection(account.id, holdings, balances, today, hidden) : null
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
    } else onAdd({ id: newId, ...check.fields }, recorded?.balance)
    onClose()
  }

  return (
    <Sheet
      label={account ? account.name : 'New account'}
      onClose={onClose}
      className="account-sheet"
      onSubmit={submit}
      noValidate
    >
      <h2>{account ? account.name : 'New account'}</h2>
      {account && (
        <div className="account-current">
          <span className="account-current-amount">
            {current ? <Money amount={current.amount} hidden={hidden} /> : '—'}
          </span>
          <span className="muted-13">
            {closed
              ? `${closedLine(account, today)} · ${balanceUpdated(current, today)}`
              : balanceUpdated(current, today)}
          </span>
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
            placeholder={
              kind === 'debt' ? 'What you owe, e.g. 268,400' : account ? 'e.g. 268,400.50' : 'Optional, e.g. 268,400.50'
            }
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="field-label" htmlFor={`${id}-date`}>
          Date
          <input
            id={`${id}-date`}
            className="field"
            type="date"
            max={lastDay}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      {balance?.ok && balance.replaces && (
        <p className="field-hint">{replacesText(balance.replaces, today, hidden, holdings, balances)}</p>
      )}
      {section && <HoldingsList heading={section.heading} note={section.updatedSince} lines={section.lines} />}
      {account && (
        <BalanceHistory
          account={account}
          accounts={accounts}
          balances={balances}
          holdings={holdings}
          today={today}
          hidden={hidden}
          onBalance={onBalance}
          onDelete={onDeleteBalance}
        />
      )}

      <label className="field-label" htmlFor={`${id}-name`}>
        Name
        <input
          id={`${id}-name`}
          className="field"
          placeholder="e.g. Fidelity 401k"
          autoFocus={!account}
          maxLength={ACCOUNT_NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="field-label">
        Kind
        <div className="account-kind-picker" role="radiogroup" aria-label="Kind">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              className="account-kind-option"
              data-kind={k}
              onClick={() => setKind(k)}
            >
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
        <input
          id={`${id}-held`}
          className="field"
          placeholder="Optional, e.g. Fidelity"
          maxLength={ACCOUNT_HELD_AT_MAX}
          value={heldAt}
          onChange={(e) => setHeldAt(e.target.value)}
        />
      </label>
      <div className="field-label">
        Update every
        <div className="account-kind-picker account-rhythm-picker" role="radiogroup" aria-label="Update every">
          {RHYTHMS.map((every) => (
            <button
              key={every}
              type="button"
              role="radio"
              aria-checked={updateEvery === every}
              className="account-kind-option"
              onClick={() => setPicked(every)}
            >
              {RHYTHM_CHOICES[every]}
            </button>
          ))}
        </div>
        <span className="field-hint">Marked Out of date when its balance is older than this.</span>
      </div>

      {account && link && onRemoveLink && <FidelityLinkSection account={account} link={link} onRemove={onRemoveLink} />}
      {account && (
        <AccountLifecycle
          account={account}
          accounts={accounts}
          balances={balances}
          today={today}
          onSetClosed={onSetClosed}
          onDelete={() => onDelete(account)}
        />
      )}
      {shownError && (
        <p className="field-hint account-error" role="alert">
          {error}
        </p>
      )}
      <SaveActions onClose={onClose}>{account ? (warning ? 'Move and save' : 'Save') : 'Add account'}</SaveActions>
    </Sheet>
  )
}

function AccountLifecycle({
  account,
  accounts,
  balances,
  today,
  onSetClosed,
  onDelete,
}: {
  account: Account
  accounts: Account[]
  balances: Balance[]
  today: string
  onSetClosed: (id: string, closedOn: string | null) => void
  onDelete: () => void
}) {
  const id = useId()
  const closed = isClosed(account, today)
  const [closing, setClosing] = useState(false)
  const [closedOn, setClosedOn] = useState(today)
  const [reopenError, setReopenError] = useState<string | null>(null)
  const check = checkClose(account, closedOn, { balances, today })
  const close = () => {
    if (check.ok) {
      onSetClosed(account.id, check.closedOn)
      setClosing(false)
    }
  }
  const reopen = () => {
    const result = checkReopen(account, accounts)
    if (!result.ok) return setReopenError(result.error)
    setReopenError(null)
    onSetClosed(account.id, null)
  }
  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      close()
    }
  }

  return (
    <section className="account-lifecycle" aria-label="Close or delete">
      {closed ? (
        <div className="account-closed stack-10">
          <p className="field-hint">
            {closedLine(account, today)}. It counts as nothing from then on; its earlier balances stay in the history
            and the chart.
          </p>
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
            <input
              id={`${id}-closed`}
              className="field"
              type="date"
              max={today}
              value={closedOn}
              onChange={(e) => setClosedOn(e.target.value)}
              onKeyDown={enter}
              autoFocus
            />
          </label>
          <p className="field-hint">
            From this day it counts as nothing, and it moves to Closed. Its earlier balances stay in the history and the
            chart.
          </p>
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
