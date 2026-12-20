import { describe, expect, it } from 'vitest'
import type { Account, Balance } from '../data/types'
import {
  FIDELITY_FILE,
  accountChanged,
  accountLabel,
  accountMonthlyDelta,
  formatAccountDelta,
  debtRatioLabel,
  balanceHistory,
  balanceId,
  balanceOn,
  balanceUpdated,
  checkAccount,
  correctBalance,
  formatMoney,
  kindChangeWarning,
  netWorthHistory,
  netWorthOn,
  parseAmount,
  recordBalance,
  recordedBy,
} from './netWorth'

const account = (a: Partial<Account>): Account => ({ id: a.id ?? 'a', name: 'Fidelity 401k', kind: 'retirement', ...a })
const balance = (b: Partial<Balance> & Pick<Balance, 'accountId' | 'date' | 'amount'>): Balance => ({
  id: `${b.accountId}:${b.date}`,
  ...b,
})

describe('checkAccount', () => {
  it('trims the fields and leaves out an empty held at', () => {
    expect(
      checkAccount({ name: ' Fidelity 401k ', kind: 'retirement', heldAt: ' Fidelity ' }, { accounts: [] }),
    ).toEqual({
      ok: true,
      fields: { name: 'Fidelity 401k', kind: 'retirement', heldAt: 'Fidelity' },
    })
    expect(checkAccount({ name: 'Checking', kind: 'cash', heldAt: '  ' }, { accounts: [] })).toEqual({
      ok: true,
      fields: { name: 'Checking', kind: 'cash' },
    })
  })

  it('refuses a missing name or an unknown Kind, naming the field', () => {
    expect(checkAccount({ name: '  ', kind: 'cash' }, { accounts: [] })).toEqual({
      ok: false,
      error: 'Name is required',
    })
    expect(checkAccount({ name: 'Checking', kind: 'savings' }, { accounts: [] })).toEqual({
      ok: false,
      error: 'Kind must be Retirement, Investments, Cash, Property or Debt',
    })
  })

  it('refuses a name or held at over 100 characters', () => {
    const check = (input: object) => checkAccount({ name: 'Checking', kind: 'cash', ...input }, { accounts: [] })
    expect(check({ name: 'x'.repeat(100) }).ok).toBe(true)
    expect(check({ name: 'x'.repeat(101) })).toEqual({ ok: false, error: 'Name must be at most 100 characters' })
    expect(check({ heldAt: 'x'.repeat(101) })).toEqual({ ok: false, error: 'Held at must be at most 100 characters' })
  })

  it('refuses a second Account with the same name, ignoring case, but not the one being renamed', () => {
    const accounts = [account({ id: 'k', name: 'Fidelity 401k' })]
    expect(checkAccount({ name: ' fidelity 401K ', kind: 'investments' }, { accounts })).toEqual({
      ok: false,
      error: 'You already have an account called Fidelity 401k',
      existingId: 'k',
    })
    expect(checkAccount({ name: 'FIDELITY 401K', kind: 'retirement' }, { accounts, id: 'k' }).ok).toBe(true)
  })
})

describe('parseAmount', () => {
  it('takes dollars typed or pasted from a statement, dropping $ and commas', () => {
    expect(parseAmount('$268,400.50')).toEqual({ ok: true, amount: 268400.5 })
    expect(parseAmount('268400.5')).toEqual({ ok: true, amount: 268400.5 })
    expect(parseAmount(' 1,000 ')).toEqual({ ok: true, amount: 1000 })
    expect(parseAmount('0')).toEqual({ ok: true, amount: 0 })
    expect(parseAmount(1234.56)).toEqual({ ok: true, amount: 1234.56 })
  })

  it('refuses an empty, negative or unreadable amount with a plain message', () => {
    expect(parseAmount('  ')).toEqual({ ok: false, error: 'Enter the balance in dollars, like 268400 or $268,400.50.' })
    expect(parseAmount('abc')).toEqual({
      ok: false,
      error: 'Enter the balance in dollars, like 268400 or $268,400.50.',
    })
    expect(parseAmount('-50')).toEqual({
      ok: false,
      error: 'The balance can’t be negative. For a Debt, enter what you owe.',
    })
    expect(parseAmount('$-50')).toEqual({
      ok: false,
      error: 'The balance can’t be negative. For a Debt, enter what you owe.',
    })
    expect(parseAmount(-1)).toEqual({
      ok: false,
      error: 'The balance can’t be negative. For a Debt, enter what you owe.',
    })
  })

  it('refuses more than 2 decimal places', () => {
    expect(parseAmount('10.005')).toEqual({
      ok: false,
      error: 'The balance can have at most two decimal places (cents).',
    })
    expect(parseAmount(10.005)).toEqual({
      ok: false,
      error: 'The balance can have at most two decimal places (cents).',
    })
    expect(parseAmount('10.10').ok).toBe(true)
  })

  it('refuses more than $1,000,000,000', () => {
    expect(parseAmount('1,000,000,000')).toEqual({ ok: true, amount: 1_000_000_000 })
    expect(parseAmount('1000000000.01')).toEqual({ ok: false, error: 'The balance can be at most $1,000,000,000.' })
  })
})

