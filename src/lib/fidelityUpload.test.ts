import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Account, Balance, FidelityLink } from '../data/types'
import { readFidelityFile, type FidelityFile } from './fidelityFile'
import { checkUploadDay, choose, initialChoices, linkedAccount, offeredAccounts, planUpload, reviewHoldings, rowView, savedMessage, toggle, uploadWrites, type UploadContext } from './fidelityUpload'
import { FIDELITY_FILE } from './netWorth'
import { holdingsCount } from './holdings'

const TEXT = readFileSync(new URL('./fixtures/fidelity-positions-made-up.csv', import.meta.url), 'utf8')
const fileOf = (text: string): FidelityFile => {
  const read = readFidelityFile(text, 'positions.csv')
  if (!read.ok) throw new Error(read.error)
  return read
}
const FILE = fileOf(TEXT)
const DAY = '2026-11-26'
const TODAY = '2026-11-26'

const account = (id: string, name: string, kind: Account['kind'], extra: Partial<Account> = {}): Account => ({ id, name, kind, ...extra })
const ACCOUNTS: Account[] = [
  account('a401', '401k', 'retirement', { heldAt: 'Fidelity' }),
  account('aRoth', 'Roth IRA', 'retirement', { heldAt: 'Fidelity' }),
  account('aBrok', 'Brokerage', 'investments', { heldAt: 'Fidelity' }),
  account('aHsa', 'HSA', 'retirement'),
  account('aChecking', 'Checking', 'cash'),
  account('aHouse', 'House', 'property'),
  account('aMortgage', 'Mortgage', 'debt'),
  account('aOldIra', 'Traditional IRA', 'retirement', { closedOn: '2026-09-15' }),
  account('aJoint', 'Joint', 'investments'),
]
const bal = (accountId: string, date: string, amount: number, source?: string): Balance => ({ id: `${accountId}:${date}`, accountId, date, amount, ...(source ? { source } : {}) })
const BALANCES: Balance[] = [bal('aBrok', '2026-11-01', 10_000), bal('aRoth', '2026-11-01', 25_000), bal('aRoth', '2026-11-26', 26_000, 'Finance agent')]
const LINKS: FidelityLink[] = [
  { id: 'Z00000001', accountId: 'aBrok', name: 'Individual' },
  { id: 'Z00000099', accountId: 'aJoint', name: 'Joint WROS' },
]
const context = (extra: Partial<UploadContext> = {}): UploadContext => ({ accounts: ACCOUNTS, balances: BALANCES, links: LINKS, today: TODAY, ...extra })

const plan = (ctx = context(), file = FILE, day = DAY) => planUpload(file, day, ctx)
const numbers = (rows: { fidelity: { number: string } }[]) => rows.map((r) => r.fidelity.number)
const names = (accounts: Account[]) => accounts.map((a) => a.name)

describe('the day an upload is for', () => {
  it('is the file’s day, or the one picked when the file has none; a later day than today is refused', () => {
    expect(checkUploadDay('2026-11-26', TODAY)).toEqual({ ok: true, day: '2026-11-26' })
    expect(checkUploadDay('2025-03-31', TODAY)).toEqual({ ok: true, day: '2025-03-31' })
    expect(checkUploadDay('2026-11-27', TODAY)).toEqual({ ok: false, error: 'This file is for Nov 27, after today. Balances can’t be recorded for a future day.' })
    expect(checkUploadDay(null, TODAY)).toEqual({ ok: false, error: 'Pick the day this file was downloaded.' })
    expect(checkUploadDay('2026-02-30', TODAY)).toEqual({ ok: false, error: 'Pick the day this file was downloaded.' })
  })
})

