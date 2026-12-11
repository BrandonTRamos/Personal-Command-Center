import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import '../networth.css'
import { AccountSheet } from '../components/AccountSheet'
import { holdingsCount } from '../lib/holdings'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import { FidelityReviewSheet } from '../components/FidelityReviewSheet'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, EyeIcon, EyeOffIcon, HomeIcon, NewspaperIcon, PlusIcon, RepeatIcon, ServerIcon, TrendIcon, UploadIcon } from '../components/Icons'
import { Money } from '../components/Money'
import { NavTitle } from '../components/NavTitle'
import { NetWorthChart } from '../components/NetWorthChart'
import { NetWorthStartDateSheet } from '../components/NetWorthStartDateSheet'
import type { Account, Balance, NewTask, Task } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { checkUploadDay, savedMessage, type UploadWrite } from '../lib/fidelityUpload'
import { readFidelityFile, type FidelityFile } from '../lib/fidelityFile'
import { readAmountsHidden, saveAmountsHidden, toggleLabel } from '../lib/hideAmounts'
import {
  accountMonthlyDelta,
  accountStatus,
  closedAccounts,
  closedLine,
  debtRatioLabel,
  deleteAccountMessage,
  formatAccountDelta,
  isDebt,
  kindLabel,
  netWorthOn,
  offersReminder,
  readReminderOff,
  reminderTask,
  saveReminderOff,
  staleBanner,
  type AccountRow,
  type KindShare,
} from '../lib/netWorth'
import { DEFAULT_PERIOD, heroChange, netWorthChange, netWorthChart, PERIODS, type Period } from '../lib/netWorthChart'
import { chartEmptyMessage, startDateLabel } from '../lib/netWorthSettings'
import { useNow } from '../lib/now'
import { useInView } from '../lib/useInView'
import { useNetWorth } from '../lib/useNetWorth'
import { accountLink } from '../lib/fidelityLinks'
import { SearchButton } from '../components/SearchButton'

type Props = {
  /** The ordinary tasks, to tell whether an "Update net worth" task is already open. */
  tasks: Pick<Task, 'title' | 'done'>[]
  onAddTask: (task: NewTask) => { saved: Promise<boolean> }
  desktop?: boolean
  /** Phone: back to More. */
  onBack?: () => void
}

const percent = (share: number) => `${Math.round(share * 100)}%`

/**
 * More > Net worth: today's figure (Assets minus Debts) with its change over the chosen period, the chart, the Assets
 * and Debts totals, the bar of Asset Kinds and the Accounts grouped by Kind with a subtotal each. The only place in the
 * app that shows a dollar amount.
 */
