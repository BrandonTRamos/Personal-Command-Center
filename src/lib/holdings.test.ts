import { describe, expect, it } from 'vitest'
import type { Balance, Holding, HoldingsRecord } from '../data/types'
import {
  correctionWarning,
  dropsHoldings,
  holdingsCount,
  holdingsSection,
  newestHoldings,
  replacesText,
} from './holdings'
import { FIDELITY_FILE } from './netWorth'

const bal = (accountId: string, date: string, amount: number, source?: string): Balance => ({
  id: `${accountId}:${date}`,
  accountId,
  date,
  amount,
  ...(source ? { source } : {}),
})
const item = (name: string, symbol: string, value: number | null, extra: Partial<Holding> = {}): Holding => ({
  name,
  symbol,
  quantity: null,
  price: null,
  value,
  costBasis: null,
  ...extra,
})
const rec = (accountId: string, date: string, holdings: Holding[], total?: number): HoldingsRecord => ({
  id: `${accountId}:${date}`,
  accountId,
  date,
  total: total ?? holdings.reduce((c, h) => c + Math.round((h.value ?? 0) * 100), 0) / 100,
  holdings,
})

const BROK_NOV = rec('aBrok', '2026-11-26', [
  item('FIDELITY 500 INDEX', 'FXAIX', 10_000.1),
  item('CASH', 'SPAXX', 2_327.05),
])

describe('whether a Holdings record counts', () => {
  it('counts when the Balance with its id was recorded by the Fidelity file for the same amount', () => {
    expect(holdingsCount(BROK_NOV, [bal('aBrok', '2026-11-26', 12_327.15, FIDELITY_FILE)])).toBe(true)
  })

  it('does not count with no Balance for its id', () => {
    expect(holdingsCount(BROK_NOV, [bal('aBrok', '2026-11-25', 12_327.15, FIDELITY_FILE)])).toBe(false)
  })

  it('does not count once another recorder has that Balance: Brandon or an agent', () => {
    expect(holdingsCount(BROK_NOV, [bal('aBrok', '2026-11-26', 12_327.15)])).toBe(false)
    expect(holdingsCount(BROK_NOV, [bal('aBrok', '2026-11-26', 12_327.15, 'Finance agent')])).toBe(false)
  })

  it('does not count when the amount differs, compared in whole cents', () => {
    expect(holdingsCount(BROK_NOV, [bal('aBrok', '2026-11-26', 12_327.14, FIDELITY_FILE)])).toBe(false)
    // 0.1 + 0.2 style float noise is the same number of cents.
    expect(holdingsCount({ ...BROK_NOV, total: 0.1 + 0.2 }, [bal('aBrok', '2026-11-26', 0.3, FIDELITY_FILE)])).toBe(
      true,
    )
  })
})

describe("the Account sheet's Holdings section", () => {
  const TODAY = '2026-11-26'
  const OCT = rec('aBrok', '2026-10-31', [item('FIDELITY 500 INDEX', 'FXAIX', 9_000)])
  const NOV = rec('aBrok', '2026-11-20', [
    item('CASH', 'SPAXX', 500, { costBasis: null }),
    item('APPLE INC', 'AAPL', 3_000, { quantity: 12.5, price: 240, costBasis: 2_851.5 }),
    item('FIDELITY 500 INDEX', 'FXAIX', 6_200, { quantity: 1_234.567891, price: 5.02, costBasis: 6_387.4 }),
    item('Pending activity', '', -100),
    item('GIFT', 'GFT', 400, { quantity: 4, costBasis: 0 }),
  ])
  const balances = [bal('aBrok', '2026-10-31', 9_000, FIDELITY_FILE), bal('aBrok', '2026-11-20', 10_000, FIDELITY_FILE)]

  it('shows the newest counting record, largest value first, with share, quantity and gain', () => {
    const section = holdingsSection('aBrok', [OCT, NOV], balances, TODAY)
    expect(section?.heading).toBe('Holdings · Nov 20')
    expect(section?.updatedSince).toBeNull()
    expect(section?.lines).toEqual([
      {
        name: 'FIDELITY 500 INDEX',
        symbol: 'FXAIX',
        quantity: '1,234.567891',
        value: '$6,200',
        share: '62%',
        gain: { text: '-$187.40', loss: true },
      },
      {
        name: 'APPLE INC',
        symbol: 'AAPL',
        quantity: '12.5',
        value: '$3,000',
        share: '30%',
        gain: { text: '+$148.50', loss: false },
      },
      { name: 'CASH', symbol: 'SPAXX', quantity: null, value: '$500', share: '5%', gain: null },
      // A cost basis of zero isn't a known one, so no gain.
      { name: 'GIFT', symbol: 'GFT', quantity: '4', value: '$400', share: '4%', gain: null },
      { name: 'Pending activity', symbol: '', quantity: null, value: '-$100', share: '-1%', gain: null },
    ])
  })

  it('skips a newer record that no longer counts and falls back to the newest that does', () => {
    const typedOver = [bal('aBrok', '2026-10-31', 9_000, FIDELITY_FILE), bal('aBrok', '2026-11-20', 10_050)]
    const section = holdingsSection('aBrok', [OCT, NOV], typedOver, TODAY)
    expect(section?.heading).toBe('Holdings · Oct 31')
    // The latest Balance (Nov 20, typed) is newer than these Holdings.
    expect(section?.updatedSince).toBe('Balance updated since')
  })

  it('says the Balance was updated since when a newer Balance has no Holdings', () => {
    const section = holdingsSection(
      'aBrok',
      [NOV],
      [...balances, bal('aBrok', '2026-11-25', 10_400, 'Finance agent')],
      TODAY,
    )
    expect(section?.heading).toBe('Holdings · Nov 20')
    expect(section?.updatedSince).toBe('Balance updated since')
  })

  it('is null for an Account with no Holdings, or only ones that no longer count', () => {
    expect(holdingsSection('aRoth', [OCT, NOV], balances, TODAY)).toBeNull()
    expect(holdingsSection('aBrok', [NOV], [bal('aBrok', '2026-11-20', 10_000)], TODAY)).toBeNull()
  })

  it('swaps quantities, values and gains for dots while amounts are hidden; names, symbols and shares stay', () => {
    const [first] = holdingsSection('aBrok', [NOV], balances, TODAY, true)!.lines
    expect(first).toEqual({
      name: 'FIDELITY 500 INDEX',
      symbol: 'FXAIX',
      quantity: '••••',
      value: '••••',
      share: '62%',
      gain: { text: '••••', loss: false },
    })
  })

  it('gives the year when the day is not this year, and no share when the total is zero', () => {
    const old = rec('aBrok', '2025-12-31', [item('A', 'A', 0)])
    const section = holdingsSection('aBrok', [old], [bal('aBrok', '2025-12-31', 0, FIDELITY_FILE)], TODAY)
    expect(section?.heading).toBe('Holdings · Dec 31, 2025')
    expect(section?.lines[0].share).toBeNull()
  })
})

