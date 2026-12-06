// Net worth: every rule for Accounts and Balances, shared by the app and (later) the agent tools. No DOM or AWS imports.
// Terms (Account, Kind, Asset / Debt, Balance) are defined in GLOSSARY.md; the spec is .scratch/net-worth-tracker/spec.md.
import type { Account, AccountKind, Balance, NewTask, Task, UpdateRhythm } from '../data/types'
import { addDays, dayDiff, fromISODate, isISODate, monthsBefore, toISODate } from './dates'
import { deviceFlag, type FlagStore } from './deviceFlag'
import { messageLabel } from './messageLabel'

export const ACCOUNT_NAME_MAX = 100
export const ACCOUNT_HELD_AT_MAX = 100

/** The Kinds in the page's order: the four Asset Kinds (the bar's order), then Debt. */
export const KINDS: readonly AccountKind[] = ['retirement', 'investments', 'cash', 'property', 'debt']
export const ASSET_KINDS: readonly AccountKind[] = KINDS.filter((k) => k !== 'debt')

const KIND_LABELS: Record<AccountKind, string> = { retirement: 'Retirement', investments: 'Investments', cash: 'Cash', property: 'Property', debt: 'Debt' }
export const kindLabel = (kind: AccountKind) => KIND_LABELS[kind]
/** Short names for the bar's key on the phone, where all four fit on one line (kindLabel everywhere else). */
export const KIND_SHORT_LABELS: Record<AccountKind, string> = { retirement: 'Retire', investments: 'Inv', cash: 'Cash', property: 'Prop', debt: 'Debt' }
export const kindShortLabel = (kind: AccountKind) => KIND_SHORT_LABELS[kind]
export const isKind = (value: unknown): value is AccountKind => typeof value === 'string' && (KINDS as readonly string[]).includes(value)
/** Debt Accounts are Debts; every other Kind is an Asset. */
export const isDebt = (kind: AccountKind) => kind === 'debt'

/** Debts as a share of Assets for the Debts tile: "37% ratio". Nothing unless both are above zero. No amount in it, so
 * it stays shown with Hide amounts on. */
export function debtRatioLabel(assets: number, debts: number): string | null {
  if (assets <= 0 || debts <= 0) return null
  return `${Math.round((debts / assets) * 100)}% ratio`
}

/** The update rhythms an Account can have, in months, and how old its latest Balance may be before it's Out of date. */
export const RHYTHMS: readonly UpdateRhythm[] = [1, 3, 6, 12]
const OUT_OF_DATE_AFTER_DAYS: Record<UpdateRhythm, number> = { 1: 35, 3: 100, 6: 190, 12: 380 }
export const isRhythm = (value: unknown): value is UpdateRhythm => (RHYTHMS as readonly unknown[]).includes(value)
/** A new Account's rhythm: monthly, or every 6 months for Property (the house isn't flagged all year). */
export const defaultRhythm = (kind: AccountKind): UpdateRhythm => (kind === 'property' ? 6 : 1)
/** An Account's update rhythm: the one set on it, else its Kind's default. */
export const rhythmOf = (account: Pick<Account, 'kind' | 'updateEvery'>): UpdateRhythm => account.updateEvery ?? defaultRhythm(account.kind)
const RHYTHM_LABELS: Record<UpdateRhythm, string> = { 1: 'Every month', 3: 'Every 3 months', 6: 'Every 6 months', 12: 'Every year' }
export const rhythmLabel = (every: UpdateRhythm) => RHYTHM_LABELS[every]

/** What Brandon sets on an Account (not when it was made). An empty held at is left out, and so is an unset rhythm. */
export type AccountFields = Pick<Account, 'name' | 'kind' | 'heldAt' | 'updateEvery'>
export type AccountInput = { [K in keyof AccountFields]?: unknown }

/** How each field is named in error messages (Accounts are added and edited in the app only). */
const names: Record<keyof AccountFields, string> = { name: 'Name', kind: 'Kind', heldAt: 'Held at', updateEvery: 'Update every' }

type AccountCheck = { ok: true; fields: AccountFields } | { ok: false; error: string; existingId?: string }

/** Two names (or titles) that match apart from case and surrounding spaces. */
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** How an Account is named in messages ("Couldn't save “…”"). */
export const accountLabel = (account: Pick<Account, 'name'>) => messageLabel(account.name)

/**
 * Trimmed fields, or why they can't be saved. A second open Account with the same name (ignoring case) is refused
 * with the existing one's id; `id` is the Account being edited.
 */