describe('recordBalance', () => {
  const accounts = [account({ id: 'k' })]
  const today = '2026-11-26'

  it('writes one Balance per Account per day, with an id built from the two', () => {
    expect(balanceId('k', '2026-11-26')).toBe('k:2026-11-26')
    expect(
      recordBalance({ accountId: 'k', amount: '$268,400.50', date: today }, { accounts, balances: [], today }),
    ).toEqual({
      ok: true,
      balance: { id: 'k:2026-11-26', accountId: 'k', date: today, amount: 268400.5 },
      replaces: undefined,
    })
  })

  it('replaces a Balance already recorded that day, keeping the id', () => {
    const first = balance({ accountId: 'k', date: today, amount: 100, source: 'Inbox agent' })
    const other = balance({ accountId: 'k', date: '2026-11-01', amount: 90 })
    const result = recordBalance(
      { accountId: 'k', amount: '120', date: today },
      { accounts, balances: [other, first], today },
    )
    expect(result).toEqual({
      ok: true,
      balance: { id: 'k:2026-11-26', accountId: 'k', date: today, amount: 120 },
      replaces: first,
    })
  })

  it('tags a Balance with the agent that recorded it', () => {
    const result = recordBalance(
      { accountId: 'k', amount: 5, date: today },
      { accounts, balances: [], today, by: 'Inbox agent' },
    )
    expect(result.ok && result.balance.source).toBe('Inbox agent')
  })

  it('refuses a bad amount, an unknown Account, and a date that is not a real past or present day', () => {
    const context = { accounts, balances: [], today }
    expect(recordBalance({ accountId: 'k', amount: '-5', date: today }, context)).toEqual({
      ok: false,
      error: 'The balance can’t be negative. For a Debt, enter what you owe.',
    })
    expect(recordBalance({ accountId: 'gone', amount: '5', date: today }, context)).toEqual({
      ok: false,
      error: 'That account isn’t in your list.',
    })
    expect(recordBalance({ accountId: 'k', amount: '5', date: '2026-11-27' }, context)).toEqual({
      ok: false,
      error: 'A balance can’t be dated in the future.',
    })
    expect(recordBalance({ accountId: 'k', amount: '5', date: '2026-02-30' }, context)).toEqual({
      ok: false,
      error: 'The date should be a real day, like 2026-11-01.',
    })
    expect(recordBalance({ accountId: 'k', amount: '5', date: 'today' }, context)).toEqual({
      ok: false,
      error: 'The date should be a real day, like 2026-11-01.',
    })
    expect(recordBalance({ accountId: 'k', amount: '5', date: '2025-01-31' }, context).ok).toBe(true)
  })
})

