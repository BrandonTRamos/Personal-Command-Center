import { useMemo, useState } from 'react'
import '../networth.css'
import { AccountSheet } from '../components/AccountSheet'
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { NetWorthChart } from '../components/NetWorthChart'
import type { Account, Balance } from '../data/types'
import { toISODate } from '../lib/dates'
import { balanceUpdated, formatMoney, isDebt, kindLabel, netWorthOn, type AccountRow, type KindShare } from '../lib/netWorth'
import { changeLine, DEFAULT_PERIOD, netWorthChange, netWorthChart, PERIODS, type Period } from '../lib/netWorthChart'
import { useNow } from '../lib/now'
import { useInView } from '../lib/useInView'
import { useNetWorth } from '../lib/useNetWorth'

type Props = {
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
export function NetWorth({ desktop = false, onBack }: Props) {
  const api = useNetWorth()
  const today = toISODate(useNow())
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  // The sheet: a new Account (null id) or the one opened.
  const [editing, setEditing] = useState<{ id: string | null } | null>(null)
  const editAccount = editing?.id ? api.accounts.find((a) => a.id === editing.id) : undefined

  const day = useMemo(() => netWorthOn(api.accounts, api.balances, today), [api.accounts, api.balances, today])
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD)
  const points = useMemo(() => netWorthChart(api.accounts, api.balances, period, today), [api.accounts, api.balances, period, today])
  const change = changeLine(netWorthChange(points), today)
  const count = api.accounts.length
  const summary = !api.ready ? 'Loading…' : count ? `${count} ${count === 1 ? 'account' : 'accounts'}` : 'Add what you own and owe'

  const addAccount = (account: Account, first?: Balance) => {
    api.addAccount(account)
    if (first) api.saveBalance(first)
  }

  return (
    <>
      {!desktop && <NavTitle title="Net worth" shown={!titleInView} />}
      <div className={desktop ? 'dt-content net-worth net-worth-desktop' : 'screen stack-18 net-worth'}>
        {!desktop && onBack && (
          <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
            <ChevronLeftIcon size={20} />
            More
          </button>
        )}
        <header className={desktop ? 'dt-head' : 'screen-head'}>
          <div className="stack-6">
            {desktop && <div className="eyebrow-date">{summary}</div>}
            <h1 ref={titleRef} className="title">
              Net worth
            </h1>
            {!desktop && <div className="muted-13">{summary}</div>}
          </div>
          <button type="button" className="icon-btn solid" aria-label="New account" onClick={() => setEditing({ id: null })}>
            <PlusIcon />
          </button>
        </header>

        {api.ready && count === 0 && (
          <div className="empty nw-empty">
            <p>Add each account once: retirement and brokerage accounts, cash, the house, the mortgage and any loans. Then record their balances when you like.</p>
            <button type="button" className="btn primary" onClick={() => setEditing({ id: null })}>
              Add your first account
            </button>
          </div>
        )}

        {count > 0 && (
          <div className="nw-layout">
            <div className="nw-overview stack-16">
              <section className="card nw-figure" aria-label="Net worth today">
                <span className="nw-figure-label">Today</span>
                <strong className="nw-figure-amount" data-negative={day.netWorth < 0}>
                  {formatMoney(day.netWorth)}
                </strong>
                {change && <span className="nw-change">{change}</span>}
                {points.length > 1 ? <NetWorthChart points={points} today={today} /> : <p className="nw-chart-empty">Record a balance for an earlier day to see how your Net worth changes.</p>}
                {points.length > 1 && (
                  <div className="segmented three nw-periods" role="group" aria-label="Period">
                    {PERIODS.map((p) => (
                      <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="nw-totals">
                  <div className="nw-total">
                    <span>Assets</span>
                    <strong>{formatMoney(day.assets)}</strong>
                  </div>
                  <div className="nw-total">
                    <span>Debts</span>
                    <strong>{formatMoney(day.debts)}</strong>
                  </div>
                </div>
              </section>
              {day.shares.length > 0 && <KindBar shares={day.shares} />}
            </div>

            <div className="nw-groups stack-16">
              {day.groups.map((group) => (
                <section key={group.kind} className="stack-10" aria-label={kindLabel(group.kind)}>
                  <h2 className="group-head nw-group-head" data-kind={group.kind}>
                    <span className="nw-group-name">
                      <span className="kind-dot" />
                      {kindLabel(group.kind)}
                    </span>
                    <span className="nw-subtotal">{formatMoney(group.total)}</span>
                  </h2>
                  <div className="card nw-list">
                    {group.rows.map((row) => (
                      <AccountRowButton key={row.account.id} row={row} today={today} onOpen={() => setEditing({ id: row.account.id })} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        )}
      </div>

      {editing && (editing.id === null || editAccount) && (
        <AccountSheet
          key={editing.id ?? 'new'}
          account={editAccount}
          accounts={api.accounts}
          balances={api.balances}
          today={today}
          onAdd={addAccount}
          onUpdate={api.updateAccount}
          onBalance={api.saveBalance}
          onDeleteBalance={api.deleteBalance}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

/** How the Assets split across Retirement, Investments, Cash and Property, with a key. Debts aren't in it. */
function KindBar({ shares }: { shares: KindShare[] }) {
  return (
    <section className="card nw-bar-card" aria-label="Assets by kind">
      <div className="nw-bar" aria-hidden="true">
        {shares.map((s) => (
          <span key={s.kind} data-kind={s.kind} style={{ flexGrow: s.share }} />
        ))}
      </div>
      <ul className="nw-key">
        {shares.map((s) => (
          <li key={s.kind} data-kind={s.kind}>
            <span className="kind-dot" />
            <span className="nw-key-name">{kindLabel(s.kind)}</span>
            <span className="nw-key-share">{percent(s.share)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** An Account: its name, where it's held and when its Balance was last updated, then the Balance. */
function AccountRowButton({ row, today, onOpen }: { row: AccountRow; today: string; onOpen: () => void }) {
  const { account, balance } = row
  const meta = [account.heldAt, balanceUpdated(balance, today)].filter(Boolean).join(' · ')
  return (
    <button type="button" className="nw-row" onClick={onOpen}>
      <span className="nw-row-text">
        <span className="nw-row-name">{account.name}</span>
        <span className="nw-row-meta">{meta}</span>
      </span>
      <span className="nw-row-amount" data-empty={!balance}>
        {balance ? formatMoney(balance.amount) : '—'}
        {balance && isDebt(account.kind) && <span className="sr-only"> owed</span>}
      </span>
      <ChevronRightIcon size={16} />
    </button>
  )
}
