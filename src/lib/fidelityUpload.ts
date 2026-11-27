// Planning an upload of Fidelity's positions file: the read file, the Accounts, Balances, links and today in; the
// review's rows, marks and lists out. Then the review's choices in; the links and Balances to write out. No DOM or AWS
// imports. Spec: .scratch/fidelity-positions-upload/spec.md (Links, The review, Who recorded it).
//
// Issue 01 links Fidelity accounts to Accounts Brandon already has. Extension points: a New account choice and Ignore
// (issue 02) fit in `Choice` and `uploadWrites` (an Account to create before the link). Each checked row also writes that
// day's Holdings record (issue 04, src/lib/holdings.ts) before its Balance.
import type { Account, AccountKind, Balance, FidelityLink, HoldingsRecord } from '../data/types'
import { fromISODate, isISODate } from './dates'
import type { FidelityAccount, FidelityFile } from './fidelityFile'
import { shownMoney } from './hideAmounts'
import { balanceOn, byAccountName, FIDELITY_FILE, formatMoney, isClosed, isOpen, recordBalance, sameName, swings } from './netWorth'

/** The Kinds a Fidelity account can go to. */
export const LINKABLE_KINDS: readonly AccountKind[] = ['retirement', 'investments', 'cash']

/** The Account a link goes to; none when it's ignored or its Account has been deleted (that counts as no link). */
export const linkedAccount = (link: FidelityLink | undefined, accounts: Account[]): Account | undefined =>
  link?.accountId ? accounts.find((a) => a.id === link.accountId) : undefined

export type UploadContext = {
  accounts: Account[]
  balances: Balance[]
  links: FidelityLink[]
  /** Today in the app's timezone, `YYYY-MM-DD`. */
  today: string
}

/** A Fidelity account that can be saved: its Account when it's linked (null = Brandon picks one). */
export type PlannedRow = { fidelity: FidelityAccount & { total: number }; linked: Account | null }
/** A Fidelity account shown without a checkbox, and why. */
export type SkippedRow = { fidelity: FidelityAccount; reason: string }
export type UploadPlan = {
  /** The day the Balances are for. */
  day: string
  rows: PlannedRow[]
  skipped: SkippedRow[]
  /** Linked open Accounts the file doesn't mention; nothing about them changes. */
  notInFile: Account[]
  /** Fidelity accounts marked ignored (issue 02); left out of the save. */
  ignored: FidelityAccount[]
}

const fShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const fYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
/** "Nov 1", or "Nov 1, 2025" when it isn't this year. */
const shortDay = (date: string, today: string) => (date.slice(0, 4) === today.slice(0, 4) ? fShort : fYear).format(fromISODate(date))

/** The day the file's Balances are for: the file's own, or the one picked when it has none. Never after today. */
export function checkUploadDay(day: string | null | undefined, today: string): { ok: true; day: string } | { ok: false; error: string } {
  if (!day || !isISODate(day)) return { ok: false, error: 'Pick the day this file was downloaded.' }
  if (day > today) return { ok: false, error: `This file is for ${shortDay(day, today)}, after today. Balances can’t be recorded for a future day.` }
  return { ok: true, day }
}

/** The review for a file, before any choices: which Fidelity accounts can be saved, which are skipped and why. */
export function planUpload(file: FidelityFile, day: string, context: UploadContext): UploadPlan {
  const { accounts, links } = context
  const linkOf = (number: string) => links.find((l) => l.id === number)
  const rows: PlannedRow[] = []
  const skipped: SkippedRow[] = []
  const ignored: FidelityAccount[] = []
  for (const fidelity of file.accounts) {
    const link = linkOf(fidelity.number)
    if (link?.ignored) {
      ignored.push(fidelity)
      continue
    }
    if (fidelity.problem || fidelity.total === null) {
      skipped.push({ fidelity, reason: fidelity.problem ?? 'Couldn’t read a value in this account' })
      continue
    }
    const linked = linkedAccount(link, accounts) ?? null
    if (linked && isClosed(linked, day)) {
      skipped.push({ fidelity, reason: `${linked.name.trim()} was closed on ${shortDay(linked.closedOn!, context.today)}` })
      continue
    }
    rows.push({ fidelity: { ...fidelity, total: fidelity.total }, linked })
  }
  const inFile = new Set(file.accounts.map((a) => a.number))
  const notInFile = links
    .filter((l) => !inFile.has(l.id))
    .map((l) => linkedAccount(l, accounts))
    .filter((a): a is Account => !!a && isOpen(a))
    .sort(byAccountName)
  return { day, rows, skipped, notInFile, ignored }
}