describe('an agent’s Balance far from the one in force (the swing check)', () => {
  const accounts = [account({ id: 'k', name: 'Ally savings', kind: 'cash' })]
  const today = '2026-11-26'
  const agent = (amount: unknown, balances: Balance[], extra: { confirm?: boolean; date?: string } = {}) =>
    recordBalance(
      { accountId: 'k', amount, date: extra.date ?? today, confirm: extra.confirm },
      { accounts, balances, today, by: 'Inbox agent' },
    )
  const tenK = [balance({ accountId: 'k', date: '2026-11-01', amount: 10_000 })]
  const threeK = [balance({ accountId: 'k', date: '2026-11-01', amount: 3_000 })]

  it('allows exactly 25% away and refuses a cent more, when that is over $1,000', () => {
    expect(agent(12_500, tenK).ok).toBe(true)
    expect(agent(7_500, tenK).ok).toBe(true)
    expect(agent(12_500.01, tenK)).toMatchObject({ ok: false, needsConfirm: true })
    expect(agent(7_499.99, tenK)).toMatchObject({ ok: false, needsConfirm: true })
  })

  it('allows exactly $1,000 away and refuses a cent more, when that is over 25%', () => {
    expect(agent(4_000, threeK).ok).toBe(true)
    expect(agent(4_000.01, threeK)).toMatchObject({ ok: false, needsConfirm: true })
    // 90% away but only $900: an ordinary checking-account swing.
    expect(agent(100, [balance({ accountId: 'k', date: '2026-11-01', amount: 1_000 })]).ok).toBe(true)
  })

  it('says how to confirm without stating the earlier figure, and records it once confirmed', () => {
    const refused = agent('$120,000', tenK)
    expect(refused).toEqual({ ok: false, needsConfirm: true, error: expect.stringContaining('confirm: true') })
    expect(!refused.ok && refused.error).toContain('Ally savings')
    expect(!refused.ok && refused.error).not.toMatch(/10,?000/)
    expect(agent('$120,000', tenK, { confirm: true })).toMatchObject({
      ok: true,
      balance: { amount: 120_000, source: 'Inbox agent' },
    })
    expect(agent('$120,000', tenK, { confirm: false }).ok).toBe(false)
  })

  it('compares with the Balance in force on that date, else the next later one', () => {
    const history = [
      balance({ accountId: 'k', date: '2026-10-01', amount: 50_000 }),
      balance({ accountId: 'k', date: '2026-11-20', amount: 10_000 }),
    ]
    expect(agent(50_000, history, { date: '2026-11-01' }).ok).toBe(true)
    expect(agent(10_000, history, { date: '2026-11-01' }).ok).toBe(false)
    expect(agent(10_000, history, { date: '2026-09-01' }).ok).toBe(false)
    expect(agent(50_000, history, { date: '2026-09-01' }).ok).toBe(true)
  })

  it('does not apply with no Balance yet, against a zero Balance, or to Brandon’s own', () => {
    expect(agent(500_000, []).ok).toBe(true)
    expect(agent(500_000, [balance({ accountId: 'k', date: '2026-11-01', amount: 0 })]).ok).toBe(true)
    expect(
      recordBalance({ accountId: 'k', amount: 500_000, date: today }, { accounts, balances: tenK, today }).ok,
    ).toBe(true)
  })

  it('ignores other Accounts’ Balances', () => {
    expect(agent(500_000, [balance({ accountId: 'other', date: '2026-11-01', amount: 10 })]).ok).toBe(true)
  })
})