export function NetWorth({ tasks, onAddTask, desktop = false, onBack }: Props) {
  const api = useNetWorth()
  const today = toISODate(useNow())
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  // The sheet: a new Account (null id) or the one opened.
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const editAccount = editing?.id ? api.accounts.find((a) => a.id === editing.id) : undefined
  // The Account waiting on Delete's confirmation.
  const [deleting, setDeleting] = useState<Account | null>(null)
  // The history start date sheet.
  const [editingStartDate, setEditingStartDate] = useState(false)

  const day = useMemo(() => netWorthOn(api.accounts, api.balances, today), [api.accounts, api.balances, today])
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD)
  // Hide amounts: every dollar figure as dots, remembered on this device. `announced` is what the screen reader hears
  // after a tap (nothing on opening the page).
  const [hidden, setHidden] = useState(readAmountsHidden)
  const [announced, setAnnounced] = useState('')
  const toggleHidden = () => {
    const next = !hidden
    saveAmountsHidden(next)
    setHidden(next)
    setAnnounced(next ? 'Amounts hidden' : 'Amounts shown')
  }
  const points = useMemo(() => netWorthChart(api.accounts, api.balances, period, today, api.startDate), [api.accounts, api.balances, period, today, api.startDate])
  const change = heroChange(netWorthChange(points), today, hidden)
  // Hidden: no colour either, so a fall can't show through the dots.
  const tone = hidden ? 'flat' : (change?.direction ?? 'flat')
  const debtRatio = debtRatioLabel(day.assets, day.debts)
  const count = api.accounts.length
  const closed = useMemo(() => closedAccounts(api.accounts, today), [api.accounts, today])
  const open = count - closed.length
  const summary = !api.ready
    ? 'Loading…'
    : count
      ? `${open} ${open === 1 ? 'account' : 'accounts'}${closed.length ? ` · ${closed.length} closed` : ''}`
      : 'Add what you own and owe'

  const stale = useMemo(() => staleBanner(api.accounts, api.balances, today), [api.accounts, api.balances, today])
  const [reminderOff, setReminderOff] = useState(readReminderOff)
  // Once added: when the new task is due, until the page is left (or its save fails).
  const [reminderAdded, setReminderAdded] = useState<string | null>(null)
  const offerReminder = api.ready && offersReminder(api.accounts, tasks, reminderOff)
  const remindMonthly = () => {
    const task = reminderTask(today)
    const { saved } = onAddTask(task)
    setReminderAdded(task.due)
    void saved.then((ok) => {
      if (!ok) setReminderAdded(null)
    })
  }
  const notNow = () => {
    saveReminderOff()
    setReminderOff(true)
  }

  // Import from Fidelity: the positions file is read here, on the device, and never uploaded, stored or logged.
  const fileInput = useRef<HTMLInputElement>(null)
  const [fidelityFile, setFidelityFile] = useState<FidelityFile | null>(null)
  const [importNote, setImportNote] = useState<{ error: boolean; text: string } | null>(null)
  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0]
    // Cleared so picking the same file again (say, after Cancel) reads it again.
    e.target.value = ''
    if (!picked) return
    const read = readFidelityFile(await picked.text(), picked.name)
    if (!read.ok) return setImportNote({ error: true, text: read.error })
    const day = read.day ? checkUploadDay(read.day, today) : null
    if (day && !day.ok) return setImportNote({ error: true, text: `${day.error} Nothing was saved.` })
    setImportNote(null)
    setFidelityFile(read)
  }
  // The note counts only the Balances that saved, once every row has settled (failures have their own red message).
  const saveImport = (writes: UploadWrite[], day: string) => {
    setImportNote(null)
    setFidelityFile(null)
    void api.importFidelity(writes).then((outcome) => {
      const text = savedMessage(outcome, day, today)
      setImportNote(text ? { error: false, text } : null)
    })
  }

  // Delete's confirmation counts every day of the Account's Holdings: they're loaded first, and until they are (or if
  // they can't be) it gives no number for them.
  const [holdingsKnown, setHoldingsKnown] = useState<string | null>(null)
  const confirmDelete = (account: Account) => {
    setDeleting(account)
    setHoldingsKnown(null)
    void api.loadHoldings(account.id).then((ok) => {
      if (ok) setHoldingsKnown(account.id)
    })
  }


  return (
    <>
      {!desktop && <NavTitle title="Net worth" shown={!titleInView} />}
      <div className={desktop ? 'dt-content net-worth net-worth-desktop' : 'screen stack-18 net-worth'}>
        {!desktop && (
          // Back and Search share a slim row above the title, so the title row has room for its three buttons.
          <div className="nw-top-bar">
            {onBack ? (
              <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
                <ChevronLeftIcon size={20} />
                More
              </button>
            ) : (
              <span />
            )}
            <SearchButton />
          </div>
        )}
        <header className={desktop ? 'dt-head' : 'screen-head'}>
          <div className="stack-6">
            <h1 ref={titleRef} className="title">
              Net worth
            </h1>
            <div className="muted-13">{summary}</div>
          </div>
          <div className="nw-head-actions">
            {(api.ready || count > 0) && (
              <>
                <button type="button" className="icon-btn outline" aria-label="Import from Fidelity" title="Import from Fidelity" onClick={() => fileInput.current?.click()}>
                  <UploadIcon size={18} />
                </button>
                <input ref={fileInput} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="fidelity-file" onChange={(e) => void pickFile(e)} />
              </>
            )}
            {count > 0 && (
              <button
                type="button"
                className="icon-btn outline"
                data-active={hidden || undefined}
                aria-label={toggleLabel(hidden)}
                title={toggleLabel(hidden)}
                onClick={toggleHidden}
              >
                {hidden ? <EyeIcon /> : <EyeOffIcon />}
              </button>
            )}
            <button type="button" className="icon-btn solid" aria-label="New account" onClick={() => setEditing({ id: null })}>
              <PlusIcon />
              {desktop && 'New account'}
            </button>
          </div>
          <span className="sr-only" role="status">
            {announced}
          </span>
        </header>

        {api.ready && count === 0 && (
          <div className="empty nw-empty">
            <p>Add each account once: retirement and brokerage accounts, cash, the house, the mortgage and any loans. Then record their balances when you like.</p>
            <button type="button" className="btn primary" onClick={() => setEditing({ id: null })}>
              Add your first account
            </button>
          </div>
        )}
        {count === 0 && importNote && <ImportNote note={importNote} />}

        {count > 0 && (
          <div className="nw-layout">
            <div className="nw-overview">
              <section className="card nw-figure" aria-label="Net worth today">
                <div className="nw-hero-header">
                  <span className="nw-kicker">Total net worth</span>
                  <strong className="nw-figure-amount" data-negative={!hidden && day.netWorth < 0}>
                    <Money amount={day.netWorth} hidden={hidden} />
                  </strong>
                  {change && (
                    <span className="nw-change" data-dir={tone}>
                      <span aria-hidden="true">{change.text}</span>
                      <span className="sr-only">{change.ariaLabel}</span>
                    </span>
                  )}
                </div>
                {points.length > 1 ? <NetWorthChart points={points} today={today} hidden={hidden} tone={tone} /> : <p className="nw-chart-empty">{chartEmptyMessage(api.startDate, today)}</p>}
                {points.length > 1 && (
                  <div className="nw-periods-mini" role="group" aria-label="Period">
                    {PERIODS.map((p) => (
                      <button key={p.id} type="button" aria-label={p.label} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
                        {p.shortLabel}
                      </button>
                    ))}
                  </div>
                )}
                <div className="nw-totals">
                  <div className="nw-total">
                    <span>Assets</span>
                    <strong>
                      <Money amount={day.assets} hidden={hidden} />
                    </strong>
                  </div>
                  <div className="nw-total">
                    <span>{debtRatio ? `Debts · ${debtRatio}` : 'Debts'}</span>
                    <strong>
                      <Money amount={day.debts} hidden={hidden} />
                    </strong>
                  </div>
                </div>
                <button type="button" className="nw-start-date-btn" onClick={() => setEditingStartDate(true)}>
                  <CalendarIcon size={15} />
                  <span>History starts</span>
                  <span className="nw-start-date-value">{startDateLabel(api.startDate, today)}</span>
                  <ChevronRightIcon size={16} />
                </button>
              </section>
              {desktop && day.shares.length > 0 && <KindBar shares={day.shares} hidden={hidden} />}
              {stale && (
                <button type="button" className="nw-needs-update" onClick={() => setEditing({ id: stale.accountId })}>
                  <span className="nw-needs-update-text">
                    <ClockIcon size={15} strokeWidth={2.3} />
                    <span>{stale.label}</span>
                  </span>
                  <span className="nw-needs-update-cta" aria-hidden="true">
                    Update →
                  </span>
                </button>
              )}
              {importNote && <ImportNote note={importNote} />}
              {offerReminder && <ReminderOffer onAccept={remindMonthly} onDecline={notNow} />}
              {reminderAdded && !offerReminder && (
                <p className="nw-reminder-added" role="status">
                  Added to Tasks: Update net worth, due {weekdayShort(fromISODate(reminderAdded))}, {monthDay(fromISODate(reminderAdded))}, then on the 1st of every month.
                </p>
              )}
            </div>

            <div className="card nw-groups">
              <div className="nw-accounts-title">
                <h2>Accounts</h2>
                <span>{open}</span>
              </div>
              {day.groups.map((group) => (
                <section key={group.kind} aria-label={kindLabel(group.kind)}>
                  <h3 className="nw-group-head">
                    <span className="nw-group-name">{kindLabel(group.kind)}</span>
                    <span className="nw-subtotal">
                      <Money amount={group.total} hidden={hidden} />
                    </span>
                  </h3>
                  <div className="nw-list">
                    {group.rows.map((row) => (
                      <AccountRowButton key={row.account.id} row={row} balances={api.balances} today={today} hidden={hidden} onOpen={() => setEditing({ id: row.account.id })} />
                    ))}
                  </div>
                </section>
              ))}
              {closed.length > 0 && (
                <details className="nw-closed">
                  <summary className="nw-closed-head">
                    <span>Closed</span>
                    <span className="nw-closed-count">{closed.length}</span>
                    <ChevronRightIcon size={16} />
                  </summary>
                  <div className="nw-list">
                    {closed.map((account) => (
                      <button key={account.id} type="button" className="nw-row" onClick={() => setEditing({ id: account.id })}>
                        <span className="nw-row-text">
                          <span className="nw-row-name">{account.name}</span>
                          <span className="nw-row-meta">
                            {account.heldAt && `${account.heldAt} · `}
                            {kindLabel(account.kind)} · {closedLine(account, today)}
                          </span>
                        </span>
                        <ChevronRightIcon size={16} />
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </div>
            {!desktop && day.shares.length > 0 && <KindBar shares={day.shares} hidden={hidden} />}
          </div>
        )}
      </div>

      {editing && (editing.id === null || editAccount) && (
        <AccountSheet
          key={editing.id ?? 'new'}
          account={editAccount}
          accounts={api.accounts}
          balances={api.balances}
          holdings={api.holdings}
          onLoadHoldings={api.loadHoldings}
          today={today}
          hidden={hidden}
          onAdd={api.addAccount}
          onUpdate={api.updateAccount}
          onBalance={api.saveBalance}
          onDeleteBalance={api.deleteBalance}
          onSetClosed={api.setClosed}
          link={editAccount ? accountLink(editAccount, api.links) : undefined}
          onRemoveLink={api.removeLink}
          onDelete={(account) => {
            confirmDelete(account)
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {fidelityFile && (
        <FidelityReviewSheet
          file={fidelityFile}
          accounts={api.accounts}
          balances={api.balances}
          links={api.links}
          today={today}
          hidden={hidden}
          onSave={saveImport}
          onStopIgnoring={api.removeLink}
          onClose={() => setFidelityFile(null)}
        />
      )}
      {deleting && (
        <ConfirmDeleteSheet
          title={`Delete ${deleting.name.trim()}?`}
          message={deleteAccountMessage(
            deleting,
            api.balances.filter((b) => b.accountId === deleting.id).length,
            holdingsKnown === deleting.id ? api.holdings.filter((r) => r.accountId === deleting.id && holdingsCount(r, api.balances)).length : null,
          )}
          onConfirm={() => {
            api.deleteAccount(deleting.id)
            setDeleting(null)
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      {editingStartDate && (
        <NetWorthStartDateSheet
          startDate={api.startDate}
          today={today}
          onSave={api.setStartDate}
          onClose={() => setEditingStartDate(false)}
        />
      )}
    </>
  )
}

/** The same Asset subtotals as the Account groups, with each share of total Assets. */
function KindBar({ shares, hidden }: { shares: KindShare[]; hidden: boolean }) {
  return (
    <div className="card nw-kinds" role="group" aria-label="Assets by kind">
      <h2>Asset mix</h2>
      <div className="nw-bar" aria-hidden="true">
        {shares.map((s) => (
          <span key={s.kind} data-kind={s.kind} style={{ flexGrow: s.share }} />
        ))}
      </div>
      <ul className="nw-key">
        {shares.map((s) => (
          <li key={s.kind} data-kind={s.kind}>
            <span className="kind-dot" />
            <span>{kindLabel(s.kind)}</span>
            <span className="nw-key-share">{percent(s.share)}</span>
            <strong><Money amount={s.total} hidden={hidden} /></strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What happened to the last Fidelity file: why it was refused (red) or how many Balances it recorded. */
function ImportNote({ note }: { note: { error: boolean; text: string } }) {
  return (
    <p className={note.error ? 'nw-import-note account-error' : 'nw-import-note'} role={note.error ? 'alert' : 'status'}>
      {note.text}
    </p>
  )
}

/** "Remind me monthly": an ordinary repeating task, offered until one is open or it's turned down on this device. */
function ReminderOffer({ onAccept, onDecline }: { onAccept: () => void; onDecline: () => void }) {
  return (
    <section className="card nw-reminder" aria-label="Monthly reminder">
      <div className="nw-reminder-text">
        <RepeatIcon size={18} />
        <p>Get a task on the 1st of each month to update your balances.</p>
      </div>
      <div className="nw-reminder-actions">
        <button type="button" className="btn" onClick={onDecline}>
          Not now
        </button>
        <button type="button" className="btn primary" onClick={onAccept}>
          Remind me monthly
        </button>
      </div>
    </section>
  )
}

function RetirementIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M6.5 3.5h11" />
      <rect x="2.5" y="10.5" width="19" height="10" rx="2" />
      <path d="M9 14h6" />
    </svg>
  )
}

const kindIcons = { retirement: RetirementIcon, investments: TrendIcon, cash: ServerIcon, property: HomeIcon, debt: NewspaperIcon }

/**
 * An Account: its name, where it's held and when its Balance was last updated (or, on a line of its own, the Out of
 * date mark with that date, or No balance yet, both with a marker), then the Balance with its 1-month change under it
 * (`accountMonthlyDelta`; none when nothing was recorded in the last month), dots while amounts are hidden.
 */
function AccountRowButton({ row, balances, today, hidden, onOpen }: { row: AccountRow; balances: Balance[]; today: string; hidden: boolean; onOpen: () => void }) {
  const { account, balance } = row
  const KindIcon = kindIcons[account.kind]
  const status = accountStatus(account, balances, today)
  const delta = accountMonthlyDelta(account, balances, today)
  return (
    <button type="button" className="nw-row" onClick={onOpen}>
      <span className="nw-symbol" data-kind={account.kind}><KindIcon /></span>
      <span className="nw-row-text">
        <span className="nw-row-name">{account.name}</span>
        {status.needsUpdate ? (
          // The mark gets a line of its own so it's never cut off on the phone; only a long agent name is shortened.
          <>
            {account.heldAt && <span className="nw-row-meta">{account.heldAt}</span>}
            <span className="nw-row-meta nw-stale">
              <ClockIcon size={13} strokeWidth={2.4} />
              <span className="nw-stale-text">{status.text}</span>
            </span>
          </>
        ) : (
          <span className="nw-row-meta">
            {account.heldAt && `${account.heldAt} · `}
            {status.text}
          </span>
        )}
      </span>
      <span className="nw-row-figures">
        <span className="nw-row-amount" data-empty={!balance}>
          {balance ? <Money amount={balance.amount} hidden={hidden} /> : '—'}
          {balance && isDebt(account.kind) && <span className="sr-only"> owed</span>}
        </span>
        {delta && (
          <span className="nw-row-delta" data-tone={hidden ? 'muted' : delta.tone}>
            {hidden ? (
              <>
                <span aria-hidden="true">{formatAccountDelta(delta, true)}</span>
                <span className="sr-only">1-month change hidden</span>
              </>
            ) : (
              formatAccountDelta(delta)
            )}
          </span>
        )}
      </span>
      <ChevronRightIcon size={16} />
    </button>
  )
}
