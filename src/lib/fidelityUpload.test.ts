import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Account, Balance, FidelityLink } from '../data/types'
import { readFidelityFile, type FidelityFile } from './fidelityFile'
import {
  checkUploadDay,
  choose,
  editNew,
  guessKind,
  reviewErrors,
  initialChoices,
  linkedAccount,
  offeredAccounts,
  planUpload,
  reviewHoldings,
  rowView,
  savedMessage,
  toggle,
  uploadWrites,
  type Choices,
  type UploadContext,
  type UploadWrite,
} from './fidelityUpload'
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

const account = (id: string, name: string, kind: Account['kind'], extra: Partial<Account> = {}): Account => ({
  id,
  name,
  kind,
  ...extra,
})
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
const bal = (accountId: string, date: string, amount: number, source?: string): Balance => ({
  id: `${accountId}:${date}`,
  accountId,
  date,
  amount,
  ...(source ? { source } : {}),
})
const BALANCES: Balance[] = [
  bal('aBrok', '2026-11-01', 10_000),
  bal('aRoth', '2026-11-01', 25_000),
  bal('aRoth', '2026-11-26', 26_000, 'Finance agent'),
]
const LINKS: FidelityLink[] = [
  { id: 'Z00000001', accountId: 'aBrok', name: 'Individual' },
  { id: 'Z00000099', accountId: 'aJoint', name: 'Joint WROS' },
]
const context = (extra: Partial<UploadContext> = {}): UploadContext => ({
  accounts: ACCOUNTS,
  balances: BALANCES,
  links: LINKS,
  today: TODAY,
  ...extra,
})

const plan = (ctx = context(), file = FILE, day = DAY) => planUpload(file, day, ctx)
const numbers = (rows: { fidelity: { number: string } }[]) => rows.map((r) => r.fidelity.number)
const names = (accounts: Account[]) => accounts.map((a) => a.name)
const to = (accountId: string) => ({ to: 'account' as const, accountId })

describe('the day an upload is for', () => {
  it('is the file’s day, or the one picked when the file has none; a later day than today is refused', () => {
    expect(checkUploadDay('2026-11-26', TODAY)).toEqual({ ok: true, day: '2026-11-26' })
    expect(checkUploadDay('2025-03-31', TODAY)).toEqual({ ok: true, day: '2025-03-31' })
    expect(checkUploadDay('2026-11-27', TODAY)).toEqual({
      ok: false,
      error: 'This file is for Nov 27, after today. Balances can’t be recorded for a future day.',
    })
    expect(checkUploadDay(null, TODAY)).toEqual({ ok: false, error: 'Pick the day this file was downloaded.' })
    expect(checkUploadDay('2026-02-30', TODAY)).toEqual({ ok: false, error: 'Pick the day this file was downloaded.' })
  })
})

