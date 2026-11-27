import { useId, useMemo, useState, type SubmitEvent } from 'react'
import type { Account, Balance, FidelityLink } from '../data/types'
import { fromISODate, monthDay, weekdayShort } from '../lib/dates'
import { maskNumber, type FidelityFile } from '../lib/fidelityFile'
import {
  checkUploadDay,
  choose,
  editNew,
  initialChoices,
  LINKABLE_KINDS,
  offeredAccounts,
  planUpload,
  reviewErrors,
  reviewHoldings,
  rowView,
  toggle,
  uploadWrites,
  type Choices,
  type Destination,
  type PlannedRow,
  type UploadContext,
  type UploadPlan,
  type UploadWrite,
} from '../lib/fidelityUpload'
import { isKind, kindLabel } from '../lib/netWorth'
import { useSheet } from '../lib/useSheet'
import { ChevronRightIcon } from './Icons'
import { Money } from './Money'

type Props = {
  /** The file as read on the device (never stored); its day, when it has one, is today or earlier. */
  file: FidelityFile
  accounts: Account[]
  balances: Balance[]
  links: FidelityLink[]
  today: string
  hidden: boolean
  /** Saves the review's writes (new Accounts, then links, then Balances) and closes. */
  onSave: (writes: UploadWrite[], day: string) => void
  /** Brings an ignored Fidelity account back: its link is removed at once, and it joins the rows unlinked. */
  onStopIgnoring: (link: FidelityLink) => void
  onClose: () => void
}

/** "Thu, Nov 26", with the year when it isn't this year. */
const dayTitle = (day: string, today: string) => `${weekdayShort(fromISODate(day))}, ${monthDay(fromISODate(day))}${day.slice(0, 4) === today.slice(0, 4) ? '' : `, ${day.slice(0, 4)}`}`

/**
 * Import from Fidelity's review: the day the Balances are for (asked for when the file doesn't say), then each Fidelity
 * account with a checkbox, where it goes, its new Balance and the change, its Holdings on opening it, and the marks;
 * skipped accounts with the reason; linked Accounts not in this file. Nothing is saved until Save.
 */
