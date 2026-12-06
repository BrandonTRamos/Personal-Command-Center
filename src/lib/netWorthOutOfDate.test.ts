// Out of date and the monthly reminder (issue 03): update rhythms, which Accounts need updating and the task offer.
import { describe, expect, it } from 'vitest'
import type { Account, Balance, Task } from '../data/types'
import { ruleLabel, upcoming } from './repeat'
import { accountStatus, checkAccount, freshness, needsUpdatingLabel, netWorthOn, offersReminder, readReminderOff, reminderTask, rhythmOf, saveReminderOff, staleAge, staleBanner } from './netWorth'

const account = (a: Partial<Account>): Account => ({ id: a.id ?? 'a', name: 'Fidelity 401k', kind: 'retirement', ...a })
const balance = (b: Partial<Balance> & Pick<Balance, 'accountId' | 'date' | 'amount'>): Balance => ({ id: `${b.accountId}:${b.date}`, ...b })

describe('update rhythm', () => {
  it('is monthly by default, or every 6 months for Property, until one is set', () => {
    expect(rhythmOf(account({ kind: 'retirement' }))).toBe(1)
    expect(rhythmOf(account({ kind: 'debt' }))).toBe(1)
    expect(rhythmOf(account({ kind: 'property' }))).toBe(6)
    expect(rhythmOf(account({ kind: 'property', updateEvery: 12 }))).toBe(12)
    expect(rhythmOf(account({ kind: 'cash', updateEvery: 3 }))).toBe(3)
  })

  it('can be set to every 1, 3, 6 or 12 months and nothing else', () => {
    for (const every of [1, 3, 6, 12]) {
      expect(checkAccount({ name: 'House', kind: 'property', updateEvery: every }, { accounts: [] })).toEqual({
        ok: true,
        fields: { name: 'House', kind: 'property', updateEvery: every },
      })
    }
    for (const every of [0, 2, 24, '1', 1.5]) {
      expect(checkAccount({ name: 'House', kind: 'property', updateEvery: every }, { accounts: [] })).toEqual({
        ok: false,
        error: 'Update every must be 1, 3, 6 or 12 months',
      })
    }
  })
})

describe('freshness', () => {
  const today = '2026-11-26'
  const state = (a: Account, date: string) => freshness(a, [balance({ accountId: a.id, date, amount: 100 })], today)

  // Its latest Balance may be 35, 100, 190 or 380 days old; a day more and it's Out of date.
  it.each([
    [1, '2026-10-23', '2026-10-22', '2026-10-21'],
    [3, '2026-08-19', '2026-08-18', '2026-08-17'],
    [6, '2026-05-21', '2026-05-20', '2026-05-19'],
    [12, '2025-11-12', '2025-11-11', '2025-11-10'],
  ] as const)('every %i months: current up to the boundary, Out of date the day after', (every, before, boundary, after) => {
    const a = account({ id: 'x', updateEvery: every })
    expect(state(a, before)).toBe('current')
    expect(state(a, boundary)).toBe('current')
    expect(state(a, after)).toBe('out_of_date')
  })

  it('goes by the latest Balance and the Kind’s default rhythm', () => {
    const house = account({ id: 'h', kind: 'property' })
    const balances = [balance({ accountId: 'h', date: '2025-01-01', amount: 1 }), balance({ accountId: 'h', date: '2026-06-01', amount: 2 })]
    expect(freshness(house, balances, today)).toBe('current')
    expect(freshness(account({ id: 'h', kind: 'cash' }), balances, today)).toBe('out_of_date')
  })

  it('says an Account with no Balance yet has none, and ignores other Accounts’ Balances', () => {
    expect(freshness(account({ id: 'a' }), [balance({ accountId: 'b', date: today, amount: 1 })], today)).toBe('no_balance')
  })
})

