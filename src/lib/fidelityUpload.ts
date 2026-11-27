// Planning an upload of Fidelity's positions file: the read file, the Accounts, Balances, links and today in; the
// review's rows, marks and lists out. Then the review's choices in; the links and Balances to write out. No DOM or AWS
// imports. Spec: .scratch/fidelity-positions-upload/spec.md (Links, The review, Who recorded it).
//
// A Fidelity account goes to an Account Brandon already has, a New account (made on Save) or Ignore (issues 01, 02).
// Each checked row also writes that day's Holdings record (issue 04, src/lib/holdings.ts) before its Balance.
import type { Account, AccountKind, Balance, FidelityLink, HoldingsRecord } from '../data/types'
import { fromISODate, isISODate } from './dates'
import type { FidelityAccount, FidelityFile } from './fidelityFile'
import type { UploadOutcome } from './fidelitySave'
import { shownMoney } from './hideAmounts'
import { holdingLine, type HoldingLine } from './holdings'
import { balanceOn, byAccountName, checkAccount, FIDELITY_FILE, formatMoney, isClosed, isOpen, kindLabel, recordBalance, sameName, swings } from './netWorth'

/** The Kinds a Fidelity account can go to. */
export const LINKABLE_KINDS: readonly AccountKind[] = ['retirement', 'investments', 'cash']

/** A new Account's Kind from Fidelity's name: Retirement for 401, 403, IRA, Roth or HSA; Cash for Cash; else Investments. */
export function guessKind(name: string): AccountKind {
  if (/401|403|ira|roth|hsa/i.test(name)) return 'retirement'
  if (/cash/i.test(name)) return 'cash'
  return 'investments'
}

/** Where a new Account from the review is held. */
export const NEW_ACCOUNT_HELD_AT = 'Fidelity'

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
  /** Fidelity accounts whose link is ignored: left out of the rows and listed at the bottom of the review. */
  ignored: FidelityAccount[]
  /** Every Fidelity account in the file, in its order (each linked one's name is refreshed on Save). */
  file: Pick<FidelityAccount, 'number' | 'name'>[]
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
    // Linked while it was Retirement, Investments or Cash, then moved to Property or Debt: a file can't record it now.
    if (linked && !LINKABLE_KINDS.includes(linked.kind)) {
      skipped.push({ fidelity, reason: `${linked.name.trim()} is a ${kindLabel(linked.kind)} account now. Change its Kind, or remove its Fidelity link, to record it from a file` })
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
  return { day, rows, skipped, notInFile, ignored, file: file.accounts.map(({ number, name }) => ({ number, name })) }
}

/**
 * Where one row goes and whether it's saved this time: an existing Account, a new Account (made on Save, with the name
 * and Kind as edited on the row) or Ignore (left out of this and every later upload; never checked).
 */
export type Choice =
  | { to: 'account'; accountId: string; checked: boolean }
  | { to: 'new'; name: string; kind: AccountKind; checked: boolean }
  | { to: 'ignore'; checked: false }
/** What `choose` picks: a new Account is pre-filled from Fidelity's name. */
export type Destination = { to: 'account'; accountId: string } | { to: 'new' } | { to: 'ignore' }
/** The review's choices, by Fidelity account number. */
export type Choices = Record<string, Choice>

/** A new Account for a Fidelity account: Fidelity's name and a Kind guessed from it, checked. */
const newChoice = (fidelity: FidelityAccount): Choice => ({ to: 'new', name: fidelity.name, kind: guessKind(fidelity.name), checked: true })

const pickedId = (choice: Choice | undefined) => (choice?.to === 'account' ? choice.accountId : undefined)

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
 * Where each row starts, checked: a linked one on its Account; an unlinked one on an offered Account whose name matches
 * Fidelity's ignoring case, else on New account. An Account matched by an earlier row isn't used twice. With the
 * review's choices so far (`made`), those rows keep theirs and only rows new to the review (an ignored Fidelity account
 * brought back, issue 03) get a start, never on an Account picked on another row.
 */