describe('planning the review', () => {
  it('lists each readable Fidelity account; linked ones name their Account', () => {
    const p = plan()
    expect(p.day).toBe(DAY)
    expect(numbers(p.rows)).toEqual(['Z00000001', 'Z00000002', 'Z00000003', '88800401', 'Z00000005', 'Z00000006', 'Z00000007'])
    expect(p.rows.map((r) => r.linked?.name ?? null)).toEqual(['Brokerage', null, null, null, null, null, null])
  })

  it('skips an account that couldn’t be read or comes out negative, with the reason', () => {
    const broken = fileOf(TEXT.replace('$5365.20', 'n/a').replace('$612.00', '-$20000.00'))
    const p = plan(context(), broken)
    expect(p.skipped.map((s) => [s.fidelity.number, s.reason])).toEqual([
      ['Z00000001', 'Couldn’t read a value in this account'],
      ['Z00000003', 'Comes out negative'],
    ])
    expect(numbers(p.rows)).not.toContain('Z00000001')
  })

  it('skips a linked Account that is Closed on or before the file’s day, but not one Closed after it', () => {
    const links = [...LINKS, { id: 'Z00000007', accountId: 'aOldIra', name: 'Traditional IRA' }]
    const p = plan(context({ links }))
    expect(p.skipped.map((s) => [s.fidelity.number, s.reason])).toEqual([['Z00000007', 'Traditional IRA was closed on Sep 15']])
    const older = plan(context({ links }), FILE, '2026-09-14')
    expect(older.skipped).toEqual([])
    expect(older.rows.find((r) => r.fidelity.number === 'Z00000007')?.linked?.id).toBe('aOldIra')
  })

  it('lists linked open Accounts missing from the file as “Not in this file”', () => {
    expect(names(plan().notInFile)).toEqual(['Joint'])
    const closedJoint = ACCOUNTS.map((a) => (a.id === 'aJoint' ? { ...a, closedOn: '2026-10-01' } : a))
    expect(plan(context({ accounts: closedJoint })).notInFile).toEqual([])
  })

  it('treats a link to a deleted Account as no link', () => {
    const links = [{ id: 'Z00000002', accountId: 'gone', name: 'ROTH IRA' }]
    expect(linkedAccount(links[0], ACCOUNTS)).toBeUndefined()
    const p = plan(context({ links }))
    expect(p.rows.find((r) => r.fidelity.number === 'Z00000002')?.linked).toBeNull()
    expect(p.notInFile).toEqual([])
  })
})

describe('where each Fidelity account goes', () => {
  it('starts a linked row checked on its Account, and an unlinked one on an Account whose name matches ignoring case', () => {
    const p = plan()
    const choices = initialChoices(p, context())
    expect(choices['Z00000001']).toEqual({ accountId: 'aBrok', checked: true })
    expect(choices['Z00000002']).toEqual({ accountId: 'aRoth', checked: true })
    expect(choices['88800401']).toEqual({ accountId: null, checked: false })
  })

  it('doesn’t start on a matching Account that is Closed, of another Kind, or already linked', () => {
    const accounts = [...ACCOUNTS, account('aHealth', 'Health Savings Account', 'property'), account('aCash', 'Individual', 'cash')]
    const p = plan(context({ accounts }))
    const choices = initialChoices(p, context({ accounts }))
    expect(choices['Z00000007']).toEqual({ accountId: null, checked: false })
    expect(choices['Z00000003']).toEqual({ accountId: null, checked: false })
  })

  it('offers each open unlinked Retirement, Investments or Cash Account not picked on another row', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = initialChoices(p, ctx)
    // Roth IRA is picked on its own row; Brokerage and Joint are linked; House, Mortgage and the Closed IRA can't be.
    expect(names(offeredAccounts(choices, '88800401', ctx))).toEqual(['401k', 'Checking', 'HSA'])
    expect(names(offeredAccounts(choices, 'Z00000002', ctx))).toEqual(['401k', 'Checking', 'HSA', 'Roth IRA'])
    const picked = choose(p, choices, '88800401', 'a401', ctx)
    expect(names(offeredAccounts(picked, 'Z00000003', ctx))).toEqual(['Checking', 'HSA'])
  })

  it('checks a row when an Account is picked, and unchecks it when none is; a row with nowhere to go can’t be checked', () => {
    const ctx = context()
    const p = plan(ctx)
    let choices = initialChoices(p, ctx)
    expect(toggle(choices, '88800401', true)['88800401']).toEqual({ accountId: null, checked: false })
    choices = choose(p, choices, '88800401', 'a401', ctx)
    expect(choices['88800401']).toEqual({ accountId: 'a401', checked: true })
    choices = toggle(choices, '88800401', false)
    expect(choices['88800401']).toEqual({ accountId: 'a401', checked: false })
    choices = choose(p, choices, '88800401', null, ctx)
    expect(choices['88800401']).toEqual({ accountId: null, checked: false })
  })

  it('won’t pick an Account already linked or picked on another row', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = initialChoices(p, ctx)
    expect(choose(p, choices, '88800401', 'aBrok', ctx)).toBe(choices)
    expect(choose(p, choices, '88800401', 'aRoth', ctx)).toBe(choices)
    expect(choose(p, choices, '88800401', 'aHouse', ctx)).toBe(choices)
    expect(choose(p, choices, 'Z00000001', 'a401', ctx)).toBe(choices)
  })
})

