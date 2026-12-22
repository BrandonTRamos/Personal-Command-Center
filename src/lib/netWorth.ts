import { byName } from './lists'
import type { Account, AccountKind, Balance, NewTask, Task, UpdateRhythm } from '../data/types'
import { shortDay, addDays, dayDiff, fromISODate, isISODate, monthsBefore, toISODate } from './dates'
import { deviceFlag, type FlagStore } from './deviceFlag'
import { messageLabel } from './messageLabel'

export const ACCOUNT_NAME_MAX = 100
export const ACCOUNT_HELD_AT_MAX = 100
export const KINDS: readonly AccountKind[] = ['retirement', 'investments', 'cash', 'property', 'debt']
const KIND_LABELS: Record<AccountKind, string> = {
  retirement: 'Retirement',
  investments: 'Investments',
  cash: 'Cash',
  property: 'Property',
  debt: 'Debt',
}
export const kindLabel = (kind: AccountKind) => KIND_LABELS[kind]
export const isKind = (value: unknown): value is AccountKind =>
  typeof value === 'string' && (KINDS as readonly string[]).includes(value)
export const isDebt = (kind: AccountKind) => kind === 'debt'

/** The Debt ratio, Debts as a share of Assets: "39%". Null unless there are both. */
export const debtRatioLabel = (assets: number, debts: number): string | null =>
  assets > 0 && debts > 0 ? `${Math.round((debts / assets) * 100)}%` : null

export const RHYTHMS: readonly UpdateRhythm[] = [1, 3, 6, 12]
const OUT_OF_DATE_AFTER_DAYS: Record<UpdateRhythm, number> = { 1: 35, 3: 100, 6: 190, 12: 380 }
export const isRhythm = (value: unknown): value is UpdateRhythm => (RHYTHMS as readonly unknown[]).includes(value)
export const defaultRhythm = (kind: AccountKind): UpdateRhythm => (kind === 'property' ? 6 : 1)
export const rhythmOf = (account: Pick<Account, 'kind' | 'updateEvery'>): UpdateRhythm =>
  account.updateEvery ?? defaultRhythm(account.kind)

export type AccountFields = Pick<Account, 'name' | 'kind' | 'heldAt' | 'updateEvery'>
export type AccountInput = { [K in keyof AccountFields]?: unknown }
const names: Record<keyof AccountFields, string> = {
  name: 'Name',
  kind: 'Kind',
  heldAt: 'Held at',
  updateEvery: 'Update every',
}
type AccountCheck = { ok: true; fields: AccountFields } | { ok: false; error: string; existingId?: string }

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
export const accountLabel = (account: Pick<Account, 'name'>) => messageLabel(account.name)

export function checkAccount(input: AccountInput, context: { accounts: Account[]; id?: string }): AccountCheck {
  const text: Partial<Record<'name' | 'heldAt', string>> = {}
  for (const [key, max] of [
    ['name', ACCOUNT_NAME_MAX],
    ['heldAt', ACCOUNT_HELD_AT_MAX],
  ] as const) {
    const raw = input[key]
    if (raw !== undefined && raw !== null && typeof raw !== 'string')
      return { ok: false, error: `${names[key]} must be a string` }
    const value = (raw ?? '').trim()
    if (value.length > max) return { ok: false, error: `${names[key]} must be at most ${max} characters` }
    if (value) text[key] = value
  }
  if (!text.name) return { ok: false, error: `${names.name} is required` }
  if (!isKind(input.kind))
    return {
      ok: false,
      error: `${names.kind} must be ${KINDS.map(kindLabel)
        .join(', ')
        .replace(/, (?=[^,]*$)/, ' or ')}`,
    }
  const { updateEvery } = input
  if (updateEvery !== undefined && !isRhythm(updateEvery))
    return { ok: false, error: `${names.updateEvery} must be 1, 3, 6 or 12 months` }
  // Names are unique among open Accounts only; Closed accounts may share a name.
  const editing = context.accounts.find((a) => a.id === context.id)
  const existing =
    editing && !isOpen(editing)
      ? undefined
      : context.accounts.find((a) => a.id !== context.id && isOpen(a) && sameName(a.name, text.name!))
  if (existing)
    return { ok: false, error: `You already have an account called ${existing.name.trim()}`, existingId: existing.id }
  return {
    ok: true,
    fields: {
      name: text.name,
      kind: input.kind,
      ...(text.heldAt ? { heldAt: text.heldAt } : {}),
      ...(updateEvery !== undefined ? { updateEvery } : {}),
    },
  }
}