export function initialChoices(plan: UploadPlan, context: UploadContext, made: Choices = {}): Choices {
  const choices: Choices = {}
  const taken = new Set<string>()
  for (const row of plan.rows) if (row.linked) taken.add(row.linked.id)
  for (const row of plan.rows) {
    const kept = made[row.fidelity.number]
    if (kept) {
      choices[row.fidelity.number] = kept
      if (pickedId(kept)) taken.add(pickedId(kept)!)
    }
  }
  for (const row of plan.rows) {
    if (choices[row.fidelity.number]) continue
    if (row.linked) {
      choices[row.fidelity.number] = { to: 'account', accountId: row.linked.id, checked: true }
      continue
    }
    const match = candidates(context, row.fidelity.number).find((a) => !taken.has(a.id) && sameName(a.name, row.fidelity.name))
    if (match) taken.add(match.id)
    choices[row.fidelity.number] = match ? { to: 'account', accountId: match.id, checked: true } : newChoice(row.fidelity)
  }
  return choices
}

/** The Accounts an unlinked row can go to: open, Retirement, Investments or Cash, not linked and not picked on another row. */
export function offeredAccounts(choices: Choices, number: string, context: UploadContext): Account[] {
  const pickedElsewhere = new Set(Object.entries(choices).flatMap(([n, c]) => (n !== number && pickedId(c) ? [pickedId(c)!] : [])))
  return candidates(context, number).filter((a) => !pickedElsewhere.has(a.id))
}

const rowOf = (plan: UploadPlan, number: string) => plan.rows.find((r) => r.fidelity.number === number)

/**
 * Picks where an unlinked row goes: an Account or New account checks the row, Ignore unchecks it. The same choices come
 * back unchanged for a linked row (changing a link is the Account sheet's) or an Account that isn't offered to it.
 */
export function choose(plan: UploadPlan, choices: Choices, number: string, destination: Destination, context: UploadContext): Choices {
  const row = rowOf(plan, number)
  if (!row || row.linked) return choices
  if (destination.to === 'account') {
    if (!offeredAccounts(choices, number, context).some((a) => a.id === destination.accountId)) return choices
    return { ...choices, [number]: { to: 'account', accountId: destination.accountId, checked: true } }
  }
  return { ...choices, [number]: destination.to === 'new' ? newChoice(row.fidelity) : { to: 'ignore', checked: false } }
}

/** Checks or unchecks a row; an ignored one stays unchecked. */
export function toggle(choices: Choices, number: string, checked: boolean): Choices {
  const choice = choices[number]
  if (!choice || choice.to === 'ignore') return choices
  return { ...choices, [number]: { ...choice, checked } }
}

/** Changes a new Account's name or Kind on its row; a Kind that can't be linked, or a row not on New account, is unchanged. */
export function editNew(choices: Choices, number: string, change: { name?: string; kind?: AccountKind }): Choices {
  const choice = choices[number]
  if (choice?.to !== 'new') return choices
  if (change.kind !== undefined && !LINKABLE_KINDS.includes(change.kind)) return choices
  return { ...choices, [number]: { ...choice, ...change } }
}

/** A new Account's fields as Save writes them: held at Fidelity, its Kind's update rhythm. */
const newAccountFields = (choice: Extract<Choice, { to: 'new' }>, accounts: Account[]) =>
  checkAccount({ name: choice.name, kind: choice.kind, heldAt: NEW_ACCOUNT_HELD_AT }, { accounts })

/**
 * Why a row can't be saved as chosen, by Fidelity account number: a checked new Account whose name an open Account has
 * (the Account checks), or an earlier checked new row has. Save is held while there are any; unchecking the row clears it.
 */
export function reviewErrors(plan: UploadPlan, choices: Choices, context: UploadContext): Record<string, string> {
  const errors: Record<string, string> = {}
  const earlier: string[] = []
  for (const row of plan.rows) {
    const number = row.fidelity.number
    const choice = choices[number]
    if (choice?.to !== 'new' || !choice.checked) continue
    const checked = newAccountFields(choice, context.accounts)
    const twin = checked.ok ? earlier.find((n) => sameName(n, checked.fields.name)) : undefined
    if (!checked.ok) errors[number] = checked.error
    else if (twin) errors[number] = `Another new account here is called ${twin}`
    else earlier.push(checked.fields.name)
  }
  return errors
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
  /** Why it can't be saved as chosen (`reviewErrors`); Save is held until it's fixed or the row unchecked. */
  error: string | null
}

