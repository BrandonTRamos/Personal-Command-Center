import type { Account, AccountKind, Balance, FidelityLink, HoldingsRecord } from '../data/types'
import { shortDay, isISODate } from './dates'
import type { FidelityAccount, FidelityFile } from './fidelityFile'
import type { UploadOutcome } from './fidelitySave'
import { shownMoney } from './hideAmounts'
import { holdingLine, type HoldingLine } from './holdings'
import {
  balanceOn,
  byAccountName,
  checkAccount,
  FIDELITY_FILE,
  formatMoney,
  isClosed,
  isOpen,
  kindLabel,
  recordBalance,
  sameName,
  swings,
} from './netWorth'

export const LINKABLE_KINDS: readonly AccountKind[] = ['retirement', 'investments', 'cash']
export const NEW_ACCOUNT_HELD_AT = 'Fidelity'

export const guessKind = (name: string): AccountKind =>
  /401|403|ira|roth|hsa/i.test(name) ? 'retirement' : /cash/i.test(name) ? 'cash' : 'investments'

export const linkedAccount = (link: FidelityLink | undefined, accounts: Account[]): Account | undefined =>
  link?.accountId ? accounts.find((a) => a.id === link.accountId) : undefined

export type UploadContext = { accounts: Account[]; balances: Balance[]; links: FidelityLink[]; today: string }
export type PlannedRow = { fidelity: FidelityAccount & { total: number }; linked: Account | null }
export type SkippedRow = { fidelity: FidelityAccount; reason: string }
export type UploadPlan = {
  day: string
  rows: PlannedRow[]
  skipped: SkippedRow[]
  notInFile: Account[]
  ignored: FidelityAccount[]
  file: Pick<FidelityAccount, 'number' | 'name'>[]
}

export function checkUploadDay(
  day: string | null | undefined,
  today: string,
): { ok: true; day: string } | { ok: false; error: string } {
  if (!day || !isISODate(day)) return { ok: false, error: 'Pick the day this file was downloaded.' }
  if (day > today)
    return {
      ok: false,
      error: `This file is for ${shortDay(day, today)}, after today. Balances can’t be recorded for a future day.`,
    }
  return { ok: true, day }
}

