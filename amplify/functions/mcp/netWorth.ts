// The Net worth agent tools over a small Accounts and Balances store. No AWS imports; every rule is in src/lib/netWorth.ts.
// record_balance never returns a dollar amount: a key with only that permission can't learn Brandon's figures. Reading
// them is get_net_worth, its own permission (both opt-in, OPT_IN_SCOPES in agent-keys/policy.ts).
import type { Account, Balance, HoldingsRecord } from '../../../src/data/types'
import { isISODate } from '../../../src/lib/dates'
import { byValue, dropsHoldings, newestHoldings } from '../../../src/lib/holdings'
import {
  balanceOn,
  byAccountName,
  closedAccounts,
  freshnessOf,
  isClosed,
  netWorthHistory,
  netWorthOn,
  recordBalance,
  sameName,
} from '../../../src/lib/netWorth'
import { historyStart } from '../../../src/lib/netWorthChart'
import { validateKeys } from './house'

export type NetWorthStore = {
  accounts(): Promise<Account[]>
  balances(): Promise<Balance[]>
  /**
   * Writes the Balance. Its id is its Account and day, so one already there that day is replaced; `replaces` says
   * whether the list read showed one (another device may have created or deleted it since).
   */
  saveBalance(balance: Balance, replaces: boolean): Promise<void>
  /** Deletes a day's Holdings record (id = its Balance's), as tidying: a record whose Balance changed no longer counts anyway. */
  deleteHoldings(id: string): Promise<void>
  /** Every Holdings record, read only for get_net_worth with holdings: true. Whether one counts is decided here, not by the store. */
  holdings(): Promise<HoldingsRecord[]>
  /** The configured Net worth history start date (`YYYY-MM-DD`), or null when unset (start from the first Balance). */
  startDate(): Promise<string | null>
}

/** A refusal the agent reads as text (server.ts shows only these and HouseError). */
export class NetWorthError extends Error {}

const openAccounts = (accounts: Account[], today: string) =>
  accounts.filter((a) => !isClosed(a, today)).sort(byAccountName)

/** An open Account as a recording agent sees it: no amounts. `lastUpdated` null = no Balance yet. */
function accountView(account: Account, balances: Balance[], today: string) {
  const balance = balanceOn(account.id, balances, today)
  return {
    id: account.id,
    name: account.name,
    kind: account.kind,
    heldAt: account.heldAt ?? null,
    lastUpdated: balance?.date ?? null,
    outOfDate: freshnessOf(account, balance, today) === 'out_of_date',
  }
}

const openList = (open: Account[]) =>
  open.length
    ? `Open accounts: ${open.map((a) => a.name).join(', ')}.`
    : 'There are no open accounts; Brandon adds them in the app.'
const required = (field: string) =>
  new NetWorthError(
    `${field} is required to record a balance. Call record_balance with no arguments to list the accounts.`,
  )

/** By id, else by name matched exactly ignoring case (open Accounts first: names are unique only among them). */
function findAccount(accounts: Account[], open: Account[], ref: unknown): Account | undefined {
  if (typeof ref !== 'string') return undefined
  return (
    accounts.find((a) => a.id === ref) ??
    open.find((a) => sameName(a.name, ref)) ??
    accounts.find((a) => sameName(a.name, ref))
  )
}

/**
 * record_balance. No arguments: the open Accounts (id, name, Kind, held at, last updated, Out of date), recording
 * nothing. With `account` and `amount` (and optional `date`, default today, and `confirm`): records the Balance tagged
 * with the agent through the app's rules (`recordBalance`, incl. the swing check) and returns what it recorded, whether
 * it replaced one that day, and the list. Never adds, edits, closes or deletes an Account.
 */
export async function recordBalanceTool(
  store: NetWorthStore,
  args: Record<string, unknown>,
  today: string,
  agent: string,
) {
  validateKeys(args, ['account', 'amount', 'date', 'confirm'])
  const [accounts, balances] = await Promise.all([store.accounts(), store.balances()])
  const open = openAccounts(accounts, today)
  const list = (all: Balance[]) => open.map((a) => accountView(a, all, today))
  if (Object.keys(args).length === 0) return { accounts: list(balances) }

  if (args.account === undefined || args.account === null || args.account === '') throw required('account')
  if (args.amount === undefined || args.amount === null || args.amount === '') throw required('amount')
  if (args.confirm !== undefined && typeof args.confirm !== 'boolean')
    throw new NetWorthError('confirm must be true or false')
  const account = findAccount(accounts, open, typeof args.account === 'string' ? args.account.trim() : args.account)
  if (!account) {
    const shown = typeof args.account === 'string' ? args.account.trim() : String(args.account)
    throw new NetWorthError(
      `No open account called “${shown}”. ${openList(open)} Call record_balance with no arguments for their ids.`,
    )
  }
  const result = recordBalance(
    { accountId: account.id, amount: args.amount, date: args.date ?? today, confirm: args.confirm === true },
    { accounts, balances, today, by: agent },
  )
  if (!result.ok) {
    // A Closed Account's refusal also names the ones it can record against.
    throw new NetWorthError(
      isClosed(account, typeof args.date === 'string' ? args.date : today)
        ? `${result.error} ${openList(open)}`
        : result.error,
    )
  }
  await store.saveBalance(result.balance, Boolean(result.replaces))
  // Over a file's Balance, that day's Holdings no longer add up to it (holdingsCount), so they stop showing at once; the
  // record is deleted as tidying, and a failed delete changes nothing the app or an agent sees.
  if (dropsHoldings(result.replaces, result.balance)) {
    await store
      .deleteHoldings(result.balance.id)
      .catch((err: unknown) =>
        console.warn('Couldn’t delete a replaced Holdings record', err instanceof Error ? err.message : err),
      )
  }
  const after = [...balances.filter((b) => b.id !== result.balance.id), result.balance]
  return {
    recorded: { accountId: account.id, account: account.name, date: result.balance.date, recordedBy: agent },
    replaced: Boolean(result.replaces),
    accounts: list(after),
  }
}