export const accountChanged = (account: Account, fields: AccountFields): boolean =>
  fields.name !== account.name ||
  fields.kind !== account.kind ||
  (fields.heldAt ?? '') !== (account.heldAt ?? '') ||
  rhythmOf(fields) !== rhythmOf(account)

export function checkReopen(account: Account, accounts: Account[]): { ok: true } | { ok: false; error: string } {
  const clash = accounts.find((a) => a.id !== account.id && isOpen(a) && sameName(a.name, account.name))
  return clash
    ? {
        ok: false,
        error: `You already have an open account called ${clash.name.trim()}. Rename one of them before reopening this one.`,
      }
    : { ok: true }
}

export function checkClose(
  account: Account,
  date: unknown,
  context: { balances: Balance[]; today: string },
): { ok: true; closedOn: string } | { ok: false; error: string } {
  if (typeof date !== 'string' || !isISODate(date))
    return { ok: false, error: 'The closing date should be a real day, like 2026-11-01.' }
  if (date > context.today) return { ok: false, error: 'An account can’t be closed on a future day.' }
  const latest = context.balances
    .filter((b) => b.accountId === account.id && b.date >= date)
    .sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0))[0]
  if (latest)
    return {
      ok: false,
      error: `${account.name.trim()} has a balance on ${shortDay(latest.date, context.today)}. Close it after its last balance, or delete that balance first.`,
    }
  return { ok: true, closedOn: date }
}

export const BALANCE_MAX = 1_000_000_000
const AMOUNT_HINT = 'Enter the balance in dollars, like 268400 or $268,400.50.'
const NEGATIVE = 'The balance can’t be negative. For a Debt, enter what you owe.'
const CENTS = 'The balance can have at most two decimal places (cents).'

