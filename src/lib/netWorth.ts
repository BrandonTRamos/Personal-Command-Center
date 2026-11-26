// Net worth: every rule for Accounts and Balances, shared by the app and (later) the agent tools. No DOM or AWS imports.
// Terms (Account, Kind, Asset / Debt, Balance) are defined in GLOSSARY.md; the spec is .scratch/net-worth-tracker/spec.md.
import type { Account, AccountKind, Balance } from '../data/types'
import { addDays, fromISODate, isISODate, toISODate } from './dates'

export const ACCOUNT_NAME_MAX = 100
export const ACCOUNT_HELD_AT_MAX = 100

/** The Kinds in the page's order: the four Asset Kinds (the bar's order), then Debt. */
export const KINDS: readonly AccountKind[] = ['retirement', 'investments', 'cash', 'property', 'debt']
export const ASSET_KINDS: readonly AccountKind[] = KINDS.filter((k) => k !== 'debt')

const KIND_LABELS: Record<AccountKind, string> = { retirement: 'Retirement', investments: 'Investments', cash: 'Cash', property: 'Property', debt: 'Debt' }
export const kindLabel = (kind: AccountKind) => KIND_LABELS[kind]
export const isKind = (value: unknown): value is AccountKind => typeof value === 'string' && (KINDS as readonly string[]).includes(value)
/** Debt Accounts are Debts; every other Kind is an Asset. */
export const isDebt = (kind: AccountKind) => kind === 'debt'

/** What Brandon sets on an Account (not when it was made). An empty held at is left out. */
export type AccountFields = Pick<Account, 'name' | 'kind' | 'heldAt'>
export type AccountInput = { [K in keyof AccountFields]?: unknown }

/** How each field is named in error messages: the agent tools' argument names by default. */
export const MCP_ACCOUNT_NAMES: Record<keyof AccountFields, string> = { name: 'name', kind: 'kind', heldAt: 'held_at' }
export const APP_ACCOUNT_NAMES: Record<keyof AccountFields, string> = { name: 'Name', kind: 'Kind', heldAt: 'Held at' }

type AccountCheck = { ok: true; fields: AccountFields } | { ok: false; error: string; existingId?: string }

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Trimmed fields, or why they can't be saved. A second Account with the same name (ignoring case) is refused with the
 * existing one's id; `id` is the Account being edited.
 */
export function checkAccount(input: AccountInput, context: { accounts: Account[]; id?: string }, names: Record<keyof AccountFields, string> = MCP_ACCOUNT_NAMES): AccountCheck {
  const text: Partial<Record<'name' | 'heldAt', string>> = {}
  for (const [key, max] of [['name', ACCOUNT_NAME_MAX], ['heldAt', ACCOUNT_HELD_AT_MAX]] as const) {
    const raw = input[key]
    if (raw !== undefined && raw !== null && typeof raw !== 'string') return { ok: false, error: `${names[key]} must be a string` }
    const value = (raw ?? '').trim()
    if (value.length > max) return { ok: false, error: `${names[key]} must be at most ${max} characters` }
    if (value) text[key] = value
  }
  if (!text.name) return { ok: false, error: `${names.name} is required` }
  if (!isKind(input.kind)) return { ok: false, error: `${names.kind} must be ${KINDS.map(kindLabel).join(', ').replace(/, (?=[^,]*$)/, ' or ')}` }
  const existing = context.accounts.find((a) => a.id !== context.id && sameName(a.name, text.name!))
  if (existing) return { ok: false, error: `You already have an account called ${existing.name.trim()}`, existingId: existing.id }
  return { ok: true, fields: { name: text.name, kind: input.kind, ...(text.heldAt ? { heldAt: text.heldAt } : {}) } }
}

export const BALANCE_MAX = 1_000_000_000

const AMOUNT_HINT = 'Enter the balance in dollars, like 268400 or $268,400.50.'
const NEGATIVE = 'The balance can’t be negative. For a Debt, enter what you owe.'
const CENTS = 'The balance can have at most two decimal places (cents).'

type AmountCheck = { ok: true; amount: number } | { ok: false; error: string }

