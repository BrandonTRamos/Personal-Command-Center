// The Net worth agent tools over a small Accounts and Balances store. No AWS imports; every rule is in src/lib/netWorth.ts.
// record_balance never returns a dollar amount: a key with only that permission can't learn Brandon's figures.
import type { Account, Balance } from '../../../src/data/types'
import { balanceOn, freshness, isClosed, recordBalance } from '../../../src/lib/netWorth'
import { validateKeys } from './house'

export type NetWorthStore = {
  accounts(): Promise<Account[]>
  balances(): Promise<Balance[]>
  /**
   * Writes the Balance. Its id is its Account and day, so one already there that day is replaced; `replaces` says
   * whether the list read showed one (another device may have created or deleted it since).
   */
  saveBalance(balance: Balance, replaces: boolean): Promise<void>
}

/** A refusal the agent reads as text (server.ts shows only these and HouseError). */
export class NetWorthError extends Error {}

const byName = (a: Account, b: Account) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id)
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const openAccounts = (accounts: Account[], today: string) => accounts.filter((a) => !isClosed(a, today)).sort(byName)

/** An open Account as a recording agent sees it: no amounts. `lastUpdated` null = no Balance yet. */
function accountView(account: Account, balances: Balance[], today: string) {
  return {
    id: account.id, name: account.name, kind: account.kind, heldAt: account.heldAt ?? null,
    lastUpdated: balanceOn(account.id, balances, today)?.date ?? null,
    outOfDate: freshness(account, balances, today) === 'out_of_date',
  }
}

const openList = (open: Account[]) => (open.length ? `Open accounts: ${open.map((a) => a.name).join(', ')}.` : 'There are no open accounts; Brandon adds them in the app.')
const required = (field: string) => new NetWorthError(`${field} is required to record a balance. Call record_balance with no arguments to list the accounts.`)

/** By id, else by name matched exactly ignoring case (open Accounts first: names are unique only among them). */
function findAccount(accounts: Account[], open: Account[], ref: unknown): Account | undefined {
  if (typeof ref !== 'string') return undefined
  return accounts.find((a) => a.id === ref) ?? open.find((a) => sameName(a.name, ref)) ?? accounts.find((a) => sameName(a.name, ref))
}

/**
 * record_balance. No arguments: the open Accounts (id, name, Kind, held at, last updated, Out of date), recording
 * nothing. With `account` and `amount` (and optional `date`, default today, and `confirm`): records the Balance tagged
 * with the agent through the app's rules (`recordBalance`, incl. the swing check) and returns what it recorded, whether
 * it replaced one that day, and the list. Never adds, edits, closes or deletes an Account.
 */
export async function recordBalanceTool(store: NetWorthStore, args: Record<string, unknown>, today: string, agent: string) {
  validateKeys(args, ['account', 'amount', 'date', 'confirm'])
  const [accounts, balances] = await Promise.all([store.accounts(), store.balances()])
  const open = openAccounts(accounts, today)
  const list = (all: Balance[]) => open.map((a) => accountView(a, all, today))
  if (Object.keys(args).length === 0) return { accounts: list(balances) }

  if (args.account === undefined || args.account === null || args.account === '') throw required('account')
  if (args.amount === undefined || args.amount === null || args.amount === '') throw required('amount')
  if (args.confirm !== undefined && typeof args.confirm !== 'boolean') throw new NetWorthError('confirm must be true or false')
  const account = findAccount(accounts, open, typeof args.account === 'string' ? args.account.trim() : args.account)
  if (!account) {
    const shown = typeof args.account === 'string' ? args.account.trim() : String(args.account)
    throw new NetWorthError(`No open account called “${shown}”. ${openList(open)} Call record_balance with no arguments for their ids.`)
  }
  const result = recordBalance(
    { accountId: account.id, amount: args.amount, date: args.date ?? today, confirm: args.confirm === true },
    { accounts, balances, today, by: agent },
  )
  if (!result.ok) {
    // A Closed Account's refusal also names the ones it can record against.
    throw new NetWorthError(isClosed(account, typeof args.date === 'string' ? args.date : today) ? `${result.error} ${openList(open)}` : result.error)
  }
  await store.saveBalance(result.balance, Boolean(result.replaces))
  const after = [...balances.filter((b) => b.id !== result.balance.id), result.balance]
  return {
    recorded: { accountId: account.id, account: account.name, date: result.balance.date, recordedBy: agent },
    replaced: Boolean(result.replaces),
    accounts: list(after),
  }
}