export function rowView(plan: UploadPlan, choices: Choices, number: string, context: UploadContext, hidden = false): RowView {
  const row = rowOf(plan, number)!
  const total = row.fidelity.total
  const choice = choices[number]
  const accountId = pickedId(choice)
  const account = accountId ? context.accounts.find((a) => a.id === accountId) : undefined
  if (!account) {
    // A new Account has no Balance yet; an ignored row records nothing.
    const change = choice?.to === 'new' ? 'First balance' : null
    const error = reviewErrors(plan, choices, context)[number] ?? null
    return { account: undefined, total: shownMoney(total, hidden), change, replaces: undefined, replacesText: null, largeChange: false, error }
  }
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
    error: null,
  }
}

/** A Fidelity account's Holdings for the review, in the file's order (the Account sheet lists them largest first). */
export const reviewHoldings = (fidelity: FidelityAccount, hidden = false): HoldingLine[] => fidelity.holdings.map((h) => holdingLine(h, fidelity.total ?? 0, hidden))

/**
 * What saving one row writes, in this order: its Account when it's new (`createAccount`), its link (when new or
 * changed), then, when the row is checked, its Holdings and its Balance. An ignored row writes only its link, with no Account.
 */
export type UploadWrite = {
  number: string
  /** The Account the row goes to; none for Ignore. */
  account?: Account
  /** The Account is new: saved first, and nothing else for the row is saved unless it is. */
  createAccount?: true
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
 * it). An unchecked row with an Account picked keeps its link and records nothing; an unchecked New account makes
 * nothing; Ignore is remembered either way. A row `reviewErrors` refuses writes nothing (Save is held anyway).
 * `newId` names new Accounts (random, so an Account id never carries a Fidelity account number).
 */
export function uploadWrites(plan: UploadPlan, choices: Choices, context: UploadContext, newId: () => string = () => crypto.randomUUID()): UploadWrite[] {
  const writes: UploadWrite[] = []
  const errors = reviewErrors(plan, choices, context)
  for (const row of plan.rows) {
    const { number, name, total } = row.fidelity
    const choice = choices[number]
    if (!choice || errors[number]) continue
    const existing = context.links.find((l) => l.id === number)
    if (choice.to === 'ignore') {
      writes.push({ number, link: { link: { id: number, ignored: true, name }, exists: !!existing } })
      continue
    }
    let account: Account | undefined
    let accounts = context.accounts
    if (choice.to === 'new') {
      if (!choice.checked) continue
      const checked = newAccountFields(choice, accounts)
      if (!checked.ok) continue
      account = { id: newId(), ...checked.fields }
      accounts = [...accounts, account]
    } else {
      account = accounts.find((a) => a.id === choice.accountId)
    }
    if (!account) continue
    const link: FidelityLink = { id: number, accountId: account.id, name }
    const changed = !existing || existing.accountId !== account.id || existing.ignored || existing.name !== name
    const write: UploadWrite = { number, account, ...(choice.to === 'new' ? { createAccount: true as const } : {}), ...(changed ? { link: { link, exists: !!existing } } : {}) }
    if (choice.checked) {
      // confirm: no swing check for a file; the review marks a large change instead.
      const recorded = recordBalance({ accountId: account.id, amount: total, date: plan.day, confirm: true }, { ...context, accounts, by: FIDELITY_FILE })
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
  // Fidelity's name is refreshed on every upload, for each account in the file with a link record (ignored, skipped,
  // unchecked or not saveable too): only the name changes, and only when it differs.
  const written = new Set(writes.flatMap((w) => (w.link ? [w.number] : [])))
  for (const { number, name } of plan.file) {
    const existing = context.links.find((l) => l.id === number)
    if (!existing || written.has(number) || existing.name === name) continue
    const link: FidelityLink = { id: number, ...(existing.accountId ? { accountId: existing.accountId } : {}), ...(existing.ignored ? { ignored: true } : {}), name }
    writes.push({ number, link: { link, exists: true } })
  }
  return writes
}

/**
 * What the page says once the writes have settled (`saveUpload`): "Updated 9 accounts from Fidelity · Nov 26", counting
 * only the Balances that saved. Null when something failed and nothing was recorded: the red message has said what.
 */
export function savedMessage(outcome: UploadOutcome, day: string, today: string): string | null {
  const { recorded, failed } = outcome
  if (recorded) return `Updated ${recorded} ${recorded === 1 ? 'account' : 'accounts'} from Fidelity · ${shortDay(day, today)}`
  return failed.length ? null : 'Remembered your choices · no balances recorded'
}