describe('what needs updating', () => {
  const today = '2026-11-26'
  const accounts = [
    account({ id: 'k', name: '401k' }),
    account({ id: 'c', name: 'Checking', kind: 'cash' }),
    account({ id: 'h', name: 'House', kind: 'property' }),
    account({ id: 'n', name: 'New loan', kind: 'debt' }),
  ]
  const balances = [
    balance({ accountId: 'k', date: '2026-11-01', amount: 200_000 }),
    balance({ accountId: 'c', date: '2026-09-01', amount: 5_000, source: 'Finance agent' }),
    balance({ accountId: 'h', date: '2026-07-01', amount: 400_000 }),
  ]

  it('counts Out of date Accounts and ones with no Balance yet', () => {
    expect(needsUpdatingLabel(accounts, balances, today)).toBe('2 accounts need updating')
    expect(needsUpdatingLabel(accounts.slice(0, 2), balances, today)).toBe('1 account needs updating')
  })

  it('says nothing when none do', () => {
    expect(needsUpdatingLabel([accounts[0], accounts[2]], balances, today)).toBeNull()
    expect(needsUpdatingLabel([], [], today)).toBeNull()
  })

  it('marks an Out of date row with the words and its last Balance’s date', () => {
    expect(accountStatus(accounts[1], balances, today)).toEqual({ needsUpdate: true, text: 'Out of date · Updated Sep 1 by Finance agent' })
    expect(accountStatus(accounts[3], balances, today)).toEqual({ needsUpdate: true, text: 'No balance yet' })
    expect(accountStatus(accounts[0], balances, today)).toEqual({ needsUpdate: false, text: 'Updated Nov 1' })
  })

  it('still counts an Out of date Account toward Net worth at its last Balance', () => {
    expect(netWorthOn(accounts, balances, today).netWorth).toBe(605_000)
  })
})

const newAccount = (id: string, name: string) => account({ id, name, kind: 'cash' })

describe('the stale banner', () => {
  it('words an age in days under 45, months under a year, then years', () => {
    expect(staleAge(36)).toBe('36d')
    expect(staleAge(44)).toBe('44d')
    expect(staleAge(45)).toBe('2 mo')
    expect(staleAge(61)).toBe('2 mo')
    expect(staleAge(364)).toBe('12 mo')
    expect(staleAge(365)).toBe('1 yr')
    expect(staleAge(800)).toBe('2 yr')
  })

  const today = '2026-12-06'
  const loan = account({ id: 'sl', name: 'Student loan ', kind: 'debt' })
  const k401 = account({ id: 'k', name: '401k' })

  it('shows nothing when every open Account is current, whatever Closed ones look like', () => {
    const closed = account({ id: 'old', name: 'Old checking', kind: 'cash', closedOn: '2026-07-15' })
    const balances = [balance({ accountId: 'k', date: '2026-12-01', amount: 1 }), balance({ accountId: 'old', date: '2026-01-01', amount: 1 })]
    expect(staleBanner([k401, closed], balances, today)).toBeNull()
    expect(staleBanner([], [], today)).toBeNull()
  })

  it('names a single Out of date Account and how old its Balance is', () => {
    const balances = [balance({ accountId: 'k', date: '2026-12-01', amount: 1 }), balance({ accountId: 'sl', date: '2026-10-01', amount: 1 })]
    expect(staleBanner([k401, loan], balances, today)).toEqual({ count: 1, accountId: 'sl', label: 'Student loan out of date (2 mo)' })
    const recent = [balance({ accountId: 'sl', date: '2026-10-27', amount: 1 })]
    expect(staleBanner([loan], recent, today)?.label).toBe('Student loan out of date (40d)')
    const old = [balance({ accountId: 'sl', date: '2025-11-01', amount: 1 })]
    expect(staleBanner([loan], old, today)?.label).toBe('Student loan out of date (1 yr)')
  })

  it('names a single Account with no Balance yet', () => {
    const newLoan = account({ id: 'n', name: 'New loan', kind: 'debt' })
    const balances = [balance({ accountId: 'k', date: '2026-12-01', amount: 1 })]
    expect(staleBanner([k401, newLoan], balances, today)).toEqual({ count: 1, accountId: 'n', label: 'New loan has no balance yet' })
  })

  describe('with several to update', () => {
    const checking = account({ id: 'c', name: 'Checking', kind: 'cash' })
    const savings = account({ id: 's', name: 'Savings', kind: 'cash' })
    const ira = account({ id: 'i', name: 'IRA' })

    it('counts them and opens the one with the oldest Balance', () => {
      const balances = [balance({ accountId: 'sl', date: '2026-10-01', amount: 1 }), balance({ accountId: 'c', date: '2026-09-01', amount: 1 })]
      expect(staleBanner([loan, checking], balances, today)).toEqual({ count: 2, accountId: 'c', label: '2 accounts need updating' })
    })

    it('opens one with no Balance yet before any Out of date one', () => {
      const newLoan = account({ id: 'n', name: 'New loan', kind: 'debt' })
      const balances = [balance({ accountId: 'c', date: '2025-01-01', amount: 1 })]
      expect(staleBanner([checking, newLoan], balances, today)?.accountId).toBe('n')
    })

    it('breaks a tie on the same day by Kind, then by name', () => {
      const day = '2026-09-01'
      const balances = [savings, checking, ira].map((a) => balance({ accountId: a.id, date: day, amount: 1 }))
      expect(staleBanner([savings, checking, ira], balances, today)).toEqual({ count: 3, accountId: 'i', label: '3 accounts need updating' })
      expect(staleBanner([savings, checking], balances, today)?.accountId).toBe('c')
      expect(staleBanner([savings, newAccount('z', 'Zed'), newAccount('a2', 'Ace')], balances, today)?.accountId).toBe('a2')
    })
  })
})

