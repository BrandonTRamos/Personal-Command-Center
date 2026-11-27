// Reading Fidelity's positions file (the Positions page's download) on the device. Text in; the day it was downloaded
// and each Fidelity account with its Holdings and total out, or a refusal. No DOM or AWS imports, and nothing here is
// stored or logged: the file lists every account Brandon has at Fidelity. Spec: .scratch/fidelity-positions-upload/spec.md
// (The file). Terms (Holding, Balance) are in GLOSSARY.md.
import { isISODate } from './dates'
import { BALANCE_MAX, formatMoney } from './netWorth'

/** One row of the file: a fund, stock, coin, cash or pending activity in a Fidelity account. Missing values are null. */
export type FidelityHolding = {
  /** Fidelity's description ("FIDELITY 500 INDEX FUND"), or "Pending activity". */
  name: string
  /** Without Fidelity's trailing `*` marks (SPAXX** → SPAXX); '' when the row has none. */
  symbol: string
  quantity: number | null
  price: number | null
  /** Dollars; may be negative for a single Holding (pending activity, a debit balance). Null when unreadable. */
  value: number | null
  costBasis: number | null
}

/** Why a Fidelity account is shown as skipped in the review instead of being saved. */
export type FidelityProblem = 'Couldn’t read a value in this account' | 'Comes out negative' | `Over the ${string} limit for a balance`

/** The rows sharing one Fidelity account number. */
export type FidelityAccount = {
  /** Fidelity's account number, in full. Never shown unmasked (`maskNumber`), searched, logged or given to an agent. */
  number: string
  /** Fidelity's name for it, as in the file ("ROTH IRA", "RHRP®"). */
  name: string
  holdings: FidelityHolding[]
  /** Its rows' values added in whole cents; null when one couldn't be read. */
  total: number | null
  /** Set when the account can't be saved (the others still can). */
  problem?: FidelityProblem
}

export type FidelityFile = {
  ok: true
  /** The day it was downloaded (`YYYY-MM-DD`): from the "Date downloaded" line, else the file name; null = ask. */
  day: string | null
  accounts: FidelityAccount[]
}

export type FidelityRead = FidelityFile | { ok: false; error: string }

export const NOT_A_POSITIONS_FILE = 'This isn’t a Fidelity positions file, or Fidelity may have changed its layout. Nothing was saved.'
const NO_ACCOUNTS = 'This Fidelity file has no accounts in it. Nothing was saved.'

/** The columns a positions file must have, found by name (any order, any case; others ignored). */
const COLUMNS = {
  number: 'account number',
  name: 'account name',
  symbol: 'symbol',
  description: 'description',
  quantity: 'quantity',
  price: 'last price',
  value: 'current value',
  costBasis: 'cost basis total',
} as const
type Column = keyof typeof COLUMNS

/** CSV records: quoted fields may hold commas, quotes ("") and line breaks. */
function parseCsv(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      record.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      record.push(field)
      records.push(record)
      record = []
      field = ''
    } else field += c
  }
  if (field || record.length) {
    record.push(field)
    records.push(record)
  }
  return records
}

const blank = (record: string[]) => record.every((f) => !f.trim())