export function FidelityReviewSheet({ file, accounts, balances, links, today, hidden, onSave, onStopIgnoring, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  const id = useId()
  const [typedDay, setTypedDay] = useState('')
  const dayCheck = checkUploadDay(file.day ?? typedDay, today)
  const context: UploadContext = useMemo(() => ({ accounts, balances, links, today }), [accounts, balances, links, today])
  const day = dayCheck.ok ? dayCheck.day : null
  const plan = useMemo(() => (day ? planUpload(file, day, context) : null), [file, day, context])
  // Where each row goes: from the links and matching names until Brandon changes one. A row that joins the review
  // (Stop ignoring) gets its own start without changing the others.
  const [picked, setPicked] = useState<Choices | null>(null)
  const choices = plan ? initialChoices(plan, context, picked ?? {}) : {}
  const writes = plan ? uploadWrites(plan, choices, context) : []
  const count = writes.filter((w) => w.balance).length
  // A refused row (a new Account's name) holds Save until it's fixed or unchecked.
  const held = plan ? Object.keys(reviewErrors(plan, choices, context)).length > 0 : false

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!plan || !writes.length || held) return
    onSave(writes, plan.day)
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form ref={sheetRef} className="sheet fidelity-review" role="dialog" aria-modal="true" aria-label="Import from Fidelity" onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate>
        <h2>Import from Fidelity</h2>
        {file.day ? (
          <p className="fr-day">Balances for {dayTitle(file.day, today)}</p>
        ) : (
          <label className="field-label" htmlFor={`${id}-day`}>
            Balances for
            <input id={`${id}-day`} className="field" type="date" max={today} value={typedDay} onChange={(e) => setTypedDay(e.target.value)} />
            <span className="field-hint">The file doesn’t say when it was downloaded. Pick that day.</span>
          </label>
        )}
        {!dayCheck.ok && (typedDay || file.day) && (
          <p className="field-hint account-error" role="alert">
            {dayCheck.error}
          </p>
        )}

        {plan && (
          <>
            {plan.rows.length > 0 && (
              <ul className="fr-rows" aria-label="Fidelity accounts">
                {plan.rows.map((row) => (
                  <ReviewRow
                    key={row.fidelity.number}
                    row={row}
                    plan={plan}
                    choices={choices}
                    context={context}
                    hidden={hidden}
                    onChoose={(destination) => setPicked(choose(plan, choices, row.fidelity.number, destination, context))}
                    onEdit={(change) => setPicked(editNew(choices, row.fidelity.number, change))}
                    onToggle={(checked) => setPicked(toggle(choices, row.fidelity.number, checked))}
                  />
                ))}
              </ul>
            )}
            {plan.skipped.length > 0 && (
              <section className="fr-section" aria-label="Skipped">
                <h3 className="fr-section-head">Skipped</h3>
                <ul className="fr-plain-list">
                  {plan.skipped.map(({ fidelity, reason }) => (
                    <li key={fidelity.number}>
                      <span className="fr-row-name">{fidelity.name}</span>
                      <span className="fr-row-meta">
                        Fidelity {maskNumber(fidelity.number)} · {reason}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {plan.notInFile.length > 0 && (
              <section className="fr-section" aria-label="Not in this file">
                <h3 className="fr-section-head">Not in this file</h3>
                <p className="field-hint">These stay as they are.</p>
                <ul className="fr-plain-list">
                  {plan.notInFile.map((a) => (
                    <li key={a.id}>
                      <span className="fr-row-name">{a.name}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {plan.ignored.length > 0 && (
              <section className="fr-section" aria-label="Ignored">
                <h3 className="fr-section-head">Ignored</h3>
                <p className="field-hint">Left out of every upload.</p>
                <ul className="fr-plain-list">
                  {plan.ignored.map((fidelity) => {
                    const link = links.find((l) => l.id === fidelity.number)
                    return (
                      <li key={fidelity.number} className="fr-ignored">
                        <span className="fr-ignored-text">
                          <span className="fr-row-name">{fidelity.name}</span>
                          <span className="fr-row-meta">Fidelity {maskNumber(fidelity.number)}</span>
                        </span>
                        {link && (
                          <button type="button" className="btn fr-unignore" aria-label={`Stop ignoring ${fidelity.name} (${maskNumber(fidelity.number)})`} onClick={() => onStopIgnoring(link)}>
                            Stop ignoring
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </>
        )}

        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!writes.length || held}>
            {count === 1 ? 'Save 1 balance' : count ? `Save ${count} balances` : writes.length ? 'Save' : 'Save 0 balances'}
          </button>
        </div>
      </form>
    </div>
  )
}

type RowProps = {
  row: PlannedRow
  plan: UploadPlan
  choices: Choices
  context: UploadContext
  hidden: boolean
  onChoose: (destination: Destination) => void
  onEdit: (change: { name?: string; kind?: Account['kind'] }) => void
  onToggle: (checked: boolean) => void
}

/** The select's value for a choice: "new", "ignore" or "account:<id>". */
const pickValue = (choice: Choices[string]) => (choice.to === 'account' ? `account:${choice.accountId}` : choice.to)
const destinationOf = (value: string): Destination =>
  value.startsWith('account:') ? { to: 'account', accountId: value.slice('account:'.length) } : value === 'ignore' ? { to: 'ignore' } : { to: 'new' }

/**
 * One Fidelity account: checkbox, name and masked number, where it goes (an unlinked one: New account, an existing
 * Account or Ignore; a new Account's name and Kind), the new Balance, the change and marks, and its Holdings.
 */
function ReviewRow({ row, plan, choices, context, hidden, onChoose, onEdit, onToggle }: RowProps) {
  const id = useId()
  const { number, name, holdings } = row.fidelity
  const choice = choices[number] ?? { to: 'ignore', checked: false }
  const view = rowView(plan, choices, number, context, hidden)
  const offered = row.linked ? [] : offeredAccounts(choices, number, context)
  const lines = reviewHoldings(row.fidelity, hidden)
  return (
    <li className="fr-row" data-checked={choice.checked}>
      <div className="fr-row-main">
        <input
          type="checkbox"
          className="fr-check"
          checked={choice.checked}
          disabled={choice.to === 'ignore'}
          aria-label={`Save ${name} (${maskNumber(number)})`}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span className="fr-row-text">
          <span className="fr-row-name">{name}</span>
          <span className="fr-row-meta">Fidelity {maskNumber(number)}</span>
        </span>
        <span className="fr-row-amount">
          <Money amount={row.fidelity.total} hidden={hidden} />
        </span>
      </div>
      {row.linked ? (
        <p className="fr-goes">
          Goes to <strong>{row.linked.name}</strong>
        </p>
      ) : (
        <label className="fr-goes fr-goes-pick" htmlFor={`${id}-to`}>
          Goes to
          <select id={`${id}-to`} className="field" value={pickValue(choice)} onChange={(e) => onChoose(destinationOf(e.target.value))}>
            <option value="new">New account</option>
            {offered.length > 0 && (
              <optgroup label="Your accounts">
                {offered.map((a) => (
                  <option key={a.id} value={`account:${a.id}`}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            )}
            <option value="ignore">Ignore</option>
          </select>
        </label>
      )}
      {choice.to === 'new' && (
        <div className="fr-new">
          <label className="field-label" htmlFor={`${id}-name`}>
            Name
            <input
              id={`${id}-name`}
              className="field"
              value={choice.name}
              maxLength={100}
              aria-invalid={!!view.error}
              aria-describedby={view.error ? `${id}-error` : undefined}
              onChange={(e) => onEdit({ name: e.target.value })}
            />
          </label>
          <label className="field-label" htmlFor={`${id}-kind`}>
            Kind
            <select id={`${id}-kind`} className="field" value={choice.kind} onChange={(e) => isKind(e.target.value) && onEdit({ kind: e.target.value })}>
              {LINKABLE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {kindLabel(k)}
                </option>
              ))}
            </select>
          </label>
          <span className="field-hint">Held at Fidelity. Made when you save.</span>
        </div>
      )}
      {view.error && (
        <p id={`${id}-error`} className="fr-mark account-error" role="alert">
          {view.error}
        </p>
      )}
      {choice.to === 'ignore' && <p className="fr-mark">Left out of this and every later upload.</p>}
      {view.change && (
        <p className="fr-change">
          {view.change}
          {view.largeChange && <span className="fr-flag">Large change</span>}
        </p>
      )}
      {view.replacesText && <p className="fr-mark">{view.replacesText}</p>}
      <details className="fr-holdings">
        <summary>
          {holdings.length === 1 ? '1 holding' : `${holdings.length} holdings`}
          <ChevronRightIcon size={14} />
        </summary>
        <ul>
          {lines.map((h, i) => (
            <li key={i}>
              <span className="fr-holding-text">
                <span className="fr-holding-name">{h.name}</span>
                {(h.symbol || h.quantity) && (
                  <span className="fr-row-meta">
                    {h.symbol}
                    {h.symbol && h.quantity && ' · '}
                    {h.quantity && `${h.quantity} shares`}
                  </span>
                )}
              </span>
              <span className="fr-holding-value">{h.value}</span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}
