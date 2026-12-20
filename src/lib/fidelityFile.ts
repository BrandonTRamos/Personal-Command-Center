import type { Holding } from '../data/types'
import { isISODate } from './dates'
import { BALANCE_MAX, formatMoney } from './netWorth'

export type FidelityProblem =
  'Couldn’t read a value in this account' | 'Comes out negative' | `Over the ${string} limit for a balance`
export type FidelityAccount = {
  number: string
  name: string
  holdings: Holding[]
  total: number | null
  problem?: FidelityProblem
}
export type FidelityFile = { ok: true; day: string | null; accounts: FidelityAccount[] }
export type FidelityRead = FidelityFile | { ok: false; error: string }

export const NOT_A_POSITIONS_FILE =
  'This isn’t a Fidelity positions file, or Fidelity may have changed its layout. Nothing was saved.'
const NO_ACCOUNTS = 'This Fidelity file has no accounts in it. Nothing was saved.'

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

function parseCsv(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = [],
    field = '',
    quoted = false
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

function parseNumber(raw: string | undefined): number | null | undefined {
  const text = (raw ?? '').trim()
  if (!text || text === '--') return null
  const match = /^([+-]?)([+-]?)(\d+(?:\.\d+)?|\.\d+)$/.exec(text.replace(/[$,\s]/g, ''))
  if (!match || (match[1] && match[2])) return undefined
  const value = Number(match[3])
  return match[1] === '-' || match[2] === '-' ? -value : value
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
function fidelityDate(month: string, day: string, year: string): string | null {
  const m = MONTHS.indexOf(month.toLowerCase())
  if (m < 0) return null
  const iso = `${year}-${String(m + 1).padStart(2, '0')}-${day.padStart(2, '0')}`
  return isISODate(iso) ? iso : null
}

function downloadedDay(records: string[][]): string | null {
  for (const record of records) {
    const match = /^Date downloaded\s+([A-Za-z]{3})-(\d{1,2})-(\d{4})/i.exec(record.join(',').trim())
    if (match) return fidelityDate(match[1], match[2], match[3])
  }
  return null
}

function fileNameDay(fileName: string | undefined): string | null {
  const match = /([A-Za-z]{3})-(\d{1,2})-(\d{4})/.exec(fileName ?? '')
  return match ? fidelityDate(match[1], match[2], match[3]) : null
}

const sumCents = (values: number[]) => values.reduce((cents, v) => cents + Math.round(v * 100), 0) / 100

function holdingOf(get: (column: Column) => string): Holding {
  const symbol = get('symbol').trim(),
    pending = /^pending activity$/i.test(symbol)
  const num = (column: Column) => parseNumber(get(column)) ?? null
  return {
    name: pending ? 'Pending activity' : get('description').trim() || symbol,
    symbol: pending ? '' : symbol.replace(/\*+$/, ''),
    quantity: num('quantity'),
    price: num('price'),
    value: num('value'),
    costBasis: num('costBasis'),
  }
}

function problemOf(holdings: Holding[]): Pick<FidelityAccount, 'total' | 'problem'> {
  if (holdings.some((h) => h.value === null)) return { total: null, problem: 'Couldn’t read a value in this account' }
  const total = sumCents(holdings.map((h) => h.value!))
  if (total < 0) return { total, problem: 'Comes out negative' }
  if (total > BALANCE_MAX) return { total, problem: `Over the ${formatMoney(BALANCE_MAX)} limit for a balance` }
  return { total }
}

function columnsOf(record: string[]): Record<Column, number> | null {
  const header = record.map((h) => h.trim().toLowerCase())
  const index = {} as Record<Column, number>
  for (const [column, name] of Object.entries(COLUMNS) as [Column, string][]) {
    index[column] = header.indexOf(name)
    if (index[column] < 0) return null
  }
  return index
}

export function readFidelityFile(text: string, fileName?: string): FidelityRead {
  const records = parseCsv(text.replace(/^\uFEFF/, ''))
  const start = records.findIndex((r) => columnsOf(r) !== null)
  if (start < 0) return { ok: false, error: NOT_A_POSITIONS_FILE }
  const index = columnsOf(records[start])!
  const width = Math.max(...Object.values(index)) + 1
  const end = records.findIndex((r, i) => i > start && (r.every((f) => !f.trim()) || r.length < width))
  const accounts = new Map<string, FidelityAccount>()
  for (const record of records.slice(start + 1, end < 0 ? undefined : end)) {
    const get = (column: Column) => record[index[column]] ?? ''
    const number = get('number').trim()
    if (!number) continue
    const account = accounts.get(number) ?? { number, name: get('name').trim(), holdings: [], total: null }
    account.holdings.push(holdingOf(get))
    accounts.set(number, account)
  }
  if (!accounts.size) return { ok: false, error: NO_ACCOUNTS }
  const list = [...accounts.values()].map((a) => {
    const { problem, total } = problemOf(a.holdings)
    return { ...a, total, ...(problem ? { problem } : {}) }
  })
  return { ok: true, day: downloadedDay(records) ?? fileNameDay(fileName), accounts: list }
}

export const maskNumber = (number: string) => `••${number.slice(-4)}`
