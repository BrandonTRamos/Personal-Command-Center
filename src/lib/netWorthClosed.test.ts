import { describe, expect, it } from 'vitest'
import type { Account, Balance } from '../data/types'
import { checkAccount, checkClose, checkReopen, closedAccounts, closedLine, correctBalance, deleteAccountMessage, freshness, isClosed, needsUpdatingLabel, netWorthOn, offersReminder, recordBalance } from './netWorth'
import { netWorthChart } from './netWorthChart'

const account = (a: Partial<Account>): Account => ({ id: a.id ?? 'a', name: 'Fidelity 401k', kind: 'retirement', ...a })
const balance = (b: Pick<Balance, 'accountId' | 'date' | 'amount'> & Partial<Balance>): Balance => ({ id: `${b.accountId}:${b.date}`, ...b })

describe('a Closed Account', () => {
  const k401 = account({ id: 'k', name: 'Old 401k', closedOn: '2026-10-15' })
  const cash = account({ id: 'c', name: 'Checking', kind: 'cash' })
  const balances = [balance({ accountId: 'k', date: '2026-09-01', amount: 100_000 }), balance({ accountId: 'c', date: '2026-09-01', amount: 5_000 })]

  it('is Closed from its closing date on, and open before it', () => {
    expect(isClosed(k401, '2026-10-14')).toBe(false)
    expect(isClosed(k401, '2026-10-15')).toBe(true)
    expect(isClosed(k401, '2026-11-26')).toBe(true)
    expect(isClosed(cash, '2026-11-26')).toBe(false)
  })

  it('counts as nothing from its closing date on, leaving its group and subtotal', () => {
    const day = netWorthOn([k401, cash], balances, '2026-10-15')
    expect(day.netWorth).toBe(5_000)
    expect(day.assets).toBe(5_000)
    expect(day.groups.map((g) => g.kind)).toEqual(['cash'])
  })

  it('leaves Net worth on earlier days as it was', () => {
    const day = netWorthOn([k401, cash], balances, '2026-10-14')
    expect(day.netWorth).toBe(105_000)
    expect(day.groups.find((g) => g.kind === 'retirement')?.total).toBe(100_000)
  })
})

describe('closing an Account on the chart', () => {
  const today = '2026-11-26'
  it('stays level when a 401k is closed and its amount recorded on an IRA the same day', () => {
    const accounts = [account({ id: 'k', name: 'Old 401k', closedOn: '2026-11-01' }), account({ id: 'i', name: 'Rollover IRA' })]
    const balances = [
      balance({ accountId: 'k', date: '2026-10-01', amount: 120_000 }),
      balance({ accountId: 'i', date: '2026-11-01', amount: 120_000 }),
    ]
    expect(netWorthChart(accounts, balances, 'all', today)).toEqual([
      { date: '2026-10-01', netWorth: 120_000 },
      { date: '2026-11-01', netWorth: 120_000 },
      { date: today, netWorth: 120_000 },
    ])
  })

  it('drops on the closing day, not before it', () => {
    const accounts = [account({ id: 'k', closedOn: '2026-10-15' }), account({ id: 'c', name: 'Checking', kind: 'cash' })]
    const balances = [balance({ accountId: 'k', date: '2026-09-01', amount: 1_000 }), balance({ accountId: 'c', date: '2026-09-01', amount: 500 })]
    expect(netWorthChart(accounts, balances, 'all', today)).toEqual([
      { date: '2026-09-01', netWorth: 1_500 },
      { date: '2026-10-15', netWorth: 500 },
      { date: today, netWorth: 500 },
    ])
  })
})