/** Where one row goes and whether it's saved this time. A row with nowhere to go (null) is never checked. */
export type Choice = { accountId: string | null; checked: boolean }
/** The review's choices, by Fidelity account number. */
export type Choices = Record<string, Choice>

/** Accounts linked to a Fidelity account (other than `except`); a link to a deleted Account links nothing. */
function linkedIds(context: UploadContext, except?: string): Set<string> {
  return new Set(context.links.filter((l) => l.id !== except && !l.ignored && l.accountId).map((l) => l.accountId!))
}

/** Accounts a Fidelity account could go to before any are picked: open, a linkable Kind, not linked already. */
function candidates(context: UploadContext, number: string): Account[] {
  const linked = linkedIds(context, number)
  return context.accounts.filter((a) => isOpen(a) && LINKABLE_KINDS.includes(a.kind) && !linked.has(a.id)).sort(byAccountName)
}

/**
 * Where each row starts: a linked one checked on its Account; an unlinked one on an offered Account whose name matches
 * Fidelity's ignoring case (checked), else nowhere (unchecked). An Account matched by an earlier row isn't used twice.
 */
export function initialChoices(plan: UploadPlan, context: UploadContext): Choices {
  const choices: Choices = {}
  const taken = new Set<string>()
  for (const row of plan.rows) if (row.linked) taken.add(row.linked.id)
  for (const row of plan.rows) {
    if (row.linked) {
      choices[row.fidelity.number] = { accountId: row.linked.id, checked: true }
      continue
    }
    const match = candidates(context, row.fidelity.number).find((a) => !taken.has(a.id) && sameName(a.name, row.fidelity.name))
    if (match) taken.add(match.id)
    choices[row.fidelity.number] = { accountId: match?.id ?? null, checked: !!match }
  }
  return choices
}

/** The Accounts an unlinked row can go to: open, Retirement, Investments or Cash, not linked and not picked on another row. */
export function offeredAccounts(choices: Choices, number: string, context: UploadContext): Account[] {
  const pickedElsewhere = new Set(Object.entries(choices).flatMap(([n, c]) => (n !== number && c.accountId ? [c.accountId] : [])))
  return candidates(context, number).filter((a) => !pickedElsewhere.has(a.id))
}

const rowOf = (plan: UploadPlan, number: string) => plan.rows.find((r) => r.fidelity.number === number)

/**
 * Picks where an unlinked row goes (null = nowhere): picking an Account checks the row, nowhere unchecks it. The same
 * choices come back unchanged for a linked row or an Account that isn't offered to it.
 */
export function choose(plan: UploadPlan, choices: Choices, number: string, accountId: string | null, context: UploadContext): Choices {
  const row = rowOf(plan, number)
  if (!row || row.linked) return choices
  if (accountId !== null) {
    if (!offeredAccounts(choices, number, context).some((a) => a.id === accountId)) return choices
  }
  return { ...choices, [number]: { accountId, checked: accountId !== null } }
}

/** Checks or unchecks a row; one with nowhere to go stays unchecked. */
export function toggle(choices: Choices, number: string, checked: boolean): Choices {
  const choice = choices[number]
  if (!choice || (checked && !choice.accountId)) return choices
  return { ...choices, [number]: { ...choice, checked } }
}

/** What a row shows for its current choice. */
export type RowView = {
  account: Account | undefined
  /** The new Balance ("$12,327.05", or dots while amounts are hidden). */
  total: string
  /** "+$1,240 since Nov 1", "-$72.95 since Nov 1", "No change" or "First balance"; null with nowhere to go. */
  change: string | null
  /** The Balance already recorded for the file's day, which saving replaces. */
  replaces: Balance | undefined
  replacesText: string | null
  /** More than 25% and more than $1,000 from the Balance in force that day: a mark only, never a refusal. */
  largeChange: boolean
}