describe('Net worth on a day', () => {
  const accounts = [
    account({ id: 'k', name: 'Fidelity 401k', kind: 'retirement' }),
    account({ id: 'b', name: 'Brokerage', kind: 'investments' }),
    account({ id: 'c', name: 'Checking', kind: 'cash' }),
    account({ id: 's', name: 'Savings', kind: 'cash' }),
    account({ id: 'h', name: 'House', kind: 'property' }),
    account({ id: 'm', name: 'Mortgage', kind: 'debt' }),
  ]
  const balances = [
    balance({ accountId: 'k', date: '2026-10-01', amount: 100_000 }),
    balance({ accountId: 'k', date: '2026-11-01', amount: 110_000 }),
    balance({ accountId: 'b', date: '2026-11-20', amount: 40_000 }),
    balance({ accountId: 'c', date: '2026-11-25', amount: 10_000 }),
    balance({ accountId: 'h', date: '2026-06-01', amount: 400_000 }),
    balance({ accountId: 'm', date: '2026-11-01', amount: 300_000 }),
    // A Balance whose Account was deleted counts for nothing.
    balance({ accountId: 'gone', date: '2026-11-01', amount: 999_999 }),
  ]

  it('uses each Account’s latest Balance on or before the day', () => {
    expect(balanceOn('k', balances, '2026-11-26')?.amount).toBe(110_000)
    expect(balanceOn('k', balances, '2026-10-31')?.amount).toBe(100_000)
    expect(balanceOn('k', balances, '2026-11-01')?.amount).toBe(110_000)
    expect(balanceOn('k', balances, '2026-09-30')).toBeUndefined()
  })

  it('is Asset Balances minus Debt Balances, a Debt entered as what is owed', () => {
    const today = netWorthOn(accounts, balances, '2026-11-26')
    expect(today.assets).toBe(560_000)
    expect(today.debts).toBe(300_000)
    expect(today.netWorth).toBe(260_000)
    // Before the brokerage, checking and mortgage had Balances: they count as nothing.
    expect(netWorthOn(accounts, balances, '2026-10-15')).toMatchObject({ assets: 500_000, debts: 0, netWorth: 500_000 })
  })

  it('groups the Accounts by Kind in the page’s order, by name, with a subtotal each', () => {
    const { groups } = netWorthOn(accounts, balances, '2026-11-26')
    expect(groups.map((g) => [g.kind, g.total, g.rows.map((r) => [r.account.name, r.balance?.amount])])).toEqual([
      ['retirement', 110_000, [['Fidelity 401k', 110_000]]],
      ['investments', 40_000, [['Brokerage', 40_000]]],
      [
        'cash',
        10_000,
        [
          ['Checking', 10_000],
          ['Savings', undefined],
        ],
      ],
      ['property', 400_000, [['House', 400_000]]],
      ['debt', 300_000, [['Mortgage', 300_000]]],
    ])
  })

  it('leaves out a Kind with no Accounts', () => {
    const { groups } = netWorthOn(
      accounts.filter((a) => a.kind !== 'investments'),
      balances,
      '2026-11-26',
    )
    expect(groups.map((g) => g.kind)).toEqual(['retirement', 'cash', 'property', 'debt'])
  })

  it('splits the Assets across their Kinds for the bar, leaving out Debts and empty Kinds', () => {
    const { shares } = netWorthOn(accounts, balances, '2026-11-26')
    expect(shares.map((s) => s.kind)).toEqual(['retirement', 'investments', 'cash', 'property'])
    expect(shares.map((s) => s.total)).toEqual([110_000, 40_000, 10_000, 400_000])
    expect(shares.map((s) => Math.round(s.share * 1000) / 10)).toEqual([19.6, 7.1, 1.8, 71.4])
    expect(netWorthOn(accounts, balances, '2026-10-15').shares.map((s) => [s.kind, s.share])).toEqual([
      ['retirement', 0.2],
      ['property', 0.8],
    ])
    expect(netWorthOn([accounts[5]], balances, '2026-11-26').shares).toEqual([])
  })

  it('adds cents exactly', () => {
    const cents = [
      balance({ accountId: 'c', date: '2026-11-01', amount: 0.1 }),
      balance({ accountId: 's', date: '2026-11-01', amount: 0.2 }),
    ]
    expect(netWorthOn(accounts, cents, '2026-11-26').assets).toBe(0.3)
  })
})

describe('balanceUpdated', () => {
  const today = '2026-11-26'
  it('says when the Balance was recorded, and by which agent', () => {
    expect(balanceUpdated(undefined, today)).toBe('No balance yet')
    expect(balanceUpdated(balance({ accountId: 'k', date: '2026-11-26', amount: 1 }), today)).toBe('Updated today')
    expect(balanceUpdated(balance({ accountId: 'k', date: '2026-11-25', amount: 1 }), today)).toBe('Updated yesterday')
    expect(balanceUpdated(balance({ accountId: 'k', date: '2026-11-01', amount: 1 }), today)).toBe('Updated Nov 1')
    expect(balanceUpdated(balance({ accountId: 'k', date: '2025-12-31', amount: 1 }), today)).toBe(
      'Updated Dec 31, 2025',
    )
    expect(
      balanceUpdated(balance({ accountId: 'k', date: '2026-11-01', amount: 1, source: 'Inbox agent' }), today),
    ).toBe('Updated Nov 1 by Inbox agent')
  })

  it('names a Balance from a Fidelity file after the day', () => {
    expect(
      balanceUpdated(balance({ accountId: 'k', date: '2026-11-20', amount: 1, source: FIDELITY_FILE }), today),
    ).toBe('Updated Nov 20 · Fidelity file')
    expect(recordedBy(balance({ accountId: 'k', date: '2026-11-20', amount: 1, source: FIDELITY_FILE }))).toBe(
      'Fidelity file',
    )
  })
})