describe('a Balance on a Closed Account', () => {
  const accounts = [account({ id: 'k', name: 'Old 401k', closedOn: '2026-10-15' })]
  const context = { accounts, balances: [], today: '2026-11-26' }

  it('is refused on or after the closing date, with a plain message', () => {
    const refused = { ok: false, error: 'Old 401k was closed on Oct 15. A balance can only be recorded for a day before then.' }
    expect(recordBalance({ accountId: 'k', amount: '100', date: '2026-10-15' }, context)).toEqual(refused)
    expect(recordBalance({ accountId: 'k', amount: '100', date: '2026-11-01' }, context)).toEqual(refused)
  })

  it('is still accepted for an earlier day, to fill in history', () => {
    expect(recordBalance({ accountId: 'k', amount: '100', date: '2026-10-14' }, context).ok).toBe(true)
  })

  it('can’t be moved in the history onto or past the closing date', () => {
    const old = balance({ accountId: 'k', date: '2026-10-01', amount: 100 })
    expect(correctBalance(old, { amount: '100', date: '2026-10-20' }, { ...context, balances: [old] }).ok).toBe(false)
  })
})

describe('staying current with Closed Accounts', () => {
  const today = '2026-11-26'
  const closed = account({ id: 'k', name: 'Old 401k', closedOn: '2026-06-01' })
  const empty = account({ id: 'e', name: 'Old savings', kind: 'cash', closedOn: '2026-11-01' })
  const balances = [balance({ accountId: 'k', date: '2026-01-01', amount: 100 })]

  it('never marks a Closed Account Out of date, even with an old Balance or none', () => {
    expect(freshness(closed, balances, today)).toBe('closed')
    expect(freshness(empty, balances, today)).toBe('closed')
  })

  it('never counts a Closed Account as needing an update', () => {
    expect(needsUpdatingLabel([closed, empty], balances, today)).toBeNull()
    expect(needsUpdatingLabel([closed, empty, account({ id: 'n', name: 'New' })], balances, today)).toBe('1 account needs updating')
  })

  it('offers the monthly reminder only while there are open Accounts', () => {
    expect(offersReminder([closed, empty], [], false)).toBe(false)
    expect(offersReminder([closed, account({ id: 'n', name: 'New' })], [], false)).toBe(true)
  })
})

describe('names and Closed Accounts', () => {
  const closed = account({ id: 'k', name: '401k', closedOn: '2026-06-01' })

  it('lets a new open Account reuse a Closed Account’s name', () => {
    expect(checkAccount({ name: '401K', kind: 'retirement' }, { accounts: [closed] }).ok).toBe(true)
  })

  it('lets a Closed Account be renamed to an open one’s name', () => {
    const open = account({ id: 'o', name: 'Rollover IRA' })
    expect(checkAccount({ name: 'rollover ira', kind: 'retirement' }, { accounts: [closed, open], id: 'k' }).ok).toBe(true)
  })

  it('still refuses an open Account named like another open one', () => {
    const open = account({ id: 'o', name: '401k' })
    expect(checkAccount({ name: '401k', kind: 'retirement' }, { accounts: [closed, open] })).toEqual({
      ok: false,
      error: 'You already have an account called 401k',
      existingId: 'o',
    })
  })

  it('counts a reopened Account again from its latest Balance', () => {
    const balances = [balance({ accountId: 'k', date: '2026-05-01', amount: 900 })]
    expect(netWorthOn([closed], balances, '2026-11-26').netWorth).toBe(0)
    expect(netWorthOn([{ ...closed, closedOn: undefined }], balances, '2026-11-26').netWorth).toBe(900)
  })

  it('reopens a Closed Account, refusing while another open Account has its name', () => {
    expect(checkReopen(closed, [closed])).toEqual({ ok: true })
    expect(checkReopen(closed, [closed, account({ id: 'o', name: ' 401K ' })])).toEqual({
      ok: false,
      error: 'You already have an open account called 401K. Rename one of them before reopening this one.',
    })
  })
})

