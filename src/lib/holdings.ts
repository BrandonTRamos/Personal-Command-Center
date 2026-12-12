// Holdings: what an Account held on a day a Fidelity file was uploaded, kept beside that day's Balance. Whether a record
// counts, the Account sheet's list and the warnings before a change removes them. No DOM or AWS imports; shared by the
// app and the agent tools. Spec: .scratch/fidelity-positions-upload/spec.md (Holdings); docs/adr/0003.
import { indexById } from './lists'
import type { Balance, Holding, HoldingsRecord } from '../data/types'
import { HIDDEN_AMOUNT, shownMoney } from './hideAmounts'
import { balanceOn, FIDELITY_FILE, formatMoney } from './netWorth'
import { chartDay } from './netWorthChart'

const cents = (dollars: number) => Math.round(dollars * 100)

/**
 * The rule that ties Holdings to their Balance: a record counts only when a Balance with its id exists, was recorded by
 * "Fidelity file", and its amount equals the record's total in whole cents. One that doesn't is treated as absent
 * everywhere, so a Balance corrected, typed over, recorded over by an agent or deleted loses its Holdings at once.
 */
export function holdingsCount(record: HoldingsRecord, balances: readonly Balance[]): boolean {
  return matchesBalance(record, balances.find((b) => b.id === record.id))
}

function matchesBalance(record: HoldingsRecord, balance: Balance | undefined): boolean {
  return !!balance && balance.source === FIDELITY_FILE && cents(balance.amount) === cents(record.total)
}

/** An Account's newest Holdings that still count, or undefined when it has none. */
export function latestHoldings(accountId: string, records: readonly HoldingsRecord[], balances: readonly Balance[]): HoldingsRecord | undefined {
  let latest: HoldingsRecord | undefined
  for (const r of records) if (r.accountId === accountId && (!latest || r.date > latest.date) && holdingsCount(r, balances)) latest = r
  return latest
}

/** Each Account's newest Holdings that still count, one per Account (in the order first seen). */
export function newestHoldings(records: readonly HoldingsRecord[], balances: readonly Balance[]): HoldingsRecord[] {
  const byId = indexById(balances)
  const newest = new Map<string, HoldingsRecord>()
  for (const r of records) {
    const seen = newest.get(r.accountId)
    if ((!seen || r.date > seen.date) && matchesBalance(r, byId.get(r.id))) newest.set(r.accountId, r)
  }
  return [...newest.values()]
}

/** The Holdings recorded with a Balance, while they still count. */
export const holdingsFor = (balance: Pick<Balance, 'id'>, records: readonly HoldingsRecord[], balances: readonly Balance[]): HoldingsRecord | undefined =>
  records.find((r) => r.id === balance.id && holdingsCount(r, balances))

/** One Holding as the Account sheet and the Fidelity review list it. Quantities, values and gains are dots while amounts are hidden. */
export type HoldingLine = {
  name: string
  symbol: string
  /** Null when Fidelity gave none (cash, pending activity). */
  quantity: string | null
  value: string
  /** Its share of the Account ("62%"); null when the Account adds up to zero or less. */
  share: string | null
  /** Total gain or loss (value minus cost basis), only when the cost basis is known and above zero. Never a loss while hidden. */
  gain: { text: string; loss: boolean } | null
}

const quantityFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 })
const percentFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

/** A signed dollar change: "+$148.50", "-$187.40", "$0". */
const signed = (centsValue: number) => (centsValue > 0 ? '+' : centsValue < 0 ? '-' : '') + formatMoney(Math.abs(centsValue) / 100)

/** A day's Holdings largest value first (unreadable last), then by name: the Account sheet's order and the agent tool's. */
export const byValue = (holdings: readonly Holding[]): Holding[] =>
  [...holdings].sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.name.localeCompare(b.name))

/** A quantity as listed ("1,210.334"), dots while amounts are hidden; null when Fidelity gave none. */
export const quantityText = (quantity: number | null, hidden = false): string | null =>
  quantity === null ? null : hidden ? HIDDEN_AMOUNT : quantityFormat.format(quantity)

/** One Holding as listed, its share and gain against `total` (the Account's, in dollars). */
export function holdingLine(h: Holding, total: number, hidden = false): HoldingLine {
  const totalCents = cents(total)
  const gain = h.value !== null && h.costBasis !== null && h.costBasis > 0 ? cents(h.value) - cents(h.costBasis) : null
  return {
    name: h.name,
    symbol: h.symbol,
    quantity: quantityText(h.quantity, hidden),
    value: h.value === null ? '—' : shownMoney(h.value, hidden),
    share: h.value === null || totalCents <= 0 ? null : percentFormat.format(cents(h.value) / totalCents),
    gain: gain === null ? null : hidden ? { text: HIDDEN_AMOUNT, loss: false } : { text: signed(gain), loss: gain < 0 },
  }
}

/** A day's Holdings as the Account sheet lists them, in `byValue` order. */
export const holdingLines = (record: HoldingsRecord, hidden = false): HoldingLine[] => byValue(record.holdings).map((h) => holdingLine(h, record.total, hidden))

export type HoldingsSection = {
  record: HoldingsRecord
  /** "Holdings · Nov 26". */
  heading: string
  /** Said when the Account's latest Balance is newer than these Holdings. */
  updatedSince: string | null
  lines: HoldingLine[]
}

/**
 * The Account sheet's Holdings: from the Account's newest Balance that has Holdings, headed with their day, and saying
 * so when a newer Balance has been recorded since. Null for an Account with none (no section).
 */
export function holdingsSection(accountId: string, records: readonly HoldingsRecord[], balances: readonly Balance[], today: string, hidden = false): HoldingsSection | null {
  const record = latestHoldings(accountId, records, balances)
  if (!record) return null
  const current = balanceOn(accountId, [...balances], today)
  return {
    record,
    heading: `Holdings · ${chartDay(record.date, today)}`,
    updatedSince: current && current.date > record.date ? 'Balance updated since' : null,
    lines: holdingLines(record, hidden),
  }
}

/**
 * Whether writing `next` over `old` (same id; undefined = deleted) removes the Holdings kept with `old`: they go unless
 * the new Balance is the file's again for the same amount. The record is then deleted as tidying; the rule above has
 * already stopped it counting, so that delete failing changes nothing shown.
 */
export function dropsHoldings(old: Balance | undefined, next: Balance | undefined): boolean {
  if (!old || old.source !== FIDELITY_FILE) return false
  return !next || next.source !== FIDELITY_FILE || cents(next.amount) !== cents(old.amount)
}

/**
 * The hint under a Balance being typed on a day that has one: "This replaces the Nov 26 balance of $X." and, when that
 * Balance has Holdings, that it's the file's and they go with it.
 */
export function replacesText(replaces: Balance, today: string, hidden: boolean, records: readonly HoldingsRecord[], balances: readonly Balance[]): string {
  const what = `This replaces the ${chartDay(replaces.date, today)} balance of ${shownMoney(replaces.amount, hidden)}`
  return holdingsFor(replaces, records, balances) ? `${what} from the Fidelity file and removes its Holdings.` : `${what}.`
}

/** What a Balance history entry with Holdings says when opened, before it's corrected or deleted. Null without Holdings. */
export const correctionWarning = (balance: Balance, records: readonly HoldingsRecord[], balances: readonly Balance[]): string | null =>
  holdingsFor(balance, records, balances) ? 'Changing this balance’s amount or day, or deleting it, removes its Holdings.' : null