export function parseAmount(input: unknown): { ok: true; amount: number } | { ok: false; error: string } {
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
  return Math.abs(cents - amount * 100) > 1e-6 ? { ok: false, error: CENTS } : { ok: true, amount: cents / 100 }
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const withCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const formatMoney = (amount: number) => (Number.isInteger(amount) ? dollars : withCents).format(amount)
export const HIDDEN_AMOUNT = '••••'
export const balanceId = (accountId: string, date: string) => `${accountId}:${date}`

export type BalanceInput = { accountId: string; amount: unknown; date: unknown; confirm?: boolean }
export type BalanceContext = { accounts: Account[]; balances: Balance[]; today: string; by?: string }
export type BalanceRecord =
  { ok: true; balance: Balance; replaces: Balance | undefined } | { ok: false; error: string; needsConfirm?: true }
export const SWING_SHARE = 0.25
export const SWING_FLOOR = 1_000

function swingBase(accountId: string, balances: Balance[], date: string): Balance | undefined {
  const before = balanceOn(accountId, balances, date)
  if (before) return before
  let next: Balance | undefined
  for (const b of balances) if (b.accountId === accountId && b.date > date && (!next || b.date < next.date)) next = b
  return next
}

export function swings(amount: number, base: Balance | undefined): boolean {
  if (!base || base.amount === 0) return false
  const baseCents = Math.round(base.amount * 100)
  const diffCents = Math.abs(Math.round(amount * 100) - baseCents)
  return diffCents > SWING_FLOOR * 100 && diffCents > Math.abs(baseCents) * SWING_SHARE
}

export function recordBalance(input: BalanceInput, context: BalanceContext): BalanceRecord {
  const account = context.accounts.find((a) => a.id === input.accountId)
  if (!account) return { ok: false, error: 'That account isn’t in your list.' }
  const { date } = input
  if (typeof date !== 'string' || !isISODate(date))
    return { ok: false, error: 'The date should be a real day, like 2026-11-01.' }
  if (date > context.today) return { ok: false, error: 'A balance can’t be dated in the future.' }
  if (isClosed(account, date)) {
    return {
      ok: false,
      error: `${account.name.trim()} was closed on ${shortDay(account.closedOn!, context.today)}. A balance can only be recorded for a day before then.`,
    }
  }
  const amount = parseAmount(input.amount)
  if (!amount.ok) return amount
  // Refusal intentionally omits the existing figure so a recording-only agent cannot learn it.
  if (context.by && input.confirm !== true && swings(amount.amount, swingBase(account.id, context.balances, date))) {
    return {
      ok: false,
      needsConfirm: true,
      error: `That amount is more than ${SWING_SHARE * 100}% and more than ${formatMoney(SWING_FLOOR)} away from the balance ${account.name.trim()} already has around ${date}. Check it for a missing or extra digit. If it’s right, send the same call again with confirm: true.`,
    }
  }
  const id = balanceId(account.id, date)
  const balance: Balance = {
    id,
    accountId: account.id,
    date,
    amount: amount.amount,
    ...(context.by ? { source: context.by } : {}),
  }
  return { ok: true, balance, replaces: context.balances.find((b) => b.id === id) }
}

export const isClosed = (account: Pick<Account, 'closedOn'>, day: string) =>
  !!account.closedOn && day >= account.closedOn
export const isOpen = (account: Pick<Account, 'closedOn'>) => !account.closedOn

export function balanceOn(accountId: string, balances: Balance[], day: string): Balance | undefined {
  let latest: Balance | undefined
  for (const b of balances)
    if (b.accountId === accountId && b.date <= day && (!latest || b.date > latest.date)) latest = b
  return latest
}

export type AccountDelta = { amount: number; tone: 'good' | 'bad' | 'flat' }

export function accountMonthlyDelta(
  account: Pick<Account, 'id' | 'kind' | 'closedOn'>,
  balances: Balance[],
  today: string,
): AccountDelta | null {
  if (isClosed(account, today)) return null
  const latest = balanceOn(account.id, balances, today)
  const prior = balanceOn(account.id, balances, monthsBefore(today, 1))
  if (!latest || !prior || prior.id === latest.id) return null
  const amount = Math.round((latest.amount - prior.amount) * 100) / 100
  const better = isDebt(account.kind) ? amount < 0 : amount > 0
  return { amount, tone: amount === 0 ? 'flat' : better ? 'good' : 'bad' }
}

export function formatAccountDelta(delta: AccountDelta, hidden = false): string {
  if (hidden) return `${HIDDEN_AMOUNT} (1M)`
  if (delta.amount === 0) return '$0 (1M)'
  return `${delta.amount > 0 ? '+' : '-'}${formatMoney(Math.abs(delta.amount))} (1M)`
}

export type AccountRow = { account: Account; balance: Balance | undefined }
export type KindGroup = { kind: AccountKind; total: number; rows: AccountRow[] }
export type KindShare = { kind: AccountKind; total: number; share: number }
export type NetWorthDay = { netWorth: number; assets: number; debts: number; groups: KindGroup[]; shares: KindShare[] }

const sum = (amounts: number[]) => amounts.reduce((cents, a) => cents + Math.round(a * 100), 0) / 100
export const byAccountName = (a: Account, b: Account) => byName(a.name, b.name) || a.id.localeCompare(b.id)

export function netWorthOn(accounts: Account[], balances: Balance[], day: string): NetWorthDay {
  const latest = new Map<string, Balance>()
  for (const b of balances)
    if (b.date <= day && b.date > (latest.get(b.accountId)?.date ?? '')) latest.set(b.accountId, b)
  const groups: KindGroup[] = []
  for (const kind of KINDS) {
    const rows = accounts
      .filter((a) => a.kind === kind && !isClosed(a, day))
      .sort(byAccountName)
      .map((account) => ({ account, balance: latest.get(account.id) }))
    if (rows.length) groups.push({ kind, rows, total: sum(rows.map((r) => r.balance?.amount ?? 0)) })
  }
  const assets = sum(groups.filter((g) => !isDebt(g.kind)).map((g) => g.total))
  const debts = sum(groups.filter((g) => isDebt(g.kind)).map((g) => g.total))
  const shares = groups
    .filter((g) => !isDebt(g.kind) && g.total > 0)
    .map((g) => ({ kind: g.kind, total: g.total, share: g.total / assets }))
  return { netWorth: sum([assets, -debts]), assets, debts, groups, shares }
}

export function netWorthHistory(accounts: Account[], balances: Balance[], days: string[]) {
  const ordered = [...balances].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const latest = new Map<string, Balance>()
  let i = 0
  return [...days].sort().map((date) => {
    while (i < ordered.length && ordered[i].date <= date) {
      const b = ordered[i++]
      // Match balanceOn: first record wins if a day appears twice.
      if (latest.get(b.accountId)?.date !== b.date) latest.set(b.accountId, b)
    }
    let cents = 0
    for (const a of accounts) {
      if (isClosed(a, date)) continue
      const b = latest.get(a.id)
      if (!b) continue
      const c = Math.round(b.amount * 100)
      cents += isDebt(a.kind) ? -c : c
    }
    return { date, netWorth: cents / 100 }
  })
}

export function balanceDay(date: string, today: string): string {
  if (date === today) return 'today'
  if (date === toISODate(addDays(fromISODate(today), -1))) return 'yesterday'
  return shortDay(date, today)
}

// Reserved recorder name; agent-keys/keys.ts forbids creating an agent key with this name.
export const FIDELITY_FILE = 'Fidelity file'
export const isFidelityFileName = (name: string) => sameName(name.replace(/\s+/g, ' '), FIDELITY_FILE)

export function balanceUpdated(balance: Balance | undefined, today: string): string {
  if (!balance) return 'No balance yet'
  const by = !balance.source ? '' : balance.source === FIDELITY_FILE ? ` · ${FIDELITY_FILE}` : ` by ${balance.source}`
  return `Updated ${balanceDay(balance.date, today)}${by}`
}

export type Freshness = 'current' | 'out_of_date' | 'no_balance' | 'closed'

export function freshnessOf(account: Account, latest: Balance | undefined, today: string): Freshness {
  if (isClosed(account, today)) return 'closed'
  if (!latest) return 'no_balance'
  return dayDiff(fromISODate(latest.date), fromISODate(today)) > OUT_OF_DATE_AFTER_DAYS[rhythmOf(account)]
    ? 'out_of_date'
    : 'current'
}

export const freshness = (account: Account, balances: Balance[], today: string) =>
  freshnessOf(account, balanceOn(account.id, balances, today), today)

export function accountStatus(
  account: Account,
  balances: Balance[],
  today: string,
): { needsUpdate: boolean; text: string } {
  const latest = balanceOn(account.id, balances, today)
  const state = freshnessOf(account, latest, today)
  const updated = balanceUpdated(latest, today)
  return {
    needsUpdate: state === 'out_of_date' || state === 'no_balance',
    text: state === 'out_of_date' ? `Out of date · ${updated}` : updated,
  }
}

export function staleAge(ageDays: number): string {
  if (ageDays >= 365) return `${Math.round(ageDays / 365)} yr`
  return ageDays >= 45 ? `${Math.round(ageDays / 30)} mo` : `${ageDays}d`
}

export type StaleBanner = { count: number; accountId: string; label: string }

export function staleBanner(accounts: Account[], balances: Balance[], today: string): StaleBanner | null {
  const stale = accounts
    .map((account) => ({ account, latest: balanceOn(account.id, balances, today) }))
    .filter(({ account, latest }) => ['out_of_date', 'no_balance'].includes(freshnessOf(account, latest, today)))
    .sort(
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
      ? `${stale.length} accounts need updating`
      : !latest
        ? `${name} has no balance yet`
        : `${name} out of date (${staleAge(dayDiff(fromISODate(latest.date), fromISODate(today)))})`
  return { count: stale.length, accountId: account.id, label }
}

export const closedAccounts = (accounts: Account[], today: string) =>
  accounts
    .filter((a) => isClosed(a, today))
    .sort((a, b) => b.closedOn!.localeCompare(a.closedOn!) || byAccountName(a, b))
export const closedLine = (account: Pick<Account, 'closedOn'>, today: string) =>
  account.closedOn ? `Closed ${shortDay(account.closedOn, today)}` : ''

export function deleteAccountMessage(
  account: Pick<Account, 'name'>,
  balances: number,
  holdings: number | null = 0,
): string {
  const name = account.name.trim()
  if (balances === 0)
    return `${name} will be deleted. It has no balances, so your Net worth chart won’t change. This can’t be undone.`
  const what = balances === 1 ? '1 balance' : `${balances} balances`
  const days =
    holdings === null
      ? `any Holdings kept with ${balances === 1 ? 'it' : 'them'}`
      : holdings === 1
        ? '1 day of Holdings'
        : `${holdings} days of Holdings`
  return `${holdings !== 0 ? `${name}, its ${what} and ${days}` : `${name} and its ${what}`} will be deleted. Your Net worth chart will change on every day ${balances === 1 ? 'it' : 'they'} counted. This can’t be undone.`
}

export const REMINDER_TITLE = 'Update net worth'
const reminderOff = deviceFlag('cc-networth-reminder-off')
export const readReminderOff = (store?: () => FlagStore) => reminderOff.read(store)
export const saveReminderOff = (store?: () => FlagStore) => reminderOff.save(true, store)

export const offersReminder = (accounts: Account[], tasks: Pick<Task, 'title' | 'done'>[], dismissed: boolean) =>
  !dismissed && accounts.some(isOpen) && !tasks.some((t) => !t.done && sameName(t.title, REMINDER_TITLE))

export function reminderTask(today: string): NewTask {
  const d = fromISODate(today)
  return {
    title: REMINDER_TITLE,
    due: toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 1)),
    repeat: 'FREQ=MONTHLY;BYMONTHDAY=1',
    repeatFrom: 'due',
  }
}