describe('kindChangeWarning', () => {
  const house = account({ id: 'h', name: 'House', kind: 'property' })
  it('says nothing while the Kind stays the same', () => {
    expect(kindChangeWarning(house, 'property', 3)).toBeNull()
  })
  it('says the whole history moves to the other group', () => {
    expect(kindChangeWarning(house, 'investments', 12)).toBe(
      'All 12 of House’s balances will move from Property to Investments, back to the first one.',
    )
    expect(kindChangeWarning(house, 'cash', 1)).toBe('House’s balance will move from Property to Cash.')
    expect(kindChangeWarning(house, 'cash', 0)).toBeNull()
  })
  it('says when it changes sides, since past Net worth changes too', () => {
    expect(kindChangeWarning(house, 'debt', 12)).toBe(
      'All 12 of House’s balances will move from Property to Debt, back to the first one. They’ll count as what you owe, so your Net worth will change on every day since.',
    )
    expect(kindChangeWarning(account({ name: 'Loan', kind: 'debt' }), 'cash', 2)).toBe(
      'Both of Loan’s balances will move from Debt to Cash, back to the first one. They’ll count as what you own, so your Net worth will change on every day since.',
    )
  })
})

describe('formatMoney', () => {
  it('shows cents only when there are some, so the shown totals add up exactly', () => {
    expect(formatMoney(268400.5)).toBe('$268,400.50')
    expect(formatMoney(1200)).toBe('$1,200')
    expect(formatMoney(-12000)).toBe('-$12,000')
    expect(formatMoney(0.3)).toBe('$0.30')
  })
})

describe('an Account’s Balance history', () => {
  const today = '2026-11-26'
  const accounts = [account({ id: 'k' }), account({ id: 'c', name: 'Checking', kind: 'cash' })]
  const oct = balance({ accountId: 'k', date: '2026-10-01', amount: 100_000, source: 'Finance agent' })
  const nov = balance({ accountId: 'k', date: '2026-11-01', amount: 110_000 })
  const other = balance({ accountId: 'c', date: '2026-11-20', amount: 5_000 })
  const balances = [oct, other, nov]

  it('lists its Balances newest first, with who recorded each', () => {
    expect(balanceHistory('k', balances)).toEqual([nov, oct])
    expect(balanceHistory('k', balances).map(recordedBy)).toEqual(['You', 'Finance agent'])
  })

  it('corrects an entry’s amount in place, as Brandon’s', () => {
    expect(correctBalance(oct, { amount: '101,000', date: '2026-10-01' }, { accounts, balances, today })).toEqual({
      ok: true,
      balance: { id: 'k:2026-10-01', accountId: 'k', date: '2026-10-01', amount: 101_000 },
      replaces: oct,
      removes: undefined,
    })
  })

  it('moves an entry to another day, removing the old one and replacing one already on that day', () => {
    expect(correctBalance(oct, { amount: '99,000', date: '2026-09-15' }, { accounts, balances, today })).toEqual({
      ok: true,
      balance: { id: 'k:2026-09-15', accountId: 'k', date: '2026-09-15', amount: 99_000 },
      replaces: undefined,
      removes: oct,
    })
    const moved = correctBalance(oct, { amount: '99,000', date: '2026-11-01' }, { accounts, balances, today })
    expect(moved.ok && [moved.replaces, moved.removes]).toEqual([nov, oct])
  })

  it('refuses a future day or a bad amount, as recording does', () => {
    expect(correctBalance(oct, { amount: '5', date: '2026-11-27' }, { accounts, balances, today })).toEqual({
      ok: false,
      error: 'A balance can’t be dated in the future.',
    })
    expect(correctBalance(oct, { amount: 'x', date: '2026-10-01' }, { accounts, balances, today }).ok).toBe(false)
  })

  it('changes Net worth on the days after the entry', () => {
    const fixed = correctBalance(oct, { amount: '90,000', date: '2026-10-01' }, { accounts, balances, today })
    if (!fixed.ok) throw new Error(fixed.error)
    const after = [...balances.filter((b) => b.id !== fixed.balance.id), fixed.balance]
    expect(netWorthOn(accounts, after, '2026-10-15').netWorth).toBe(90_000)
    expect(
      netWorthOn(
        accounts,
        after.filter((b) => b.id !== nov.id),
        today,
      ).netWorth,
    ).toBe(95_000)
  })
})