/**
 * A Balance's amount in dollars, from the amount box's text ("$268,400.50", "268400.5"; `$` and commas dropped) or an
 * agent's number: 0 to BALANCE_MAX with at most two decimal places.
 */
export function parseAmount(input: unknown): AmountCheck {
  let amount: number
  if (typeof input === 'number') amount = input
  else if (typeof input === 'string') {
    const cleaned = input.trim().replace(/[$,\s]/g, '')
    if (cleaned.startsWith('-')) return { ok: false, error: NEGATIVE }
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) return { ok: false, error: AMOUNT_HINT }
    if (/\.\d{3,}$/.test(cleaned)) return { ok: false, error: CENTS }
    amount = Number(cleaned)
  } else return { ok: false, error: AMOUNT_HINT }
  if (!Number.isFinite(amount)) return { ok: false, error: AMOUNT_HINT }
  if (amount < 0) return { ok: false, error: NEGATIVE }
  if (amount > BALANCE_MAX) return { ok: false, error: `The balance can be at most ${formatMoney(BALANCE_MAX)}.` }
  const cents = Math.round(amount * 100)
  if (Math.abs(cents - amount * 100) > 1e-6) return { ok: false, error: CENTS }
  return { ok: true, amount: cents / 100 }
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const withCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/**
 * Dollars, with cents only when there are some ("$268,400.50", "$1,200", "-$12,000"). Totals keep their cents too, so
 * the figure, Assets, Debts and each subtotal shown always add up exactly.
 */
export const formatMoney = (amount: number) => (Number.isInteger(amount) ? dollars : withCents).format(amount)

/** A Balance's id: its Account and day, so recording again that day (from any device or agent) writes the same row. */
export const balanceId = (accountId: string, date: string) => `${accountId}:${date}`

export type BalanceInput = { accountId: string; amount: unknown; date: unknown }
export type BalanceContext = {
  accounts: Account[]
  balances: Balance[]
  /** Today in the app's timezone, `YYYY-MM-DD`. */
  today: string
  /** The agent recording it; left out when Brandon is. */
  by?: string
}
/** The Balance to write, and the one recorded that day it replaces (same id). */
export type BalanceRecord = { ok: true; balance: Balance; replaces: Balance | undefined } | { ok: false; error: string }

/** What recording a Balance writes, or why it can't. One per Account per day: a second one replaces the first. */
export function recordBalance(input: BalanceInput, context: BalanceContext): BalanceRecord {
  const account = context.accounts.find((a) => a.id === input.accountId)
  if (!account) return { ok: false, error: 'That account isn’t in your list.' }
  const { date } = input
  if (typeof date !== 'string' || !isISODate(date)) return { ok: false, error: 'The date should be a real day, like 2026-11-01.' }
  if (date > context.today) return { ok: false, error: 'A balance can’t be dated in the future.' }
  const amount = parseAmount(input.amount)
  if (!amount.ok) return amount
  const id = balanceId(account.id, date)
  const balance: Balance = { id, accountId: account.id, date, amount: amount.amount, ...(context.by ? { source: context.by } : {}) }
  return { ok: true, balance, replaces: context.balances.find((b) => b.id === id) }
}

/** An Account's Balance on a day: its latest Balance dated on or before it; none yet = undefined (counts as nothing). */
export function balanceOn(accountId: string, balances: Balance[], day: string): Balance | undefined {
  let latest: Balance | undefined
  for (const b of balances) if (b.accountId === accountId && b.date <= day && (!latest || b.date > latest.date)) latest = b
  return latest
}

export type AccountRow = { account: Account; balance: Balance | undefined }
export type KindGroup = { kind: AccountKind; total: number; rows: AccountRow[] }
export type KindShare = { kind: AccountKind; total: number; share: number }
export type NetWorthDay = {
  netWorth: number
  assets: number
  debts: number
  /** One per Kind with Accounts, in KINDS order; rows by name. */
  groups: KindGroup[]
  /** The Asset Kinds with something in them, in KINDS order, each a share of the Assets (for the bar). */
  shares: KindShare[]
}