export function checkAccount(input: AccountInput, context: { accounts: Account[]; id?: string }): AccountCheck {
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
  const { updateEvery } = input
  if (updateEvery !== undefined && !isRhythm(updateEvery)) return { ok: false, error: `${names.updateEvery} must be 1, 3, 6 or 12 months` }
  // Names are unique among open Accounts: a Closed one's name can be reused, and a Closed one can share an open one's.
  const editing = context.accounts.find((a) => a.id === context.id)
  const existing = editing && !isOpen(editing) ? undefined : context.accounts.find((a) => a.id !== context.id && isOpen(a) && sameName(a.name, text.name!))
  if (existing) return { ok: false, error: `You already have an account called ${existing.name.trim()}`, existingId: existing.id }
  return { ok: true, fields: { name: text.name, kind: input.kind, ...(text.heldAt ? { heldAt: text.heldAt } : {}), ...(updateEvery !== undefined ? { updateEvery } : {}) } }
}

/** Whether saving `fields` would change the Account (an unset rhythm and its Kind's default are the same). */
export function accountChanged(account: Account, fields: AccountFields): boolean {
  return (
    fields.name !== account.name ||
    fields.kind !== account.kind ||
    (fields.heldAt ?? '') !== (account.heldAt ?? '') ||
    rhythmOf(fields) !== rhythmOf(account)
  )
}

/** Whether a Closed Account can be reopened: not while another open Account has its name (ignoring case). */
export function checkReopen(account: Account, accounts: Account[]): { ok: true } | { ok: false; error: string } {
  const clash = accounts.find((a) => a.id !== account.id && isOpen(a) && sameName(a.name, account.name))
  if (clash) return { ok: false, error: `You already have an open account called ${clash.name.trim()}. Rename one of them before reopening this one.` }
  return { ok: true }
}

/**
 * The closing date for an Account, or why not: a real day, today or earlier, and after its latest Balance (a Balance
 * on or after the closing date would never count, so it's deleted first or the Account is closed later).
 */