describe('accountChanged', () => {
  const saved: Account = { id: 'a', name: 'Fidelity 401k', kind: 'retirement', heldAt: 'Fidelity' }
  const same = { name: 'Fidelity 401k', kind: 'retirement', heldAt: 'Fidelity', updateEvery: 1 } as const

  it('is false when the sheet saves what the Account already has, incl. its Kind’s default rhythm', () => {
    expect(accountChanged(saved, same)).toBe(false)
    expect(
      accountChanged(
        { ...saved, kind: 'property', updateEvery: undefined },
        { ...same, kind: 'property', updateEvery: 6 },
      ),
    ).toBe(false)
    expect(accountChanged({ ...saved, heldAt: undefined }, { name: saved.name, kind: 'retirement' })).toBe(false)
  })

  it('is true when the name, Kind, where it’s held or rhythm changes', () => {
    expect(accountChanged(saved, { ...same, name: 'Fidelity 401(k)' })).toBe(true)
    expect(accountChanged(saved, { ...same, kind: 'investments' })).toBe(true)
    expect(accountChanged(saved, { ...same, heldAt: undefined })).toBe(true)
    expect(accountChanged(saved, { ...same, updateEvery: 3 })).toBe(true)
  })
})

describe('accountLabel', () => {
  it('names an Account in messages, cut to 40 characters', () => {
    expect(accountLabel({ name: 'Fidelity 401k' })).toBe('Fidelity 401k')
    expect(accountLabel({ name: 'x'.repeat(50) })).toBe(`${'x'.repeat(39)}…`)
  })
})

describe('debtRatioLabel', () => {
  it('gives Debts as a share of Assets, rounded', () => {
    expect(debtRatioLabel(814_200, 301_720)).toBe('37% ratio')
    expect(debtRatioLabel(1_000, 5)).toBe('1% ratio')
    expect(debtRatioLabel(100, 250)).toBe('250% ratio')
  })
  it('gives nothing without both Assets and Debts', () => {
    expect(debtRatioLabel(0, 301_720)).toBeNull()
    expect(debtRatioLabel(814_200, 0)).toBeNull()
    expect(debtRatioLabel(-5, 10)).toBeNull()
  })
})