export function kindChangeWarning(
  account: Pick<Account, 'name' | 'kind'>,
  kind: AccountKind,
  balances: number,
): string | null {
  if (kind === account.kind || balances === 0) return null
  const name = account.name.trim(),
    move = `from ${kindLabel(account.kind)} to ${kindLabel(kind)}`
  const what =
    balances === 1
      ? `${name}’s balance will move ${move}.`
      : `${balances === 2 ? 'Both' : `All ${balances}`} of ${name}’s balances will move ${move}, back to the first one.`
  if (isDebt(kind) === isDebt(account.kind)) return what
  return `${what} ${balances === 1 ? 'It’ll' : 'They’ll'} count as ${isDebt(kind) ? 'what you owe' : 'what you own'}, so your Net worth will change on every day since.`
}

export const balanceHistory = (accountId: string, balances: Balance[]) =>
  balances.filter((b) => b.accountId === accountId).sort((a, b) => b.date.localeCompare(a.date))
export const recordedBy = (balance: Balance) => balance.source ?? 'You'
export type BalanceCorrection =
  | { ok: true; balance: Balance; replaces: Balance | undefined; removes: Balance | undefined }
  | { ok: false; error: string }

export function correctBalance(
  old: Balance,
  input: { amount: unknown; date: unknown },
  context: Omit<BalanceContext, 'by'>,
): BalanceCorrection {
  const result = recordBalance({ accountId: old.accountId, ...input }, context)
  return result.ok ? { ...result, removes: result.balance.id === old.id ? undefined : old } : result
}