describe('the monthly reminder', () => {
  const task = (t: Partial<Task>): Task => ({ id: 't', title: 'Update net worth', due: '2026-12-01', done: false, ...t })
  const accounts = [account({ id: 'k' })]

  it('is offered while there are Accounts and no open “Update net worth” task, unless turned down on this device', () => {
    expect(offersReminder(accounts, [], false)).toBe(true)
    expect(offersReminder([], [], false)).toBe(false)
    expect(offersReminder(accounts, [], true)).toBe(false)
    expect(offersReminder(accounts, [task({ title: '  update NET worth ' })], false)).toBe(false)
    // Waiting on someone is still open.
    expect(offersReminder(accounts, [task({ waitingSince: '2026-11-20T10:00:00Z' })], false)).toBe(false)
    expect(offersReminder(accounts, [task({ done: true }), task({ id: 'u', title: 'Update the budget' })], false)).toBe(true)
  })

  it('is an ordinary task due the 1st of next month, repeating monthly on the 1st from its due date', () => {
    const made = reminderTask('2026-11-26')
    expect(made).toEqual({ title: 'Update net worth', due: '2026-12-01', repeat: 'FREQ=MONTHLY;BYMONTHDAY=1', repeatFrom: 'due' })
    expect(upcoming(made.repeat!, made.due!, 3)).toEqual(['2026-12-01', '2027-01-01', '2027-02-01'])
    expect(ruleLabel(made.repeat!, made.repeatFrom)).toBe('Every month on the 1st')
    expect(made.source).toBeUndefined()
  })

  it('is due next month even on the 1st, and rolls over the year', () => {
    expect(reminderTask('2026-12-01').due).toBe('2027-01-01')
    expect(reminderTask('2026-12-31').due).toBe('2027-01-01')
    expect(reminderTask('2027-01-31').due).toBe('2027-02-01')
  })
})

describe('“Not now” on the reminder, kept on this device', () => {
  const memory = () => {
    const items = new Map<string, string>()
    return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) }
  }

  it('is off until turned down, then stays turned down', () => {
    const storage = memory()
    expect(readReminderOff(() => storage)).toBe(false)
    saveReminderOff(() => storage)
    expect(readReminderOff(() => storage)).toBe(true)
    expect(storage.getItem('cc-networth-reminder-off')).toBe('1')
  })

  it('still works when the browser won’t store it', () => {
    const blocked = () => {
      throw new Error('SecurityError')
    }
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') }, removeItem: () => {} }
    expect(readReminderOff(blocked)).toBe(false)
    expect(() => saveReminderOff(blocked)).not.toThrow()
    expect(() => saveReminderOff(() => full)).not.toThrow()
  })
})