export const MONTHS_DEFAULT = 24
export const MONTHS_MAX = 120

/** A day's Holdings as an agent reads them: largest value first, a missing value (symbol too) null. Null for none. */
function holdingsView(record: HoldingsRecord | undefined) {
  if (!record) return null
  return {
    date: record.date,
    items: byValue(record.holdings).map((h) => ({
      name: h.name,
      symbol: h.symbol || null,
      quantity: h.quantity,
      price: h.price,
      value: h.value,
      costBasis: h.costBasis,
    })),
  }
}

/** Who recorded a Balance, as an agent reads it: the agent's name, or "user" for Brandon's own. */
const recorder = (balance: Balance) => balance.source ?? 'user'

/** The last `months` month ends on or before today, oldest first. */
function monthEnds(today: string, months: number): string[] {
  const [y, m] = today.split('-').map(Number)
  const end = (index: number) =>
    new Date(Date.UTC(Math.floor(index / 12), (index % 12) + 1, 0)).toISOString().slice(0, 10)
  // Month index of the latest month end on or before today: this month when today is its last day, else last month.
  const latest = y * 12 + (m - 1) - (end(y * 12 + (m - 1)) === today ? 0 : 1)
  return Array.from({ length: months }, (_, i) => end(latest - (months - 1 - i)))
}

/**
 * get_net_worth. Read-only: Net worth today with its Assets and Debts, the total per Kind, each open Account at its
 * Balance (with its date, who recorded it and whether it is Out of date), the Closed Accounts, and Net worth at each of
 * the last `months` month ends. Both views share the same totals, so the totals add up from the Accounts and the
 * history matches the page's chart on the same days. With `holdings: true`, each open Account also carries its newest
 * Holdings that still count (or null); Closed Accounts carry none.
 */
export async function getNetWorthTool(store: NetWorthStore, args: Record<string, unknown>, today: string) {
  validateKeys(args, ['months', 'holdings'])
  const months = args.months === undefined ? MONTHS_DEFAULT : args.months
  if (typeof months !== 'number' || !Number.isInteger(months) || months < 1 || months > MONTHS_MAX) {
    throw new NetWorthError(`months must be a whole number from 1 to ${MONTHS_MAX}.`)
  }
  if (args.holdings !== undefined && typeof args.holdings !== 'boolean')
    throw new NetWorthError('holdings must be true or false.')
  const [accounts, balances, startDate, records] = await Promise.all([
    store.accounts(),
    store.balances(),
    store.startDate(),
    args.holdings ? store.holdings() : undefined,
  ])
  // Each Account's newest Holdings that still count for their Balance (holdingsCount), keyed by Account.
  const held = records && new Map(newestHoldings(records, balances).map((r) => [r.accountId, r]))
  const day = netWorthOn(accounts, balances, today)
  // Before the first Balance nothing is known, and never before the configured start date (like the chart, earlier
  // Balances still carry forward into later dates).
  const floor = historyStart(accounts, balances, today, startDate)
  const historyStartDate = startDate && isISODate(startDate) ? startDate : null
  return {
    asOf: today,
    startDate: historyStartDate,
    netWorth: day.netWorth,
    assets: day.assets,
    debts: day.debts,
    byKind: day.groups.map((g) => ({ kind: g.kind, total: g.total })),
    accounts: day.groups
      .flatMap((g) => g.rows)
      .map(({ account, balance }) => ({
        id: account.id,
        name: account.name,
        kind: account.kind,
        heldAt: account.heldAt ?? null,
        balance: balance?.amount ?? null,
        date: balance?.date ?? null,
        recordedBy: balance ? recorder(balance) : null,
        outOfDate: freshnessOf(account, balance, today) === 'out_of_date',
        ...(held ? { holdings: holdingsView(held.get(account.id)) } : {}),
      })),
    closedAccounts: closedAccounts(accounts, today).map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      heldAt: a.heldAt ?? null,
      closedOn: a.closedOn!,
    })),
    history: floor
      ? netWorthHistory(
          accounts,
          balances,
          monthEnds(today, months).filter((date) => date >= floor),
        )
      : [],
  }
}
