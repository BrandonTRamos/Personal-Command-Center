import { indexById } from './lists'
import type { Balance, Holding, HoldingsRecord } from '../data/types'
import { HIDDEN_AMOUNT, shownMoney } from './hideAmounts'
import { balanceOn, FIDELITY_FILE, formatMoney } from './netWorth'
import { chartDay } from './netWorthChart'

const cents = (dollars: number) => Math.round(dollars * 100)
const matchesBalance = (record: HoldingsRecord, balance: Balance | undefined) =>
  !!balance && balance.source === FIDELITY_FILE && cents(balance.amount) === cents(record.total)

export const holdingsCount = (record: HoldingsRecord, balances: readonly Balance[]) =>
  matchesBalance(
    record,
    balances.find((b) => b.id === record.id),
  )

export function latestHoldings(
  accountId: string,
  records: readonly HoldingsRecord[],
  balances: readonly Balance[],
): HoldingsRecord | undefined {
  let latest: HoldingsRecord | undefined
  for (const r of records)
    if (r.accountId === accountId && (!latest || r.date > latest.date) && holdingsCount(r, balances)) latest = r
  return latest
}

export function newestHoldings(records: readonly HoldingsRecord[], balances: readonly Balance[]): HoldingsRecord[] {
  const byId = indexById(balances),
    newest = new Map<string, HoldingsRecord>()
  for (const r of records) {
    const seen = newest.get(r.accountId)
    if ((!seen || r.date > seen.date) && matchesBalance(r, byId.get(r.id))) newest.set(r.accountId, r)
  }
  return [...newest.values()]
}

export const holdingsFor = (
  balance: Pick<Balance, 'id'>,
  records: readonly HoldingsRecord[],
  balances: readonly Balance[],
) => records.find((r) => r.id === balance.id && holdingsCount(r, balances))

export type HoldingLine = {
  name: string
  symbol: string
  quantity: string | null
  value: string
  share: string | null
  gain: { text: string; loss: boolean } | null
}

const quantityFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 })
const percentFormat = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })
const signed = (centsValue: number) =>
  (centsValue > 0 ? '+' : centsValue < 0 ? '-' : '') + formatMoney(Math.abs(centsValue) / 100)

export const byValue = (holdings: readonly Holding[]) =>
  [...holdings].sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.name.localeCompare(b.name))
export const quantityText = (quantity: number | null, hidden = false) =>
  quantity === null ? null : hidden ? HIDDEN_AMOUNT : quantityFormat.format(quantity)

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

export const holdingLines = (record: HoldingsRecord, hidden = false) =>
  byValue(record.holdings).map((h) => holdingLine(h, record.total, hidden))
export type HoldingsSection = {
  record: HoldingsRecord
  heading: string
  updatedSince: string | null
  lines: HoldingLine[]
}

export function holdingsSection(
  accountId: string,
  records: readonly HoldingsRecord[],
  balances: readonly Balance[],
  today: string,
  hidden = false,
): HoldingsSection | null {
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

export const dropsHoldings = (old: Balance | undefined, next: Balance | undefined) =>
  !!old &&
  old.source === FIDELITY_FILE &&
  (!next || next.source !== FIDELITY_FILE || cents(next.amount) !== cents(old.amount))

export function replacesText(
  replaces: Balance,
  today: string,
  hidden: boolean,
  records: readonly HoldingsRecord[],
  balances: readonly Balance[],
): string {
  const what = `This replaces the ${chartDay(replaces.date, today)} balance of ${shownMoney(replaces.amount, hidden)}`
  return holdingsFor(replaces, records, balances)
    ? `${what} from the Fidelity file and removes its Holdings.`
    : `${what}.`
}

export const correctionWarning = (
  balance: Balance,
  records: readonly HoldingsRecord[],
  balances: readonly Balance[],
) =>
  holdingsFor(balance, records, balances)
    ? 'Changing this balance’s amount or day, or deleting it, removes its Holdings.'
    : null