describe('planning the review', () => {
  it('lists each readable Fidelity account; linked ones name their Account', () => {
    const p = plan()
    expect(p.day).toBe(DAY)
    expect(numbers(p.rows)).toEqual([
      'Z00000001',
      'Z00000002',
      'Z00000003',
      '88800401',
      'Z00000005',
      'Z00000006',
      'Z00000007',
    ])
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
    expect(p.skipped.map((s) => [s.fidelity.number, s.reason])).toEqual([
      ['Z00000007', 'Traditional IRA was closed on Sep 15'],
    ])
    const older = plan(context({ links }), FILE, '2026-09-14')
    expect(older.skipped).toEqual([])
    expect(older.rows.find((r) => r.fidelity.number === 'Z00000007')?.linked?.id).toBe('aOldIra')
  })

  it('skips a linked Account whose Kind was changed to one that can’t take a file, saying how to fix it', () => {
    const links = [...LINKS, { id: 'Z00000002', accountId: 'aRoth', name: 'ROTH IRA' }]
    const accounts = ACCOUNTS.map((a) => (a.id === 'aRoth' ? { ...a, kind: 'property' as const } : a))
    const ctx = context({ links, accounts })
    const p = plan(ctx)
    expect(p.skipped.map((s) => [s.fidelity.number, s.reason])).toEqual([
      [
        'Z00000002',
        'Roth IRA is a Property account now. Change its Kind, or remove its Fidelity link, to record it from a file',
      ],
    ])
    expect(numbers(p.rows)).not.toContain('Z00000002')
    expect(uploadWrites(p, initialChoices(p, ctx), ctx).some((w) => w.account?.id === 'aRoth')).toBe(false)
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
  it('starts a linked row checked on its Account, an unlinked one on an Account whose name matches ignoring case, else on New account', () => {
    const p = plan()
    const choices = initialChoices(p, context())
    expect(choices['Z00000001']).toEqual({ to: 'account', accountId: 'aBrok', checked: true })
    expect(choices['Z00000002']).toEqual({ to: 'account', accountId: 'aRoth', checked: true })
    // A new Account: Fidelity's name, held at Fidelity (on Save), and a Kind guessed from the name; checked.
    expect(choices['88800401']).toEqual({
      to: 'new',
      name: 'MADE-UP CO 401(K) PLAN',
      kind: 'retirement',
      checked: true,
    })
    expect(choices['Z00000005']).toEqual({
      to: 'new',
      name: 'Cash Management (Individual)',
      kind: 'cash',
      checked: true,
    })
    expect(choices['Z00000003']).toEqual({
      to: 'new',
      name: 'Health Savings Account',
      kind: 'investments',
      checked: true,
    })
  })

  it('doesn’t start on a matching Account that is Closed, of another Kind, or already linked', () => {
    const accounts = [
      ...ACCOUNTS,
      account('aHealth', 'Health Savings Account', 'property'),
      account('aCash', 'Individual', 'cash'),
    ]
    const p = plan(context({ accounts }))
    const choices = initialChoices(p, context({ accounts }))
    expect(choices['Z00000007']).toMatchObject({ to: 'new', name: 'Traditional IRA' })
    expect(choices['Z00000003']).toMatchObject({ to: 'new', name: 'Health Savings Account' })
  })

  it('offers each open unlinked Retirement, Investments or Cash Account not picked on another row', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = initialChoices(p, ctx)
    // Roth IRA is picked on its own row; Brokerage and Joint are linked; House, Mortgage and the Closed IRA can't be.
    expect(names(offeredAccounts(choices, '88800401', ctx))).toEqual(['401k', 'Checking', 'HSA'])
    expect(names(offeredAccounts(choices, 'Z00000002', ctx))).toEqual(['401k', 'Checking', 'HSA', 'Roth IRA'])
    const picked = choose(p, choices, '88800401', to('a401'), ctx)
    expect(names(offeredAccounts(picked, 'Z00000003', ctx))).toEqual(['Checking', 'HSA'])
  })

  it('checks a row when an Account or New account is picked; an ignored row can’t be checked', () => {
    const ctx = context()
    const p = plan(ctx)
    let choices = initialChoices(p, ctx)
    choices = choose(p, choices, '88800401', to('a401'), ctx)
    expect(choices['88800401']).toEqual({ to: 'account', accountId: 'a401', checked: true })
    choices = toggle(choices, '88800401', false)
    expect(choices['88800401']).toEqual({ to: 'account', accountId: 'a401', checked: false })
    choices = choose(p, choices, '88800401', { to: 'ignore' }, ctx)
    expect(choices['88800401']).toEqual({ to: 'ignore', checked: false })
    expect(toggle(choices, '88800401', true)['88800401']).toEqual({ to: 'ignore', checked: false })
    choices = choose(p, choices, '88800401', { to: 'new' }, ctx)
    expect(choices['88800401']).toEqual({
      to: 'new',
      name: 'MADE-UP CO 401(K) PLAN',
      kind: 'retirement',
      checked: true,
    })
  })

  it('won’t pick an Account already linked or picked on another row, or change a linked row', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = initialChoices(p, ctx)
    expect(choose(p, choices, '88800401', to('aBrok'), ctx)).toBe(choices)
    expect(choose(p, choices, '88800401', to('aRoth'), ctx)).toBe(choices)
    expect(choose(p, choices, '88800401', to('aHouse'), ctx)).toBe(choices)
    expect(choose(p, choices, 'Z00000001', to('a401'), ctx)).toBe(choices)
    expect(choose(p, choices, 'Z00000001', { to: 'ignore' }, ctx)).toBe(choices)
    expect(choose(p, choices, 'Z00000001', { to: 'new' }, ctx)).toBe(choices)
  })
})

