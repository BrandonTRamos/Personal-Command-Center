import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readFidelityFile } from './fidelityFile'

// A made-up file in the shape of Fidelity's positions download (no real accounts or figures).
const FILE = readFileSync(new URL('./fixtures/fidelity-positions-made-up.csv', import.meta.url), 'utf8')
const NAME = 'Portfolio_Positions_Nov-26-2026.csv'

const read = (text = FILE, fileName = NAME) => {
  const result = readFidelityFile(text, fileName)
  if (!result.ok) throw new Error(result.error)
  return result
}

const HEADER =
  "Account Number,Account Name,Symbol,Description,Quantity,Last Price,Last Price Change,Current Value,Today's Gain/Loss Dollar,Today's Gain/Loss Percent,Total Gain/Loss Dollar,Total Gain/Loss Percent,Percent Of Account,Cost Basis Total,Average Cost Basis,Type"
/** A small file: the header, these rows (each given a trailing comma) and the download line. */
const small = (rows: string[], footer = '"Date downloaded Nov-20-2026 9:00 a.m ET"') =>
  [HEADER, ...rows.map((r) => `${r},`), '', footer].join('\n')
const row = (
  account: string,
  symbol: string,
  value: string,
  extra: Partial<{ name: string; quantity: string; price: string; cost: string; description: string }> = {},
) =>
  [
    account,
    extra.name ?? 'Individual',
    symbol,
    extra.description ?? `${symbol} FUND`,
    extra.quantity ?? '',
    extra.price ?? '',
    '',
    value,
    '',
    '',
    '',
    '',
    '',
    extra.cost ?? '',
    '',
    'Cash',
  ].join(',')