/** Adds dollar amounts in whole cents, so $0.10 + $0.20 is $0.30. */
const sum = (amounts: number[]) => amounts.reduce((cents, a) => cents + Math.round(a * 100), 0) / 100

const byName = (a: Account, b: Account) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id)

/**
 * Net worth on a day: each Account at its Balance on that day, Assets minus Debts, with the page's groups and the
 * Asset Kinds' shares. Balances whose Account is gone are ignored.
 */
export function netWorthOn(accounts: Account[], balances: Balance[], day: string): NetWorthDay {
  const groups: KindGroup[] = []
  for (const kind of KINDS) {
    const rows = accounts
      .filter((a) => a.kind === kind)
      .sort(byName)
      .map((account) => ({ account, balance: balanceOn(account.id, balances, day) }))
    if (rows.length) groups.push({ kind, rows, total: sum(rows.map((r) => r.balance?.amount ?? 0)) })
  }
  const assets = sum(groups.filter((g) => !isDebt(g.kind)).map((g) => g.total))
  const debts = sum(groups.filter((g) => isDebt(g.kind)).map((g) => g.total))
  const shares = groups
    .filter((g) => !isDebt(g.kind) && g.total > 0)
    .map((g) => ({ kind: g.kind, total: g.total, share: g.total / assets }))
  return { netWorth: sum([assets, -debts]), assets, debts, groups, shares }
}

const fShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const fYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** "today", "yesterday", "Nov 1", or "Dec 31, 2025" when it isn't this year. */
export function balanceDay(date: string, today: string): string {
  if (date === today) return 'today'
  if (date === toISODate(addDays(fromISODate(today), -1))) return 'yesterday'
  return (date.slice(0, 4) === today.slice(0, 4) ? fShort : fYear).format(fromISODate(date))
}

/** An Account row's freshness line: "Updated Nov 1", "Updated Nov 1 by Inbox agent", or "No balance yet". */
export function balanceUpdated(balance: Balance | undefined, today: string): string {
  if (!balance) return 'No balance yet'
  return `Updated ${balanceDay(balance.date, today)}${balance.source ? ` by ${balance.source}` : ''}`
}

/**
 * What the Account sheet says before saving a new Kind: the Account's whole history moves to the other group (and,
 * across Assets and Debts, changes past Net worth). Null when nothing moves.
 */
export function kindChangeWarning(account: Pick<Account, 'name' | 'kind'>, kind: AccountKind, balances: number): string | null {
  if (kind === account.kind || balances === 0) return null
  const name = account.name.trim()
  const move = `from ${kindLabel(account.kind)} to ${kindLabel(kind)}`
  const what =
    balances === 1
      ? `${name}’s balance will move ${move}.`
      : `${balances === 2 ? 'Both' : `All ${balances}`} of ${name}’s balances will move ${move}, back to the first one.`
  if (isDebt(kind) === isDebt(account.kind)) return what
  const side = isDebt(kind) ? 'what you owe' : 'what you own'
  return `${what} ${balances === 1 ? 'It’ll' : 'They’ll'} count as ${side}, so your Net worth will change on every day since.`
}

/** An Account's Balances, newest first (the Account sheet's history). */
export const balanceHistory = (accountId: string, balances: Balance[]) => balances.filter((b) => b.accountId === accountId).sort((a, b) => b.date.localeCompare(a.date))

/** Who recorded a Balance: the agent, or "You". */
export const recordedBy = (balance: Balance) => balance.source ?? 'You'

/** Correcting a Balance writes, besides what recording writes, the removal of the old one when its day changed. */
export type BalanceCorrection = { ok: true; balance: Balance; replaces: Balance | undefined; removes: Balance | undefined } | { ok: false; error: string }

/**
 * A Balance from the history, corrected in the app: its new amount and day, checked as recording is, and now Brandon's.
 * Moved to another day, the old one goes and any Balance already on the new day is replaced.
 */
export function correctBalance(old: Balance, input: { amount: unknown; date: unknown }, context: Omit<BalanceContext, 'by'>): BalanceCorrection {
  const result = recordBalance({ accountId: old.accountId, ...input }, context)
  if (!result.ok) return result
  return { ...result, removes: result.balance.id === old.id ? undefined : old }
}