describe('changes that remove Holdings', () => {
  const file = bal('aBrok', '2026-11-26', 12_327.15, FIDELITY_FILE)

  it('a file Balance replaced by Brandon, an agent or another amount, or deleted, loses its Holdings', () => {
    expect(dropsHoldings(file, { ...file, source: undefined })).toBe(true)
    expect(dropsHoldings(file, { ...file, source: 'Finance agent' })).toBe(true)
    expect(dropsHoldings(file, { ...file, amount: 12_000 })).toBe(true)
    expect(dropsHoldings(file, undefined)).toBe(true)
  })

  it('nothing is lost over a Balance that had none, or by the same file Balance again', () => {
    expect(dropsHoldings(undefined, file)).toBe(false)
    expect(dropsHoldings(bal('aBrok', '2026-11-26', 5), undefined)).toBe(false)
    expect(dropsHoldings(file, { ...file })).toBe(false)
  })
})

describe('the warnings before Holdings are removed', () => {
  const TODAY = '2026-11-26'
  const balances = [
    bal('aBrok', '2026-11-26', 12_327.15, FIDELITY_FILE),
    bal('aBrok', '2026-11-01', 9_000, FIDELITY_FILE),
    bal('aBrok', '2026-10-01', 8_000),
  ]
  const records = [BROK_NOV]

  it('typing a Balance on a day with Holdings says it replaces that Balance and removes them', () => {
    expect(replacesText(balances[0], TODAY, false, records, balances)).toBe(
      'This replaces the Nov 26 balance of $12,327.15 from the Fidelity file and removes its Holdings.',
    )
    expect(replacesText(balances[0], TODAY, true, records, balances)).toBe(
      'This replaces the Nov 26 balance of •••• from the Fidelity file and removes its Holdings.',
    )
  })

  it('a Balance with no Holdings just says what it replaces (a file Balance from before Holdings were kept too)', () => {
    expect(replacesText(balances[1], TODAY, false, records, balances)).toBe(
      'This replaces the Nov 1 balance of $9,000.',
    )
    expect(replacesText(balances[2], TODAY, false, records, balances)).toBe(
      'This replaces the Oct 1 balance of $8,000.',
    )
  })

  it('correcting or deleting a Balance with Holdings says first that they will be removed', () => {
    expect(correctionWarning(balances[0], records, balances)).toBe(
      'Changing this balance’s amount or day, or deleting it, removes its Holdings.',
    )
    expect(correctionWarning(balances[1], records, balances)).toBeNull()
  })
})

describe('the newest Holdings per Account', () => {
  it('keeps one counting record per Account, the newest (what the device saves, and what an agent reads)', () => {
    const oct = rec('aBrok', '2026-10-31', [item('A', 'A', 9_000)])
    const nov = rec('aBrok', '2026-11-26', [item('A', 'A', 9_500)])
    const roth = rec('aRoth', '2026-11-26', [item('B', 'B', 100)])
    const stale = rec('aHsa', '2026-11-26', [item('C', 'C', 50)])
    const balances = [
      bal('aBrok', '2026-10-31', 9_000, FIDELITY_FILE),
      bal('aBrok', '2026-11-26', 9_500, FIDELITY_FILE),
      bal('aRoth', '2026-11-26', 100, FIDELITY_FILE),
      bal('aHsa', '2026-11-26', 51, FIDELITY_FILE),
    ]
    expect(newestHoldings([oct, nov, roth, stale], balances)).toEqual([nov, roth])
  })
})