export function planUpload(file: FidelityFile, day: string, context: UploadContext): UploadPlan {
  const { accounts, links } = context
  const rows: PlannedRow[] = [],
    skipped: SkippedRow[] = [],
    ignored: FidelityAccount[] = []
  for (const fidelity of file.accounts) {
    const link = links.find((l) => l.id === fidelity.number)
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
      skipped.push({
        fidelity,
        reason: `${linked.name.trim()} was closed on ${shortDay(linked.closedOn!, context.today)}`,
      })
      continue
    }
    if (linked && !LINKABLE_KINDS.includes(linked.kind)) {
      skipped.push({
        fidelity,
        reason: `${linked.name.trim()} is a ${kindLabel(linked.kind)} account now. Change its Kind, or remove its Fidelity link, to record it from a file`,
      })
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

export type Choice =
  | { to: 'account'; accountId: string; checked: boolean }
  | { to: 'new'; name: string; kind: AccountKind; checked: boolean }
  | { to: 'ignore'; checked: false }
export type Destination = { to: 'account'; accountId: string } | { to: 'new' } | { to: 'ignore' }
export type Choices = Record<string, Choice>

const newChoice = (fidelity: FidelityAccount): Choice => ({
  to: 'new',
  name: fidelity.name,
  kind: guessKind(fidelity.name),
  checked: true,
})
const pickedId = (choice: Choice | undefined) => (choice?.to === 'account' ? choice.accountId : undefined)
const linkedIds = (context: UploadContext, except?: string) =>
  new Set(context.links.filter((l) => l.id !== except && !l.ignored && l.accountId).map((l) => l.accountId!))
const candidates = (context: UploadContext, number: string) => {
  const linked = linkedIds(context, number)
  return context.accounts
    .filter((a) => isOpen(a) && LINKABLE_KINDS.includes(a.kind) && !linked.has(a.id))
    .sort(byAccountName)
}

export function initialChoices(plan: UploadPlan, context: UploadContext, made: Choices = {}): Choices {
  const choices: Choices = {},
    taken = new Set<string>()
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
    const match = candidates(context, row.fidelity.number).find(
      (a) => !taken.has(a.id) && sameName(a.name, row.fidelity.name),
    )
    if (match) taken.add(match.id)
    choices[row.fidelity.number] = match
      ? { to: 'account', accountId: match.id, checked: true }
      : newChoice(row.fidelity)
  }
  return choices
}

export function offeredAccounts(choices: Choices, number: string, context: UploadContext): Account[] {
  const pickedElsewhere = new Set(
    Object.entries(choices).flatMap(([n, c]) => (n !== number && pickedId(c) ? [pickedId(c)!] : [])),
  )
  return candidates(context, number).filter((a) => !pickedElsewhere.has(a.id))
}

const rowOf = (plan: UploadPlan, number: string) => plan.rows.find((r) => r.fidelity.number === number)

export function choose(
  plan: UploadPlan,
  choices: Choices,
  number: string,
  destination: Destination,
  context: UploadContext,
): Choices {
  const row = rowOf(plan, number)
  if (!row || row.linked) return choices
  if (destination.to === 'account') {
    if (!offeredAccounts(choices, number, context).some((a) => a.id === destination.accountId)) return choices
    return { ...choices, [number]: { to: 'account', accountId: destination.accountId, checked: true } }
  }
  return { ...choices, [number]: destination.to === 'new' ? newChoice(row.fidelity) : { to: 'ignore', checked: false } }
}

export function toggle(choices: Choices, number: string, checked: boolean): Choices {
  const choice = choices[number]
  return !choice || choice.to === 'ignore' ? choices : { ...choices, [number]: { ...choice, checked } }
}

export function editNew(choices: Choices, number: string, change: { name?: string; kind?: AccountKind }): Choices {
  const choice = choices[number]
  if (choice?.to !== 'new' || (change.kind !== undefined && !LINKABLE_KINDS.includes(change.kind))) return choices
  return { ...choices, [number]: { ...choice, ...change } }
}

const newAccountFields = (choice: Extract<Choice, { to: 'new' }>, accounts: Account[]) =>
  checkAccount({ name: choice.name, kind: choice.kind, heldAt: NEW_ACCOUNT_HELD_AT }, { accounts })

export function reviewErrors(plan: UploadPlan, choices: Choices, context: UploadContext): Record<string, string> {
  const errors: Record<string, string> = {},
    earlier: string[] = []
  for (const row of plan.rows) {
    const { number } = row.fidelity,
      choice = choices[number]
    if (choice?.to !== 'new' || !choice.checked) continue
    const checked = newAccountFields(choice, context.accounts)
    const twin = checked.ok ? earlier.find((n) => sameName(n, checked.fields.name)) : undefined
    if (!checked.ok) errors[number] = checked.error
    else if (twin) errors[number] = `Another new account here is called ${twin}`
    else earlier.push(checked.fields.name)
  }
  return errors
}

export type RowView = {
  account: Account | undefined
  total: string
  change: string | null
  replaces: Balance | undefined
  replacesText: string | null
  largeChange: boolean
  error: string | null
}

export function rowView(
  plan: UploadPlan,
  choices: Choices,
  number: string,
  context: UploadContext,
  hidden = false,
): RowView {
  const row = rowOf(plan, number)!,
    total = row.fidelity.total,
    choice = choices[number]
  const accountId = pickedId(choice)
  const account = accountId ? context.accounts.find((a) => a.id === accountId) : undefined
  if (!account) {
    return {
      account: undefined,
      total: shownMoney(total, hidden),
      change: choice?.to === 'new' ? 'First balance' : null,
      replaces: undefined,
      replacesText: null,
      largeChange: false,
      error: reviewErrors(plan, choices, context)[number] ?? null,
    }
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
    largeChange: swings(total, base),
    error: null,
    replacesText: replaces
      ? `Replaces your ${shortDay(replaces.date, context.today)} balance of ${shownMoney(replaces.amount, hidden)}`
      : null,
  }
}

export const reviewHoldings = (fidelity: FidelityAccount, hidden = false): HoldingLine[] =>
  fidelity.holdings.map((h) => holdingLine(h, fidelity.total ?? 0, hidden))

export type UploadWrite = {
  number: string
  account?: Account
  createAccount?: true
  link?: { link: FidelityLink; exists: boolean }
  holdings?: { record: HoldingsRecord; exists: boolean }
  balance?: { balance: Balance; replaces: Balance | undefined }
}

export function uploadWrites(
  plan: UploadPlan,
  choices: Choices,
  context: UploadContext,
  newId: () => string = () => crypto.randomUUID(),
): UploadWrite[] {
  const writes: UploadWrite[] = [],
    errors = reviewErrors(plan, choices, context)
  for (const row of plan.rows) {
    const { number, name, total } = row.fidelity,
      choice = choices[number]
    if (!choice || errors[number]) continue
    const existing = context.links.find((l) => l.id === number)
    if (choice.to === 'ignore') {
      writes.push({ number, link: { link: { id: number, ignored: true, name }, exists: !!existing } })
      continue
    }
    let account: Account | undefined,
      accounts = context.accounts
    if (choice.to === 'new') {
      if (!choice.checked) continue
      const checked = newAccountFields(choice, accounts)
      if (!checked.ok) continue
      account = { id: newId(), ...checked.fields }
      accounts = [...accounts, account]
    } else account = accounts.find((a) => a.id === choice.accountId)
    if (!account) continue
    const link: FidelityLink = { id: number, accountId: account.id, name }
    const changed = !existing || existing.accountId !== account.id || existing.ignored || existing.name !== name
    const write: UploadWrite = {
      number,
      account,
      ...(choice.to === 'new' ? { createAccount: true as const } : {}),
      ...(changed ? { link: { link, exists: !!existing } } : {}),
    }
    if (choice.checked) {
      // confirm: no swing check for a file; the review marks a large change instead.
      const recorded = recordBalance(
        { accountId: account.id, amount: total, date: plan.day, confirm: true },
        { ...context, accounts, by: FIDELITY_FILE },
      )
      if (recorded.ok) {
        const { balance, replaces } = recorded
        write.holdings = {
          record: {
            id: balance.id,
            accountId: account.id,
            date: balance.date,
            total: balance.amount,
            holdings: row.fidelity.holdings,
          },
          exists: replaces?.source === FIDELITY_FILE,
        }
        write.balance = { balance, replaces }
      }
    }
    if (write.link || write.balance) writes.push(write)
  }
  const written = new Set(writes.flatMap((w) => (w.link ? [w.number] : [])))
  for (const { number, name } of plan.file) {
    const existing = context.links.find((l) => l.id === number)
    if (!existing || written.has(number) || existing.name === name) continue
    writes.push({
      number,
      link: {
        link: {
          id: number,
          ...(existing.accountId ? { accountId: existing.accountId } : {}),
          ...(existing.ignored ? { ignored: true } : {}),
          name,
        },
        exists: true,
      },
    })
  }
  return writes
}

export function savedMessage(outcome: UploadOutcome, day: string, today: string): string | null {
  const { recorded, failed } = outcome
  if (recorded)
    return `Updated ${recorded} ${recorded === 1 ? 'account' : 'accounts'} from Fidelity · ${shortDay(day, today)}`
  return failed.length ? null : 'Remembered your choices · no balances recorded'
}