describe('readFidelityFile', () => {
  it('reads every Fidelity account in the file with its name and total, in the file’s order', () => {
    const { accounts } = read()
    expect(accounts.map((a) => [a.number, a.name, a.total])).toEqual([
      ['Z00000001', 'Individual', 12327.05],
      ['Z00000002', 'ROTH IRA', 26519.75],
      ['Z00000003', 'Health Savings Account', 11307.1],
      ['88800401', 'MADE-UP CO 401(K) PLAN', 191397.94],
      ['Z00000005', 'Cash Management (Individual)', 4172.36],
      ['Z00000006', 'RHRP®', 2100],
      ['Z00000007', 'Traditional IRA', 1787.7],
    ])
    expect(accounts.every((a) => a.problem === undefined)).toBe(true)
  })

  it('reads each row as a Holding: thousands commas, signs, cash rows with only a value, no symbol, Fidelity’s * marks dropped', () => {
    const { accounts } = read()
    const brokerage = accounts[0].holdings
    expect(brokerage[0]).toEqual({
      name: 'HELD IN MONEY MARKET',
      symbol: 'SPAXX',
      quantity: null,
      price: null,
      value: 1204.5,
      costBasis: null,
    })
    expect(brokerage[1]).toEqual({
      name: 'FIDELITY 500 INDEX FUND',
      symbol: 'FXAIX',
      quantity: 25.5,
      price: 210.4,
      value: 5365.2,
      costBasis: 4800,
    })
    expect(brokerage[2]).toMatchObject({ symbol: 'ACME', costBasis: 6032.2 })
    expect(accounts[3].holdings[0]).toMatchObject({ quantity: 5301.882, value: 191397.94, costBasis: 150000 })
    expect(accounts[5].holdings).toEqual([
      { name: 'RETIREE HEALTH REIMBURSEMENT', symbol: '', quantity: null, price: null, value: 2100, costBasis: null },
    ])
    expect(accounts[6].holdings[1]).toEqual({
      name: 'US DOLLAR',
      symbol: 'USD',
      quantity: null,
      price: null,
      value: -12.3,
      costBasis: null,
    })
  })

  it('counts a pending-activity row in its account’s total and keeps it as a Holding', () => {
    const pending = read().accounts[0].holdings[3]
    expect(pending).toEqual({
      name: 'Pending activity',
      symbol: '',
      quantity: null,
      price: null,
      value: -87.45,
      costBasis: null,
    })
  })

  it('takes the day from the “Date downloaded” line, as written', () => {
    expect(read(FILE, 'positions.csv').day).toBe('2026-11-26')
    expect(read(small([row('Z1', 'FXAIX', '$10.00')]), 'Portfolio_Positions_Nov-26-2026.csv').day).toBe('2026-11-20')
  })

  it('reads a file with no blank line after its table: the legal text and download line aren’t accounts', () => {
    const joined = FILE.replace(/\n\s*\n/g, '\n')
    expect(joined).not.toMatch(/\n\s*\n/)
    const file = read(joined, 'positions.csv')
    expect(file.accounts).toEqual(read().accounts)
    expect(file.day).toBe('2026-11-26')
  })

  it('finds the download line wherever it is, even above the table', () => {
    const lines = FILE.replace(/^\uFEFF/, '').split('\n')
    const dateLine = lines.find((l) => l.includes('Date downloaded'))!
    const moved = [dateLine, '', ...lines.filter((l) => l !== dateLine)].join('\n')
    const file = read(moved, 'positions.csv')
    expect(file.day).toBe('2026-11-26')
    expect(file.accounts).toEqual(read().accounts)
  })

  it('without that line, takes the day from the file name; with neither, has no day', () => {
    const noLine = small([row('Z1', 'FXAIX', '$10.00')], '"Some legal text, with a comma."')
    expect(read(noLine, 'Portfolio_Positions_Oct-03-2026.csv').day).toBe('2026-10-03')
    expect(read(noLine, 'positions.csv').day).toBeNull()
    expect(read(noLine, 'Portfolio_Positions_Feb-30-2026.csv').day).toBeNull()
  })

  it('reads a file without a byte order mark, with Windows line ends, and with columns in another order', () => {
    expect(read(FILE.replace(/^﻿/, '').replace(/\n/g, '\r\n')).accounts).toHaveLength(7)
    const swapped = [
      'Symbol,Current value,Account name,Account number,Description,Quantity,Last price,Cost basis total,Extra',
      'FXAIX,$12.50,Joint,Z9,FUND,1,$12.50,$10.00,x',
    ].join('\n')
    expect(read(swapped).accounts).toEqual([
      {
        number: 'Z9',
        name: 'Joint',
        total: 12.5,
        holdings: [{ name: 'FUND', symbol: 'FXAIX', quantity: 1, price: 12.5, value: 12.5, costBasis: 10 }],
      },
    ])
  })

  it('adds an account’s values in whole cents', () => {
    const { accounts } = read(small([row('Z1', 'A', '$0.10'), row('Z1', 'B', '$0.20')]))
    expect(accounts[0].total).toBe(0.3)
  })

  it('refuses a file without the needed columns, so nothing is saved', () => {
    const missing = HEADER.replace('Current Value', 'Market Value')
    for (const text of [
      '',
      'hello,world\n1,2',
      `${missing}\n${row('Z1', 'A', '$1')}`,
      '"Date downloaded Nov-26-2026 10:05 p.m ET"',
    ]) {
      const result = readFidelityFile(text, NAME)
      expect(result).toEqual({
        ok: false,
        error: 'This isn’t a Fidelity positions file, or Fidelity may have changed its layout. Nothing was saved.',
      })
    }
  })

  it('refuses a file with the columns but no accounts', () => {
    expect(readFidelityFile(small([]), NAME)).toEqual({
      ok: false,
      error: 'This Fidelity file has no accounts in it. Nothing was saved.',
    })
  })

  it('flags an account with an unreadable value, a negative total or a total over the Balance limit, leaving the others alone', () => {
    const { accounts } = read(
      small([
        row('Z1', 'A', '$10.00'),
        row('Z2', 'A', '$10.00'),
        row('Z2', 'B', '--'),
        row('Z3', 'A', '$10.00'),
        row('Z3', 'B', '-$10.01'),
        row('Z4', 'A', '$999999999.99'),
        row('Z4', 'B', '$0.02'),
        row('Z5', 'A', 'about $5'),
      ]),
    )
    expect(accounts.map((a) => [a.number, a.total, a.problem])).toEqual([
      ['Z1', 10, undefined],
      ['Z2', null, 'Couldn’t read a value in this account'],
      ['Z3', -0.01, 'Comes out negative'],
      ['Z4', 1000000000.01, 'Over the $1,000,000,000 limit for a balance'],
      ['Z5', null, 'Couldn’t read a value in this account'],
    ])
  })
})