describe('accountMonthlyDelta', () => {
  const today = '2026-12-06'

  it('is the change since the Balance a month ago, good when an Asset grows', () => {
    const k401 = account({ id: 'k' })
    const balances = [
      balance({ accountId: 'k', date: '2026-11-01', amount: 206_240 }),
      balance({ accountId: 'k', date: '2026-12-01', amount: 208_420 }),
    ]
    expect(accountMonthlyDelta(k401, balances, today)).toEqual({ amount: 2_180, tone: 'good' })
  })

  const monthly = (kind: Account['kind'], before: number, now: number) =>
    accountMonthlyDelta(
      account({ id: 'x', kind }),
      [
        balance({ accountId: 'x', date: '2026-11-01', amount: before }),
        balance({ accountId: 'x', date: '2026-12-01', amount: now }),
      ],
      today,
    )

  it('is bad when an Asset falls', () => {
    expect(monthly('investments', 12_410, 12_000)).toEqual({ amount: -410, tone: 'bad' })
  })

  it('is good when a Debt is paid down and bad when it grows', () => {
    expect(monthly('debt', 281_620, 281_000)).toEqual({ amount: -620, tone: 'good' })
    expect(monthly('debt', 20_000, 20_300)).toEqual({ amount: 300, tone: 'bad' })
  })

  it('is flat across two Balances with the same amount', () => {
    expect(monthly('cash', 5_000, 5_000)).toEqual({ amount: 0, tone: 'flat' })
    expect(monthly('debt', 5_000, 5_000)).toEqual({ amount: 0, tone: 'flat' })
  })

  it('rounds to whole cents', () => {
    expect(monthly('cash', 100.1, 100.3)).toEqual({ amount: 0.2, tone: 'good' })
  })

  it('is none for an Account with no Balance recorded in the last month', () => {
    const loan = account({ id: 'l', kind: 'debt' })
    expect(
      accountMonthlyDelta(
        loan,
        [
          balance({ accountId: 'l', date: '2026-09-01', amount: 9_000 }),
          balance({ accountId: 'l', date: '2026-10-01', amount: 8_800 }),
        ],
        today,
      ),
    ).toBeNull()
  })

  it('is none with only a Balance from this month, or none at all', () => {
    const fresh = account({ id: 'n' })
    expect(
      accountMonthlyDelta(fresh, [balance({ accountId: 'n', date: '2026-11-20', amount: 1_000 })], today),
    ).toBeNull()
    expect(accountMonthlyDelta(fresh, [], today)).toBeNull()
  })

  it('is none for a Closed Account', () => {
    const old = account({ id: 'o', closedOn: '2026-12-02' })
    expect(
      accountMonthlyDelta(
        old,
        [
          balance({ accountId: 'o', date: '2026-11-01', amount: 1_000 }),
          balance({ accountId: 'o', date: '2026-12-01', amount: 1_200 }),
        ],
        today,
      ),
    ).toBeNull()
  })
})

describe('formatAccountDelta', () => {
  it('signs the change and marks it as a month', () => {
    expect(formatAccountDelta({ amount: 2_180, tone: 'good' })).toBe('+$2,180 (1M)')
    expect(formatAccountDelta({ amount: -410, tone: 'bad' })).toBe('-$410 (1M)')
    expect(formatAccountDelta({ amount: -620, tone: 'good' })).toBe('-$620 (1M)')
    expect(formatAccountDelta({ amount: 300, tone: 'bad' })).toBe('+$300 (1M)')
    expect(formatAccountDelta({ amount: 12.5, tone: 'good' })).toBe('+$12.50 (1M)')
  })

  it('shows no sign for no change', () => {
    expect(formatAccountDelta({ amount: 0, tone: 'flat' })).toBe('$0 (1M)')
  })

  it('shows only dots when amounts are hidden, with no sign or dollar', () => {
    expect(formatAccountDelta({ amount: -620, tone: 'good' }, true)).toBe('•••• (1M)')
    expect(formatAccountDelta({ amount: 2_180, tone: 'good' }, true)).toBe('•••• (1M)')
  })
})

describe('netWorthHistory parity', () => {
  it('matches netWorthOn across assets, debts, closed accounts, cents, and duplicate-day rows', () => {
    const accounts = [
      account({ id: 'a1', name: 'Checking', kind: 'cash' }),
      account({ id: 'a2', name: 'Old IRA', kind: 'retirement', closedOn: '2026-06-15' }),
      account({ id: 'd1', name: 'Mortgage', kind: 'debt' }),
    ]
    const balances = [
      balance({ accountId: 'a1', date: '2026-05-01', amount: 1000.1 }),
      balance({ accountId: 'a1', date: '2026-06-15', amount: 1500.2 }),
      balance({ accountId: 'a1', date: '2026-06-15', amount: 9999.99 }),
      balance({ accountId: 'a2', date: '2026-05-01', amount: 5000.05 }),
      balance({ accountId: 'd1', date: '2026-05-10', amount: 2000.05 }),
      balance({ accountId: 'gone', date: '2026-05-01', amount: 50000 }),
    ]
    const days = ['2026-07-01', '2026-05-01', '2026-05-10', '2026-06-14', '2026-06-15']
    const history = netWorthHistory(accounts, balances, days)
    expect(history).toEqual(
      [...days].sort().map((date) => ({ date, netWorth: netWorthOn(accounts, balances, date).netWorth })),
    )
  })
})