describe('closing an Account', () => {
  const today = '2026-11-26'
  const k401 = account({ id: 'k', name: 'Old 401k' })
  const balances = [balance({ accountId: 'k', date: '2026-10-01', amount: 120_000 })]

  it('takes a closing date, today or earlier', () => {
    expect(checkClose(k401, today, { balances, today })).toEqual({ ok: true, closedOn: today })
    expect(checkClose(k401, '2026-10-02', { balances, today })).toEqual({ ok: true, closedOn: '2026-10-02' })
  })

  it('refuses a future day or one that isn’t a real day', () => {
    expect(checkClose(k401, '2026-11-27', { balances, today })).toEqual({ ok: false, error: 'An account can’t be closed on a future day.' })
    expect(checkClose(k401, '2026-02-30', { balances, today })).toEqual({ ok: false, error: 'The closing date should be a real day, like 2026-11-01.' })
  })

  it('refuses a day on or before a Balance it has, which would never count', () => {
    expect(checkClose(k401, '2026-10-01', { balances, today })).toEqual({
      ok: false,
      error: 'Old 401k has a balance on Oct 1. Close it after its last balance, or delete that balance first.',
    })
  })
})

describe('the Closed list', () => {
  const today = '2026-11-26'
  const accounts = [
    account({ id: 'a', name: 'Old savings', kind: 'cash', closedOn: '2026-03-01' }),
    account({ id: 'b', name: 'Checking', kind: 'cash' }),
    account({ id: 'c', name: 'Car loan', kind: 'debt', closedOn: '2026-09-15' }),
    account({ id: 'd', name: 'Old 401k', closedOn: '2025-12-31' }),
  ]

  it('lists the Closed Accounts, most recently closed first', () => {
    expect(closedAccounts(accounts, today).map((a) => a.name)).toEqual(['Car loan', 'Old savings', 'Old 401k'])
  })

  it('says when each was closed, with the year when it isn’t this year', () => {
    expect(closedLine(accounts[2], today)).toBe('Closed Sep 15')
    expect(closedLine(accounts[3], today)).toBe('Closed Dec 31, 2025')
  })
})

describe('deleting an Account', () => {
  it('says how many Balances go with it and that the chart will change', () => {
    const k = account({ name: ' Old 401k ' })
    expect(deleteAccountMessage(k, 12)).toBe('Old 401k and its 12 balances will be deleted. Your Net worth chart will change on every day they counted. This can’t be undone.')
    expect(deleteAccountMessage(k, 1)).toBe('Old 401k and its 1 balance will be deleted. Your Net worth chart will change on every day it counted. This can’t be undone.')
    expect(deleteAccountMessage(k, 0)).toBe('Old 401k will be deleted. It has no balances, so your Net worth chart won’t change. This can’t be undone.')
  })

  it('counts the days of Holdings that go with its Balances', () => {
    const k = account({ name: 'Brokerage' })
    expect(deleteAccountMessage(k, 12, 3)).toBe('Brokerage, its 12 balances and 3 days of Holdings will be deleted. Your Net worth chart will change on every day they counted. This can’t be undone.')
    expect(deleteAccountMessage(k, 1, 1)).toBe('Brokerage, its 1 balance and 1 day of Holdings will be deleted. Your Net worth chart will change on every day it counted. This can’t be undone.')
  })

  it('gives no number of days of Holdings while they aren’t known (still loading, or they couldn’t be loaded)', () => {
    const k = account({ name: 'Brokerage' })
    expect(deleteAccountMessage(k, 12, null)).toBe('Brokerage, its 12 balances and any Holdings kept with them will be deleted. Your Net worth chart will change on every day they counted. This can’t be undone.')
    expect(deleteAccountMessage(k, 1, null)).toBe('Brokerage, its 1 balance and any Holdings kept with it will be deleted. Your Net worth chart will change on every day it counted. This can’t be undone.')
    // Holdings only count with a Balance, so with none there are none to mention.
    expect(deleteAccountMessage(k, 0, null)).toBe('Brokerage will be deleted. It has no balances, so your Net worth chart won’t change. This can’t be undone.')
  })
})