describe('what a row shows', () => {
  const ctx = context()
  const p = plan(ctx)
  const choices = initialChoices(p, ctx)

  it('shows the new Balance’s change from the one in force that day', () => {
    expect(rowView(p, choices, 'Z00000001', ctx)).toMatchObject({
      account: { id: 'aBrok' },
      change: '+$2,327.05 since Nov 1',
      largeChange: false,
      replaces: undefined,
    })
    const lower = context({ balances: [bal('aBrok', '2026-11-01', 12_400)] })
    expect(rowView(plan(lower), choices, 'Z00000001', lower).change).toBe('-$72.95 since Nov 1')
    const same = context({ balances: [bal('aBrok', '2026-11-01', 12_327.05)] })
    expect(rowView(plan(same), choices, 'Z00000001', same).change).toBe('No change')
    expect(rowView(p, choose(p, choices, '88800401', to('a401'), ctx), '88800401', ctx).change).toBe('First balance')
    expect(rowView(p, choices, '88800401', ctx)).toMatchObject({
      account: undefined,
      change: 'First balance',
      largeChange: false,
    })
    expect(rowView(p, choose(p, choices, '88800401', { to: 'ignore' }, ctx), '88800401', ctx)).toMatchObject({
      account: undefined,
      change: null,
      largeChange: false,
    })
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
      const file = fileOf(
        [
          'Account Number,Account Name,Symbol,Description,Quantity,Last Price,Current Value,Cost Basis Total',
          `Z00000001,Individual,A,A FUND,,,${total},`,
        ].join('\n'),
      )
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

/** Every new row unchecked: only Accounts Brandon already has are written. */
/** How saving went when every write saved. */
const allSaved = (writes: UploadWrite[]) => {
  const recorded = writes.filter((w) => w.balance).length
  return { planned: recorded, recorded, failed: [] }
}
const existingOnly = (choices: Choices): Choices =>
  Object.fromEntries(Object.entries(choices).map(([n, c]) => [n, c.to === 'new' ? { ...c, checked: false } : c]))
/** Ids for new Accounts, in the order they're made. */
const ids = () => {
  let n = 0
  return () => `new-${++n}`
}
/** The context after `writes` have saved: new Accounts, links and Balances in place. */
const afterSave = (ctx: UploadContext, writes: UploadWrite[]): UploadContext => {
  const recorded = writes.flatMap((w) => (w.balance ? [w.balance.balance] : []))
  const linked = writes.flatMap((w) => (w.link ? [w.link.link] : []))
  return {
    ...ctx,
    accounts: [...ctx.accounts, ...writes.flatMap((w) => (w.createAccount && w.account ? [w.account] : []))],
    links: [...ctx.links.filter((l) => !linked.some((n) => n.id === l.id)), ...linked],
    balances: [...ctx.balances.filter((b) => !recorded.some((r) => r.id === b.id)), ...recorded],
  }
}

describe('what Save writes', () => {
  it('writes, per checked row, the link and then the Balance for the file’s day recorded by “Fidelity file”', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = existingOnly(choose(p, initialChoices(p, ctx), '88800401', to('a401'), ctx))
    const writes = uploadWrites(p, choices, ctx)
    expect(
      writes.map((w) => [
        w.number,
        w.account?.id,
        w.link?.link ?? null,
        w.link?.exists ?? null,
        w.balance?.balance ?? null,
      ]),
    ).toEqual([
      // Already linked under the same name: only its Balance.
      [
        'Z00000001',
        'aBrok',
        null,
        null,
        { id: 'aBrok:2026-11-26', accountId: 'aBrok', date: DAY, amount: 12_327.05, source: FIDELITY_FILE },
      ],
      [
        'Z00000002',
        'aRoth',
        { id: 'Z00000002', accountId: 'aRoth', name: 'ROTH IRA' },
        false,
        { id: 'aRoth:2026-11-26', accountId: 'aRoth', date: DAY, amount: 26_519.75, source: FIDELITY_FILE },
      ],
      [
        '88800401',
        'a401',
        { id: '88800401', accountId: 'a401', name: 'MADE-UP CO 401(K) PLAN' },
        false,
        { id: 'a401:2026-11-26', accountId: 'a401', date: DAY, amount: 191_397.94, source: FIDELITY_FILE },
      ],
    ])
    expect(writes.some((w) => w.createAccount)).toBe(false)
    expect(writes[1].balance?.replaces).toEqual(bal('aRoth', '2026-11-26', 26_000, 'Finance agent'))
    expect(savedMessage(allSaved(writes), DAY, TODAY)).toBe('Updated 3 accounts from Fidelity · Nov 26')
  })

  it('makes a checked New account first, held at Fidelity with its Kind’s update rhythm, then its link and its first Balance', () => {
    const ctx = context()
    const p = plan(ctx)
    let choices = existingOnly(initialChoices(p, ctx))
    choices = toggle(editNew(choices, 'Z00000003', { name: 'Fidelity HSA', kind: 'retirement' }), 'Z00000003', true)
    choices = toggle(choices, 'Z00000005', true)
    const writes = uploadWrites(p, choices, ctx, ids())
    // Each new Account's first Balance comes with that day's Holdings (checked in the Holdings tests below).
    expect(writes.filter((w) => w.createAccount).map((w) => [w.holdings?.record.id, w.holdings?.record.total])).toEqual(
      [
        ['new-1:2026-11-26', 11_307.1],
        ['new-2:2026-11-26', 4_172.36],
      ],
    )
    expect(writes.filter((w) => w.createAccount).map(({ holdings: _h, ...w }) => w)).toEqual([
      {
        number: 'Z00000003',
        account: { id: 'new-1', name: 'Fidelity HSA', kind: 'retirement', heldAt: 'Fidelity' },
        createAccount: true,
        link: { link: { id: 'Z00000003', accountId: 'new-1', name: 'Health Savings Account' }, exists: false },
        balance: {
          balance: { id: 'new-1:2026-11-26', accountId: 'new-1', date: DAY, amount: 11_307.1, source: FIDELITY_FILE },
          replaces: undefined,
        },
      },
      {
        number: 'Z00000005',
        account: { id: 'new-2', name: 'Cash Management (Individual)', kind: 'cash', heldAt: 'Fidelity' },
        createAccount: true,
        link: { link: { id: 'Z00000005', accountId: 'new-2', name: 'Cash Management (Individual)' }, exists: false },
        balance: {
          balance: { id: 'new-2:2026-11-26', accountId: 'new-2', date: DAY, amount: 4_172.36, source: FIDELITY_FILE },
          replaces: undefined,
        },
      },
    ])
    expect(savedMessage(allSaved(writes), DAY, TODAY)).toBe('Updated 4 accounts from Fidelity · Nov 26')
  })

  it('creates nothing for an unchecked New account, and nothing while a row’s name is refused', () => {
    const ctx = context()
    const p = plan(ctx)
    expect(
      uploadWrites(p, existingOnly(initialChoices(p, ctx)), ctx, ids()).filter((w) => w.number === 'Z00000003'),
    ).toEqual([])
    const clash = editNew(initialChoices(p, ctx), 'Z00000003', { name: 'Checking' })
    expect(uploadWrites(p, clash, ctx, ids()).filter((w) => w.number === 'Z00000003')).toEqual([])
  })

  it('remembers Ignore by Fidelity account number with Fidelity’s name, and writes no Account or Balance for it', () => {
    const links: FidelityLink[] = [...LINKS, { id: 'Z00000006', accountId: 'gone', name: 'RHRP' }]
    const ctx = context({ links })
    const p = plan(ctx)
    let choices = existingOnly(initialChoices(p, ctx))
    choices = choose(p, choose(p, choices, 'Z00000006', { to: 'ignore' }, ctx), 'Z00000007', { to: 'ignore' }, ctx)
    const writes = uploadWrites(p, choices, ctx, ids()).filter(
      (w) => w.number === 'Z00000006' || w.number === 'Z00000007',
    )
    expect(writes).toEqual([
      { number: 'Z00000006', link: { link: { id: 'Z00000006', ignored: true, name: 'RHRP®' }, exists: true } },
      {
        number: 'Z00000007',
        link: { link: { id: 'Z00000007', ignored: true, name: 'Traditional IRA' }, exists: false },
      },
    ])
    expect(savedMessage(allSaved(writes), DAY, TODAY)).toBe('Remembered your choices · no balances recorded')
  })

  it('leaves an ignored account out of later uploads and lists it at the bottom; a second upload needs no setup', () => {
    const ctx = context()
    const p = plan(ctx)
    let choices = initialChoices(p, ctx)
    choices = choose(p, choices, '88800401', to('a401'), ctx)
    choices = choose(p, choices, 'Z00000006', { to: 'ignore' }, ctx)
    const first = uploadWrites(p, choices, ctx, ids())
    const later = afterSave(ctx, first)
    const p2 = plan(later, fileOf(TEXT.replace('$1204.50', '$1304.50')))
    expect(p2.ignored.map((f) => [f.number, f.name])).toEqual([['Z00000006', 'RHRP®']])
    expect(numbers(p2.rows)).toEqual(['Z00000001', 'Z00000002', 'Z00000003', '88800401', 'Z00000005', 'Z00000007'])
    // Every row is linked now: no New account, nothing to pick.
    expect(p2.rows.every((r) => r.linked)).toBe(true)
    const again = uploadWrites(p2, initialChoices(p2, later), later, ids())
    expect(again.some((w) => w.createAccount || w.link)).toBe(false)
    expect(again.map((w) => [w.account?.name, w.balance?.balance.amount, w.balance?.replaces?.amount])).toEqual([
      ['Brokerage', 12_427.05, 12_327.05],
      ['Roth IRA', 26_519.75, 26_519.75],
      ['Health Savings Account', 11_307.1, 11_307.1],
      ['401k', 191_397.94, 191_397.94],
      ['Cash Management (Individual)', 4_172.36, 4_172.36],
      ['Traditional IRA', 1_787.7, 1_787.7],
    ])
  })

  it('ignores the swing check: a large change is only a mark', () => {
    const ctx = context({ balances: [bal('aBrok', '2026-11-01', 1)] })
    const p = plan(ctx)
    expect(uploadWrites(p, initialChoices(p, ctx), ctx)[0].balance?.balance.amount).toBe(12_327.05)
  })

  it('keeps the link of an unchecked row with an Account picked, but writes no Balance for it', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = toggle(choose(p, initialChoices(p, ctx), '88800401', to('a401'), ctx), '88800401', false)
    const write = uploadWrites(p, choices, ctx).find((w) => w.number === '88800401')
    expect(write).toEqual({
      number: '88800401',
      account: ACCOUNTS[0],
      link: { link: { id: '88800401', accountId: 'a401', name: 'MADE-UP CO 401(K) PLAN' }, exists: false },
    })
    expect(
      savedMessage(
        allSaved(uploadWrites(p, toggle(existingOnly(initialChoices(p, ctx)), 'Z00000002', false), ctx)),
        DAY,
        TODAY,
      ),
    ).toBe('Updated 1 account from Fidelity · Nov 26')
  })

  it('refreshes a link when Fidelity renamed the account, and replaces a link whose Account was deleted', () => {
    const links: FidelityLink[] = [
      { id: 'Z00000001', accountId: 'aBrok', name: 'INDIVIDUAL - TOD' },
      { id: 'Z00000002', accountId: 'gone', name: 'ROTH IRA' },
    ]
    const ctx = context({ links })
    const p = plan(ctx)
    const writes = uploadWrites(p, existingOnly(initialChoices(p, ctx)), ctx)
    expect(writes.map((w) => w.link)).toEqual([
      { link: { id: 'Z00000001', accountId: 'aBrok', name: 'Individual' }, exists: true },
      { link: { id: 'Z00000002', accountId: 'aRoth', name: 'ROTH IRA' }, exists: true },
    ])
  })

  it('refreshes Fidelity’s name on ignored and skipped links too, writing only the name and only when it changed', () => {
    const links: FidelityLink[] = [
      ...LINKS,
      { id: 'Z00000006', ignored: true, name: 'RHRP' },
      { id: 'Z00000007', accountId: 'aOldIra', name: 'TRADITIONAL IRA' },
      { id: 'Z00000003', accountId: 'aHouse', name: 'Health Savings Account' },
    ]
    const ctx = context({ links })
    const p = plan(ctx)
    expect(p.ignored.map((f) => f.number)).toEqual(['Z00000006'])
    expect(p.skipped.map((s) => s.fidelity.number)).toEqual(['Z00000003', 'Z00000007'])
    const writes = uploadWrites(p, existingOnly(initialChoices(p, ctx)), ctx)
    const refreshed = writes.filter((w) => ['Z00000003', 'Z00000006', 'Z00000007'].includes(w.number))
    // Z00000003's name is unchanged, so nothing is written for it.
    expect(refreshed).toEqual([
      { number: 'Z00000006', link: { link: { id: 'Z00000006', ignored: true, name: 'RHRP®' }, exists: true } },
      {
        number: 'Z00000007',
        link: { link: { id: 'Z00000007', accountId: 'aOldIra', name: 'Traditional IRA' }, exists: true },
      },
    ])
    expect(savedMessage(allSaved(writes), DAY, TODAY)).toBe('Updated 2 accounts from Fidelity · Nov 26')
  })

  it('records an older file for its earlier day', () => {
    const ctx = context()
    const p = plan(ctx, FILE, '2026-10-31')
    const writes = uploadWrites(p, existingOnly(initialChoices(p, ctx)), ctx)
    expect(writes.map((w) => w.balance?.balance.id)).toEqual(['aBrok:2026-10-31', 'aRoth:2026-10-31'])
    expect(writes.every((w) => w.balance?.replaces === undefined)).toBe(true)
    expect(savedMessage(allSaved(writes), '2026-10-31', TODAY)).toBe('Updated 2 accounts from Fidelity · Oct 31')
  })

  it('replaces that day’s Balances and Holdings with a second file for the same day', () => {
    const first = context()
    const p1 = plan(first)
    const written = uploadWrites(p1, existingOnly(initialChoices(p1, first)), first)
    const balances = [
      ...BALANCES.filter((b) => !written.some((w) => w.balance?.balance.id === b.id)),
      ...written.flatMap((w) => (w.balance ? [w.balance.balance] : [])),
    ]
    const links = [...LINKS, ...written.flatMap((w) => (w.link ? [w.link.link] : []))]
    const second = context({ balances, links })
    const p2 = plan(second, fileOf(TEXT.replace('$1204.50', '$1304.50')))
    const again = uploadWrites(p2, existingOnly(initialChoices(p2, second)), second)
    expect(again.map((w) => [w.balance?.balance.amount, w.balance?.replaces?.amount, w.link])).toEqual([
      [12_427.05, 12_327.05, undefined],
      [26_519.75, 26_519.75, undefined],
    ])
    // That day's Holdings are replaced too: the same id, the new file's rows and total, so they count against the new Balance.
    expect(again[0].holdings).toMatchObject({ record: { id: 'aBrok:2026-11-26', total: 12_427.05 }, exists: true })
    expect(again[0].holdings?.record.holdings[0]).toMatchObject({ name: 'HELD IN MONEY MARKET', value: 1_304.5 })
    const after = [
      ...balances.filter((b) => !again.some((w) => w.balance?.balance.id === b.id)),
      ...again.flatMap((w) => (w.balance ? [w.balance.balance] : [])),
    ]
    expect(holdingsCount(again[0].holdings!.record, after)).toBe(true)
  })

  it('writes each checked row’s Holdings for the file’s day, adding up to its Balance; none for an unchecked row', () => {
    const ctx = context()
    const p = plan(ctx)
    const choices = toggle(
      existingOnly(choose(p, initialChoices(p, ctx), '88800401', to('a401'), ctx)),
      'Z00000002',
      false,
    )
    const writes = uploadWrites(p, choices, ctx)
    const brok = writes.find((w) => w.number === 'Z00000001')!
    const fidelity = FILE.accounts.find((a) => a.number === 'Z00000001')!
    expect(brok.holdings).toEqual({
      record: { id: 'aBrok:2026-11-26', accountId: 'aBrok', date: DAY, total: 12_327.05, holdings: fidelity.holdings },
      exists: false,
    })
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
    expect(
      reviewHoldings(FILE.accounts[0]).map(({ name, symbol, quantity, value }) => ({ name, symbol, quantity, value })),
    ).toEqual([
      { name: 'HELD IN MONEY MARKET', symbol: 'SPAXX', quantity: null, value: '$1,204.50' },
      { name: 'FIDELITY 500 INDEX FUND', symbol: 'FXAIX', quantity: '25.5', value: '$5,365.20' },
      { name: 'ACME WIDGETS INC COM', symbol: 'ACME', quantity: '40', value: '$5,844.80' },
      { name: 'Pending activity', symbol: '', quantity: null, value: '-$87.45' },
    ])
    expect(reviewHoldings(FILE.accounts[1])[0].quantity).toBe('1,210.334')
    // The same line as the Account sheet's: its share of the account and its gain.
    expect(reviewHoldings(FILE.accounts[0])[2]).toMatchObject({
      share: '47.4%',
      gain: { text: '-$187.40', loss: true },
    })
  })

  it('hides quantities and values while amounts are hidden, with the Account sheet’s dots', () => {
    expect(reviewHoldings(FILE.accounts[0], true)[1]).toMatchObject({
      name: 'FIDELITY 500 INDEX FUND',
      symbol: 'FXAIX',
      quantity: '••••',
      value: '••••',
    })
    expect(reviewHoldings(FILE.accounts[0], true)[0].quantity).toBeNull()
  })
})

describe('a new Account for a Fidelity account', () => {
  it('guesses the Kind from Fidelity’s name, ignoring case', () => {
    expect(guessKind('MADE-UP CO 401(K) PLAN')).toBe('retirement')
    expect(guessKind('Hospital 403b')).toBe('retirement')
    expect(guessKind('Traditional ira')).toBe('retirement')
    expect(guessKind('ROTH CONTRIBUTORY')).toBe('retirement')
    expect(guessKind('hsa')).toBe('retirement')
    expect(guessKind('Cash Management (Individual)')).toBe('cash')
    expect(guessKind('Individual')).toBe('investments')
    expect(guessKind('Health Savings Account')).toBe('investments')
  })
})

describe('a new Account’s name and Kind on its row', () => {
  const ctx = context()
  const p = plan(ctx)
  const start = initialChoices(p, ctx)

  it('can be changed before saving; its Kind is Retirement, Investments or Cash', () => {
    const edited = editNew(editNew(start, 'Z00000003', { name: 'HSA at Fidelity' }), 'Z00000003', {
      kind: 'retirement',
    })
    expect(edited['Z00000003']).toEqual({ to: 'new', name: 'HSA at Fidelity', kind: 'retirement', checked: true })
    expect(editNew(start, 'Z00000003', { kind: 'property' })).toBe(start)
    expect(editNew(start, 'Z00000001', { name: 'Mine' })).toBe(start)
  })

  it('refuses a name an open Account has, or another checked new row has, until it’s fixed or the row is unchecked', () => {
    // Z00000007's new row shares the Closed Traditional IRA's name: a Closed Account's name can be reused.
    expect(start['Z00000007']).toMatchObject({ to: 'new', name: 'Traditional IRA' })
    expect(reviewErrors(p, start, ctx)).toEqual({})
    const clash = editNew(start, 'Z00000003', { name: ' checking ' })
    expect(reviewErrors(p, clash, ctx)).toEqual({ Z00000003: 'You already have an account called Checking' })
    expect(rowView(p, clash, 'Z00000003', ctx).error).toBe('You already have an account called Checking')
    expect(reviewErrors(p, toggle(clash, 'Z00000003', false), ctx)).toEqual({})
    // Two new rows with one name: the later one is refused.
    const twice = editNew(start, 'Z00000006', { name: 'health savings ACCOUNT' })
    expect(reviewErrors(p, twice, ctx)).toEqual({
      Z00000006: 'Another new account here is called Health Savings Account',
    })
    expect(reviewErrors(p, toggle(twice, 'Z00000003', false), ctx)).toEqual({})
    expect(reviewErrors(p, editNew(start, 'Z00000003', { name: '  ' }), ctx)).toEqual({ Z00000003: 'Name is required' })
  })
})