describe('what a row shows', () => {
  const ctx = context()
  const p = plan(ctx)
  const choices = initialChoices(p, ctx)

  it('shows the new Balance’s change from the one in force that day', () => {
    expect(rowView(p, choices, 'Z00000001', ctx)).toMatchObject({ account: { id: 'aBrok' }, change: '+$2,327.05 since Nov 1', largeChange: false, replaces: undefined })
    const lower = context({ balances: [bal('aBrok', '2026-11-01', 12_400)] })
    expect(rowView(plan(lower), choices, 'Z00000001', lower).change).toBe('-$72.95 since Nov 1')
    const same = context({ balances: [bal('aBrok', '2026-11-01', 12_327.05)] })
    expect(rowView(plan(same), choices, 'Z00000001', same).change).toBe('No change')
    expect(rowView(p, choose(p, choices, '88800401', 'a401', ctx), '88800401', ctx).change).toBe('First balance')
    expect(rowView(p, choices, '88800401', ctx)).toMatchObject({ account: undefined, change: null, largeChange: false })
  })

  it('marks a row that replaces a Balance already recorded that day', () => {
    const view = rowView(p, choices, 'Z00000002', ctx)
    expect(view.replaces).toEqual(bal('aRoth', '2026-11-26', 26_000, 'Finance agent'))
    expect(view.replacesText).toBe('Replaces your Nov 26 balance of $26,000')
    expect(view.change).toBe('+$519.75 since Nov 26')
    expect(rowView(p, choices, 'Z00000002', ctx, true).replacesText).toBe('Replaces your Nov 26 balance of ••••')
  })

  it('marks “Large change” only past 25% and $1,000 of the Balance compared against', () => {
    const one = (base: number, total: string) => {
      const file = fileOf(['Account Number,Account Name,Symbol,Description,Quantity,Last Price,Current Value,Cost Basis Total', `Z00000001,Individual,A,A FUND,,,${total},`].join('\n'))
      const c = context({ balances: [bal('aBrok', '2026-11-01', base)] })
      const pl = plan(c, file)
      return rowView(pl, initialChoices(pl, c), 'Z00000001', c).largeChange
    }
    expect(one(10_000, '$12500.00')).toBe(false)
    expect(one(10_000, '$12500.01')).toBe(true)
    expect(one(10_000, '$7500.00')).toBe(false)
    expect(one(10_000, '$7499.99')).toBe(true)
    expect(one(2_000, '$3000.00')).toBe(false)
    expect(one(2_000, '$3000.01')).toBe(true)
    expect(one(0, '$5000.00')).toBe(false)
  })

  it('hides every dollar figure', () => {
    expect(rowView(p, choices, 'Z00000001', ctx, true)).toMatchObject({ total: '••••', change: '+•••• since Nov 1' })
    expect(rowView(p, choices, 'Z00000001', ctx).total).toBe('$12,327.05')
  })
})