export function rowView(plan: UploadPlan, choices: Choices, number: string, context: UploadContext, hidden = false): RowView {
  const row = rowOf(plan, number)!
  const total = row.fidelity.total
  const accountId = choices[number]?.accountId
  const account = accountId ? context.accounts.find((a) => a.id === accountId) : undefined
  if (!account) return { account: undefined, total: shownMoney(total, hidden), change: null, replaces: undefined, replacesText: null, largeChange: false }
  const base = balanceOn(account.id, context.balances, plan.day)
  const replaces = context.balances.find((b) => b.accountId === account.id && b.date === plan.day)
  const diffCents = base ? Math.round(total * 100) - Math.round(base.amount * 100) : 0
  const change = !base
    ? 'First balance'
    : diffCents === 0
      ? 'No change'
      : `${diffCents > 0 ? '+' : '-'}${hidden ? shownMoney(0, true) : formatMoney(Math.abs(diffCents) / 100)} since ${shortDay(base.date, context.today)}`
  return {
    account,
    total: shownMoney(total, hidden),
    change,
    replaces,
    replacesText: replaces ? `Replaces your ${shortDay(replaces.date, context.today)} balance of ${shownMoney(replaces.amount, hidden)}` : null,
    largeChange: swings(total, base),
  }
}

const quantityFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 })

/** One Holding as a review row lists it; quantities and values are dots while amounts are hidden. */
export type HoldingLine = { name: string; symbol: string; quantity: string | null; value: string }

/** A Fidelity account's Holdings for the review, in the file's order (stored and sorted Holdings are issue 04). */
export function reviewHoldings(fidelity: FidelityAccount, hidden = false): HoldingLine[] {
  return fidelity.holdings.map((h) => ({
    name: h.name,
    symbol: h.symbol,
    quantity: h.quantity === null ? null : hidden ? shownMoney(0, true) : quantityFormat.format(h.quantity),
    value: h.value === null ? '—' : shownMoney(h.value, hidden),
  }))
}

/** What saving one row writes: its link (when new or changed), then, when the row is checked, its Holdings and its Balance. */
export type UploadWrite = {
  number: string
  account: Account
  /** `exists`: a link record with this number is there already (to update rather than create). */
  link?: { link: FidelityLink; exists: boolean }
  /**
   * That day's Holdings for the Account, written before its Balance (id = the Balance's). `exists`: the Balance it
   * replaces came from a file, so a record is probably there to update (the other write is tried if not).
   */
  holdings?: { record: HoldingsRecord; exists: boolean }
  balance?: { balance: Balance; replaces: Balance | undefined }
}

/**
 * The writes for the review's choices, in its order. A checked row records the file's total for its day through the
 * app's recording rule, by "Fidelity file" and without the swing check (the review's Large change mark stands in for
 * it). An unchecked row with an Account picked keeps its link and records nothing.
 */
export function uploadWrites(plan: UploadPlan, choices: Choices, context: UploadContext): UploadWrite[] {
  const writes: UploadWrite[] = []
  for (const row of plan.rows) {
    const { number, name, total } = row.fidelity
    const choice = choices[number]
    const account = choice?.accountId ? context.accounts.find((a) => a.id === choice.accountId) : undefined
    if (!account) continue
    const existing = context.links.find((l) => l.id === number)
    const link: FidelityLink = { id: number, accountId: account.id, name }
    const changed = !existing || existing.accountId !== account.id || existing.ignored || existing.name !== name
    const write: UploadWrite = { number, account, ...(changed ? { link: { link, exists: !!existing } } : {}) }
    if (choice.checked) {
      // confirm: no swing check for a file; the review marks a large change instead.
      const recorded = recordBalance({ accountId: account.id, amount: total, date: plan.day, confirm: true }, { ...context, by: FIDELITY_FILE })
      if (recorded.ok) {
        const { balance, replaces } = recorded
        // No Fidelity account number goes in: the record is the Account's, keyed by its Balance.
        const record: HoldingsRecord = { id: balance.id, accountId: account.id, date: balance.date, total: balance.amount, holdings: row.fidelity.holdings }
        write.holdings = { record, exists: replaces?.source === FIDELITY_FILE }
        write.balance = { balance, replaces }
      }
    }
    if (write.link || write.balance) writes.push(write)
  }
  return writes
}

/** What the page says once saved: "Updated 9 accounts from Fidelity · Nov 26". */
export function savedMessage(writes: UploadWrite[], day: string, today: string): string {
  const count = writes.filter((w) => w.balance).length
  return `Updated ${count} ${count === 1 ? 'account' : 'accounts'} from Fidelity · ${shortDay(day, today)}`
}