export function checkClose(account: Account, date: unknown, context: { balances: Balance[]; today: string }): { ok: true; closedOn: string } | { ok: false; error: string } {
  if (typeof date !== 'string' || !isISODate(date)) return { ok: false, error: 'The closing date should be a real day, like 2026-11-01.' }
  if (date > context.today) return { ok: false, error: 'An account can’t be closed on a future day.' }
  const latest = context.balances.filter((b) => b.accountId === account.id && b.date >= date).sort((a, b) => b.date.localeCompare(a.date))[0]
  if (latest) return { ok: false, error: `${account.name.trim()} has a balance on ${shortDay(latest.date, context.today)}. Close it after its last balance, or delete that balance first.` }
  return { ok: true, closedOn: date }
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

/** What a hidden amount shows instead (Hide amounts, hideAmounts.ts). */
export const HIDDEN_AMOUNT = '••••'

const fShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const fYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
/** "Oct 15", or "Oct 15, 2025" when it isn't this year. */
const shortDay = (date: string, today: string) => (date.slice(0, 4) === today.slice(0, 4) ? fShort : fYear).format(fromISODate(date))

/** A Balance's id: its Account and day, so recording again that day (from any device or agent) writes the same row. */
export const balanceId = (accountId: string, date: string) => `${accountId}:${date}`

export type BalanceInput = {
  accountId: string
  amount: unknown
  date: unknown
  /** An agent's confirmation that a figure far from the Balance in force is right (the swing check). */
  confirm?: boolean
}
export type BalanceContext = {
  accounts: Account[]
  balances: Balance[]
  /** Today in the app's timezone, `YYYY-MM-DD`. */
  today: string
  /** The agent recording it; left out when Brandon is. Only an agent's Balance gets the swing check. */
  by?: string
}
/**
 * The Balance to write, and the one recorded that day it replaces (same id). `needsConfirm`: refused only by the swing
 * check, so the same call with `confirm: true` records it.
 */
export type BalanceRecord = { ok: true; balance: Balance; replaces: Balance | undefined } | { ok: false; error: string; needsConfirm?: true }

/** The swing check's limits: an agent's Balance more than 25% and more than $1,000 from the one in force needs confirming. */
export const SWING_SHARE = 0.25
export const SWING_FLOOR = 1_000

/**
 * The Balance an agent's figure is compared with: the one in force on that date, else the next later one. Undefined
 * with no Balance yet.
 */
function swingBase(accountId: string, balances: Balance[], date: string): Balance | undefined {
  const before = balanceOn(accountId, balances, date)
  if (before) return before
  let next: Balance | undefined
  for (const b of balances) if (b.accountId === accountId && b.date > date && (!next || b.date < next.date)) next = b
  return next
}

/** Whether an amount is more than 25% and more than $1,000 away from the one compared with (none or zero: never). */
export function swings(amount: number, base: Balance | undefined): boolean {
  if (!base || base.amount === 0) return false
  const baseCents = Math.round(base.amount * 100)
  const diffCents = Math.abs(Math.round(amount * 100) - baseCents)
  return diffCents > SWING_FLOOR * 100 && diffCents > Math.abs(baseCents) * SWING_SHARE
}

/**
 * What recording a Balance writes, or why it can't. One per Account per day: a second one replaces the first. A Closed
 * Account takes Balances only for days before it closed. An agent's figure far from the Balance in force is refused
 * unless confirmed; the refusal never states that Balance, so a recording-only agent can't learn it.
 */
export function recordBalance(input: BalanceInput, context: BalanceContext): BalanceRecord {
  const account = context.accounts.find((a) => a.id === input.accountId)
  if (!account) return { ok: false, error: 'That account isn’t in your list.' }
  const { date } = input
  if (typeof date !== 'string' || !isISODate(date)) return { ok: false, error: 'The date should be a real day, like 2026-11-01.' }
  if (date > context.today) return { ok: false, error: 'A balance can’t be dated in the future.' }
  if (isClosed(account, date)) {
    return { ok: false, error: `${account.name.trim()} was closed on ${shortDay(account.closedOn!, context.today)}. A balance can only be recorded for a day before then.` }
  }
  const amount = parseAmount(input.amount)
  if (!amount.ok) return amount
  if (context.by && input.confirm !== true && swings(amount.amount, swingBase(account.id, context.balances, date))) {
    return {
      ok: false,
      needsConfirm: true,
      error: `That amount is more than ${SWING_SHARE * 100}% and more than ${formatMoney(SWING_FLOOR)} away from the balance ${account.name.trim()} already has around ${date}. Check it for a missing or extra digit. If it’s right, send the same call again with confirm: true.`,
    }
  }
  const id = balanceId(account.id, date)
  const balance: Balance = { id, accountId: account.id, date, amount: amount.amount, ...(context.by ? { source: context.by } : {}) }
  return { ok: true, balance, replaces: context.balances.find((b) => b.id === id) }
}

/** Closed on a day: its closing date is set and the day is on or after it. From then on it counts as nothing. */
export const isClosed = (account: Pick<Account, 'closedOn'>, day: string) => !!account.closedOn && day >= account.closedOn
/** Open now: no closing date (closing dates are today or earlier, so an Account with one is Closed today). */
export const isOpen = (account: Pick<Account, 'closedOn'>) => !account.closedOn

/** An Account's Balance on a day: its latest Balance dated on or before it; none yet = undefined (counts as nothing). */
export function balanceOn(accountId: string, balances: Balance[], day: string): Balance | undefined {
  let latest: Balance | undefined
  for (const b of balances) if (b.accountId === accountId && b.date <= day && (!latest || b.date > latest.date)) latest = b
  return latest
}

/** An Account's change over the last month, and whether that's good news for Brandon. */
export type AccountDelta = { amount: number; tone: 'good' | 'bad' | 'flat' }

/**
 * The change from the Balance in force a month ago (`monthsBefore`) to the one in force today. None for a Closed
 * Account, or when either is missing or they're the same Balance (nothing recorded in the last month).
 */
export function accountMonthlyDelta(account: Pick<Account, 'id' | 'kind' | 'closedOn'>, balances: Balance[], today: string): AccountDelta | null {
  if (isClosed(account, today)) return null
  const latest = balanceOn(account.id, balances, today)
  const prior = balanceOn(account.id, balances, monthsBefore(today, 1))
  if (!latest || !prior || prior.id === latest.id) return null
  const amount = Math.round((latest.amount - prior.amount) * 100) / 100
  const better = isDebt(account.kind) ? amount < 0 : amount > 0
  return { amount, tone: amount === 0 ? 'flat' : better ? 'good' : 'bad' }
}

/** "+$2,180 (1M)", "-$620 (1M)", "$0 (1M)"; dots alone while amounts are hidden, so neither sign nor size shows. */
export function formatAccountDelta(delta: AccountDelta, hidden = false): string {
  if (hidden) return `${HIDDEN_AMOUNT} (1M)`
  if (delta.amount === 0) return '$0 (1M)'
  return `${delta.amount > 0 ? '+' : '-'}${formatMoney(Math.abs(delta.amount))} (1M)`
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

/** Accounts by name ignoring case, then id. */
export const byAccountName = (a: Account, b: Account) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id)

/**
 * Net worth on a day: each Account at its Balance on that day, Assets minus Debts, with the page's groups and the
 * Asset Kinds' shares. Balances whose Account is gone are ignored, and an Account Closed by that day is left out.
 */
export function netWorthOn(accounts: Account[], balances: Balance[], day: string): NetWorthDay {
  const groups: KindGroup[] = []
  for (const kind of KINDS) {
    const rows = accounts
      .filter((a) => a.kind === kind && !isClosed(a, day))
      .sort(byAccountName)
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

/** "today", "yesterday", "Nov 1", or "Dec 31, 2025" when it isn't this year. */
export function balanceDay(date: string, today: string): string {
  if (date === today) return 'today'
  if (date === toISODate(addDays(fromISODate(today), -1))) return 'yesterday'
  return shortDay(date, today)
}

/**
 * Who recorded a Balance read from Fidelity's positions file (src/lib/fidelityUpload.ts). Reserved: no agent key can
 * have this name (agent-keys/keys.ts), so it never stands for an agent.
 */
export const FIDELITY_FILE = 'Fidelity file'
/** Whether a recorder's name is the reserved "Fidelity file" (ignoring case and spacing). */
export const isFidelityFileName = (name: string) => sameName(name.replace(/\s+/g, ' '), FIDELITY_FILE)

/**
 * An Account row's freshness line: "Updated Nov 1", "Updated Nov 1 by Inbox agent", "Updated Nov 26 · Fidelity file",
 * or "No balance yet".
 */
export function balanceUpdated(balance: Balance | undefined, today: string): string {
  if (!balance) return 'No balance yet'
  const by = !balance.source ? '' : balance.source === FIDELITY_FILE ? ` · ${FIDELITY_FILE}` : ` by ${balance.source}`
  return `Updated ${balanceDay(balance.date, today)}${by}`
}

/** Whether an Account's figure can be trusted: its latest Balance within its rhythm, past it, or none yet; Closed ones never need updating. */
export type Freshness = 'current' | 'out_of_date' | 'no_balance' | 'closed'

/**
 * Out of date: the Account's latest Balance is more than 35, 100, 190 or 380 days old for a rhythm of 1, 3, 6 or 12
 * months (the rhythm plus a few days). It still counts toward Net worth at that Balance. A Closed Account is never Out
 * of date ('closed').
 */
export function freshness(account: Account, balances: Balance[], today: string): Freshness {
  return freshnessOf(account, balanceOn(account.id, balances, today), today)
}

/** `freshness` from the Account's latest Balance, already looked up. */
function freshnessOf(account: Account, latest: Balance | undefined, today: string): Freshness {
  if (isClosed(account, today)) return 'closed'
  if (!latest) return 'no_balance'
  const age = dayDiff(fromISODate(latest.date), fromISODate(today))
  return age > OUT_OF_DATE_AFTER_DAYS[rhythmOf(account)] ? 'out_of_date' : 'current'
}

/** An Account row's freshness line, and whether it carries the needs-updating marker (never colour alone). */
export function accountStatus(account: Account, balances: Balance[], today: string): { needsUpdate: boolean; text: string } {
  const state = freshness(account, balances, today)
  const updated = balanceUpdated(balanceOn(account.id, balances, today), today)
  return { needsUpdate: state === 'out_of_date' || state === 'no_balance', text: state === 'out_of_date' ? `Out of date · ${updated}` : updated }
}

/** The open Accounts that need updating (Out of date, or no Balance yet), each with its latest Balance. */
function needingUpdate(accounts: Account[], balances: Balance[], today: string) {
  return accounts
    .map((account) => ({ account, latest: balanceOn(account.id, balances, today) }))
    .filter(({ account, latest }) => ['out_of_date', 'no_balance'].includes(freshnessOf(account, latest, today)))
}

const accountsNeedUpdating = (count: number) => (count === 1 ? '1 account needs updating' : `${count} accounts need updating`)

/** "2 accounts need updating" (open ones Out of date or with no Balance yet) for the page, or null when none do. */
export function needsUpdatingLabel(accounts: Account[], balances: Balance[], today: string): string | null {
  const count = needingUpdate(accounts, balances, today).length
  return count ? accountsNeedUpdating(count) : null
}

/** How old a stale Balance is, for the banner: "40d" under 45 days, "2 mo" under a year, then "1 yr". */
export function staleAge(ageDays: number): string {
  if (ageDays >= 365) return `${Math.round(ageDays / 365)} yr`
  if (ageDays >= 45) return `${Math.round(ageDays / 30)} mo`
  return `${ageDays}d`
}

/** The page's tappable needs-updating banner: how many need it, which Account a tap opens, and what it says. */
export type StaleBanner = { count: number; accountId: string; label: string }

export function staleBanner(accounts: Account[], balances: Balance[], today: string): StaleBanner | null {
  // No Balance yet sorts as '' (before every date), then the oldest Balance, then Kind, then name.
  const stale = needingUpdate(accounts, balances, today).sort(
    (a, b) =>
      (a.latest?.date ?? '').localeCompare(b.latest?.date ?? '') ||
      KINDS.indexOf(a.account.kind) - KINDS.indexOf(b.account.kind) ||
      byAccountName(a.account, b.account),
  )
  if (!stale.length) return null
  const [{ account, latest }] = stale
  const name = account.name.trim()
  const label =
    stale.length > 1
      ? accountsNeedUpdating(stale.length)
      : !latest
        ? `${name} has no balance yet`
        : `${name} out of date (${staleAge(dayDiff(fromISODate(latest.date), fromISODate(today)))})`
  return { count: stale.length, accountId: account.id, label }
}

/** The page's Closed list: the Accounts Closed by today, most recently closed first, then by name. */
export const closedAccounts = (accounts: Account[], today: string) =>
  accounts.filter((a) => isClosed(a, today)).sort((a, b) => b.closedOn!.localeCompare(a.closedOn!) || byAccountName(a, b))

/** A Closed Account's line: "Closed Sep 15" (with the year when it isn't this year). */
export const closedLine = (account: Pick<Account, 'closedOn'>, today: string) => (account.closedOn ? `Closed ${shortDay(account.closedOn, today)}` : '')

/**
 * What the delete confirmation says: how many Balances (and days of Holdings) go with the Account, and that the chart
 * changes. `holdings` null = not known (still loading, or they couldn't be loaded): no number is given for them then.
 */
export function deleteAccountMessage(account: Pick<Account, 'name'>, balances: number, holdings: number | null = 0): string {
  const name = account.name.trim()
  if (balances === 0) return `${name} will be deleted. It has no balances, so your Net worth chart won’t change. This can’t be undone.`
  const what = balances === 1 ? '1 balance' : `${balances} balances`
  const days = holdings === null ? `any Holdings kept with ${balances === 1 ? 'it' : 'them'}` : holdings === 1 ? '1 day of Holdings' : `${holdings} days of Holdings`
  return `${holdings !== 0 ? `${name}, its ${what} and ${days}` : `${name} and its ${what}`} will be deleted. Your Net worth chart will change on every day ${balances === 1 ? 'it' : 'they'} counted. This can’t be undone.`
}

/** The monthly reminder's title; an open task with this title (ignoring case) means the reminder is set up. */
export const REMINDER_TITLE = 'Update net worth'

// "Not now" on the monthly reminder, kept on this device (and kept at sign-out, like the theme).
const reminderOff = deviceFlag('cc-networth-reminder-off')
/** Whether the monthly reminder was turned down (Not now) on this device; no when the browser won't say. */
export const readReminderOff = (store?: () => FlagStore) => reminderOff.read(store)
/** Remembers Not now; if the browser won't store it, it lasts until the page is opened again. */
export const saveReminderOff = (store?: () => FlagStore) => reminderOff.save(true, store)

/**
 * Whether the page offers "Remind me monthly": while there are open Accounts, no open task is titled
 * "Update net worth" (a waiting one is still open), and it wasn't turned down (Not now) on this device.
 */
export function offersReminder(accounts: Account[], tasks: Pick<Task, 'title' | 'done'>[], dismissed: boolean): boolean {
  if (dismissed || !accounts.some(isOpen)) return false
  return !tasks.some((t) => !t.done && sameName(t.title, REMINDER_TITLE))
}

/** The reminder: an ordinary task due the 1st of next month, repeating monthly on the 1st from its due date. */
export function reminderTask(today: string): NewTask {
  const d = fromISODate(today)
  return { title: REMINDER_TITLE, due: toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 1)), repeat: 'FREQ=MONTHLY;BYMONTHDAY=1', repeatFrom: 'due' }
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