describe('what Save writes', () => {
  it('writes, per checked row, the link and then the Balance for the file’s day recorded by “Fidelity file”', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = choose(p, initialChoices(p, ctx), '88800401', 'a401', ctx)
    const writes = uploadWrites(p, choices, ctx)
    expect(writes.map((w) => [w.number, w.account.id, w.link?.link ?? null, w.link?.exists ?? null, w.balance?.balance ?? null])).toEqual([
      // Already linked under the same name: only its Balance.
      ['Z00000001', 'aBrok', null, null, { id: 'aBrok:2026-11-26', accountId: 'aBrok', date: DAY, amount: 12_327.05, source: FIDELITY_FILE }],
      ['Z00000002', 'aRoth', { id: 'Z00000002', accountId: 'aRoth', name: 'ROTH IRA' }, false, { id: 'aRoth:2026-11-26', accountId: 'aRoth', date: DAY, amount: 26_519.75, source: FIDELITY_FILE }],
      ['88800401', 'a401', { id: '88800401', accountId: 'a401', name: 'MADE-UP CO 401(K) PLAN' }, false, { id: 'a401:2026-11-26', accountId: 'a401', date: DAY, amount: 191_397.94, source: FIDELITY_FILE }],
    ])
    expect(writes[1].balance?.replaces).toEqual(bal('aRoth', '2026-11-26', 26_000, 'Finance agent'))
    expect(savedMessage(writes, DAY, TODAY)).toBe('Updated 3 accounts from Fidelity · Nov 26')
  })

  it('ignores the swing check: a large change is only a mark', () => {
    const ctx = context({ balances: [bal('aBrok', '2026-11-01', 1)] })
    const p = plan(ctx)
    expect(uploadWrites(p, initialChoices(p, ctx), ctx)[0].balance?.balance.amount).toBe(12_327.05)
  })

  it('keeps the link of an unchecked row with an Account picked, but writes no Balance for it', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = toggle(choose(p, initialChoices(p, ctx), '88800401', 'a401', ctx), '88800401', false)
    const write = uploadWrites(p, choices, ctx).find((w) => w.number === '88800401')
    expect(write).toEqual({ number: '88800401', account: ACCOUNTS[0], link: { link: { id: '88800401', accountId: 'a401', name: 'MADE-UP CO 401(K) PLAN' }, exists: false } })
    expect(savedMessage(uploadWrites(p, toggle(initialChoices(p, ctx), 'Z00000002', false), ctx), DAY, TODAY)).toBe('Updated 1 account from Fidelity · Nov 26')
  })

  it('refreshes a link when Fidelity renamed the account, and replaces a link whose Account was deleted', () => {
    const links: FidelityLink[] = [
      { id: 'Z00000001', accountId: 'aBrok', name: 'INDIVIDUAL - TOD' },
      { id: 'Z00000002', accountId: 'gone', name: 'ROTH IRA' },
    ]
    const ctx = context({ links })
    const p = plan(ctx)
    const writes = uploadWrites(p, initialChoices(p, ctx), ctx)
    expect(writes.map((w) => w.link)).toEqual([
      { link: { id: 'Z00000001', accountId: 'aBrok', name: 'Individual' }, exists: true },
      { link: { id: 'Z00000002', accountId: 'aRoth', name: 'ROTH IRA' }, exists: true },
    ])
  })

  it('records an older file for its earlier day, and nothing for a row with nowhere to go', () => {
    const ctx = context()
    const p = plan(ctx, FILE, '2026-10-31')
    const writes = uploadWrites(p, initialChoices(p, ctx), ctx)
    expect(writes.map((w) => w.balance?.balance.id)).toEqual(['aBrok:2026-10-31', 'aRoth:2026-10-31'])
    expect(writes.every((w) => w.balance?.replaces === undefined)).toBe(true)
    expect(savedMessage(writes, '2026-10-31', TODAY)).toBe('Updated 2 accounts from Fidelity · Oct 31')
  })

  it('replaces that day’s Balances with a second file for the same day', () => {
    const first = context()
    const p1 = plan(first)
    const written = uploadWrites(p1, initialChoices(p1, first), first)
    const balances = [...BALANCES.filter((b) => !written.some((w) => w.balance?.balance.id === b.id)), ...written.flatMap((w) => (w.balance ? [w.balance.balance] : []))]
    const links = [...LINKS, ...written.flatMap((w) => (w.link ? [w.link.link] : []))]
    const second = context({ balances, links })
    const p2 = plan(second, fileOf(TEXT.replace('$1204.50', '$1304.50')))
    const again = uploadWrites(p2, initialChoices(p2, second), second)
    expect(again.map((w) => [w.balance?.balance.amount, w.balance?.replaces?.amount, w.link])).toEqual([
      [12_427.05, 12_327.05, undefined],
      [26_519.75, 26_519.75, undefined],
    ])
    // That day's Holdings are replaced too: the same id, the new file's rows and total, so they count against the new Balance.
    expect(again[0].holdings).toMatchObject({ record: { id: 'aBrok:2026-11-26', total: 12_427.05 }, exists: true })
    expect(again[0].holdings?.record.holdings[0]).toMatchObject({ name: 'HELD IN MONEY MARKET', value: 1_304.5 })
    const after = [...balances.filter((b) => !again.some((w) => w.balance?.balance.id === b.id)), ...again.flatMap((w) => (w.balance ? [w.balance.balance] : []))]
    expect(holdingsCount(again[0].holdings!.record, after)).toBe(true)
  })

  it('writes each checked row’s Holdings for the file’s day, adding up to its Balance; none for an unchecked row', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = toggle(choose(p, initialChoices(p, ctx), '88800401', 'a401', ctx), 'Z00000002', false)
    const writes = uploadWrites(p, choices, ctx)
    const brok = writes.find((w) => w.number === 'Z00000001')!
    const fidelity = FILE.accounts.find((a) => a.number === 'Z00000001')!
    expect(brok.holdings).toEqual({ record: { id: 'aBrok:2026-11-26', accountId: 'aBrok', date: DAY, total: 12_327.05, holdings: fidelity.holdings }, exists: false })
    expect(holdingsCount(brok.holdings!.record, [brok.balance!.balance])).toBe(true)
    expect(writes.find((w) => w.number === '88800401')?.holdings?.record.total).toBe(191_397.94)
    const unchecked = writes.find((w) => w.number === 'Z00000002')!
    expect([unchecked.holdings, unchecked.balance]).toEqual([undefined, undefined])
    // Nothing in a record names the Fidelity account.
    for (const w of writes) if (w.holdings) expect(JSON.stringify(w.holdings)).not.toMatch(/Z000|88800401/)
  })
})

describe('a row’s Holdings in the review', () => {
  it('lists each Holding with its symbol, quantity and value, in the file’s order', () => {
    expect(reviewHoldings(FILE.accounts[0])).toEqual([
      { name: 'HELD IN MONEY MARKET', symbol: 'SPAXX', quantity: null, value: '$1,204.50' },
      { name: 'FIDELITY 500 INDEX FUND', symbol: 'FXAIX', quantity: '25.5', value: '$5,365.20' },
      { name: 'ACME WIDGETS INC COM', symbol: 'ACME', quantity: '40', value: '$5,844.80' },
      { name: 'Pending activity', symbol: '', quantity: null, value: '-$87.45' },
    ])
    expect(reviewHoldings(FILE.accounts[1])[0].quantity).toBe('1,210.334')
  })

  it('hides quantities and values while amounts are hidden', () => {
    expect(reviewHoldings(FILE.accounts[0], true)[1]).toEqual({ name: 'FIDELITY 500 INDEX FUND', symbol: 'FXAIX', quantity: '••••', value: '••••' })
    expect(reviewHoldings(FILE.accounts[0], true)[0].quantity).toBeNull()
  })
})