/** A number as Fidelity writes it: `$3258.88`, `+$263.95`, `-$219.60`, `$-1.00`, `1,210.334`; `--` or empty = none. */
function parseNumber(raw: string | undefined): number | null | undefined {
  const text = (raw ?? '').trim()
  if (!text || text === '--') return null
  const cleaned = text.replace(/[$,\s]/g, '')
  const match = /^([+-]?)([+-]?)(\d+(?:\.\d+)?|\.\d+)$/.exec(cleaned)
  if (!match || (match[1] && match[2])) return undefined
  const value = Number(match[3])
  return match[1] === '-' || match[2] === '-' ? -value : value
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** "Nov-26-2026" → 2026-11-26, or null when it isn't a real day. */
function fidelityDate(month: string, day: string, year: string): string | null {
  const m = MONTHS.indexOf(month.toLowerCase())
  if (m < 0) return null
  const iso = `${year}-${String(m + 1).padStart(2, '0')}-${day.padStart(2, '0')}`
  return isISODate(iso) ? iso : null
}
const DATE = /([A-Za-z]{3})-(\d{1,2})-(\d{4})/

/** The day on the "Date downloaded Nov-26-2026 10:05 p.m ET" line, as written (Eastern, the app's timezone). */
function downloadedDay(records: string[][]): string | null {
  for (const record of records) {
    const line = record.join(',').trim()
    const match = /^Date downloaded\s+([A-Za-z]{3})-(\d{1,2})-(\d{4})/i.exec(line)
    if (match) return fidelityDate(match[1], match[2], match[3])
  }
  return null
}

function fileNameDay(fileName: string | undefined): string | null {
  const match = DATE.exec(fileName ?? '')
  return match ? fidelityDate(match[1], match[2], match[3]) : null
}

/** Adds dollar amounts in whole cents. */
const sumCents = (values: number[]) => values.reduce((cents, v) => cents + Math.round(v * 100), 0) / 100

function holdingOf(get: (column: Column) => string): FidelityHolding {
  const symbol = get('symbol').trim()
  const pending = /^pending activity$/i.test(symbol)
  const value = parseNumber(get('value'))
  const number = (column: Column) => parseNumber(get(column)) ?? null
  return {
    name: pending ? 'Pending activity' : get('description').trim() || symbol,
    symbol: pending ? '' : symbol.replace(/\*+$/, ''),
    quantity: number('quantity'),
    price: number('price'),
    value: value ?? null,
    costBasis: number('costBasis'),
  }
}

function problemOf(holdings: FidelityHolding[]): Pick<FidelityAccount, 'total' | 'problem'> {
  if (holdings.some((h) => h.value === null)) return { total: null, problem: 'Couldn’t read a value in this account' }
  const total = sumCents(holdings.map((h) => h.value!))
  if (total < 0) return { total, problem: 'Comes out negative' }
  if (total > BALANCE_MAX) return { total, problem: `Over the ${formatMoney(BALANCE_MAX)} limit for a balance` }
  return { total }
}

/**
 * Reads a positions file. It is one when its first line has the columns Account number, Account name, Symbol,
 * Description, Quantity, Last price, Current value and Cost basis total; its rows run to the first blank line (legal
 * text and the "Date downloaded" line follow). Rows sharing an account number are one Fidelity account; one with a
 * value that can't be read, a negative total or a total over the Balance limit is flagged, and the others are fine.
 */
export function readFidelityFile(text: string, fileName?: string): FidelityRead {
  const records = parseCsv(text.replace(/^﻿/, ''))
  const start = records.findIndex((r) => !blank(r))
  const header = start < 0 ? [] : records[start].map((h) => h.trim().toLowerCase())
  const index = {} as Record<Column, number>
  for (const [column, name] of Object.entries(COLUMNS) as [Column, string][]) {
    index[column] = header.indexOf(name)
    if (index[column] < 0) return { ok: false, error: NOT_A_POSITIONS_FILE }
  }

  const end = records.findIndex((r, i) => i > start && blank(r))
  const rows = records.slice(start + 1, end < 0 ? undefined : end)
  const accounts = new Map<string, FidelityAccount>()
  for (const record of rows) {
    const get = (column: Column) => record[index[column]] ?? ''
    const number = get('number').trim()
    if (!number) continue
    const holding = holdingOf(get)
    const account = accounts.get(number) ?? { number, name: get('name').trim(), holdings: [], total: null }
    account.holdings.push(holding)
    accounts.set(number, account)
  }
  if (!accounts.size) return { ok: false, error: NO_ACCOUNTS }

  const list = [...accounts.values()].map((a) => {
    const { problem, total } = problemOf(a.holdings)
    return { ...a, total, ...(problem ? { problem } : {}) }
  })
  return { ok: true, day: downloadedDay(records.slice(end < 0 ? records.length : end)) ?? fileNameDay(fileName), accounts: list }
}

/** A Fidelity account number as the app shows it: its last four characters ("••1234"). */
export const maskNumber = (number: string) => `••${number.slice(-4)}`
