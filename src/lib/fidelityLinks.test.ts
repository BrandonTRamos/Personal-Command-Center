import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Account, FidelityLink } from '../data/types'
import { readFidelityFile } from './fidelityFile'
import {
  accountLink,
  fidelityAccountLabel,
  linkLabel,
  removeLinkAction,
  removeLinkMessage,
  withoutLink,
} from './fidelityLinks'
import { choose, initialChoices, toggle, offeredAccounts, planUpload, type UploadContext } from './fidelityUpload'

const account = (id: string, name: string, kind: Account['kind'], extra: Partial<Account> = {}): Account => ({
  id,
  name,
  kind,
  ...extra,
})
const BROKERAGE = account('aBrok', 'Brokerage', 'investments')
const OLD_IRA = account('aOldIra', 'Traditional IRA', 'retirement', { closedOn: '2026-09-15' })
const CHECKING = account('aChecking', 'Checking', 'cash')
const LINKS: FidelityLink[] = [
  { id: 'Z00000001', accountId: 'aBrok', name: 'Individual' },
  { id: 'Z00000007', accountId: 'aOldIra', name: 'Traditional IRA' },
  { id: 'Z00000006', ignored: true, name: 'RHRP®' },
]

describe('an Account’s Fidelity link', () => {
  it('is the link that goes to it, shown with the number masked to its last four characters and Fidelity’s name', () => {
    const link = accountLink(BROKERAGE, LINKS)
    expect(link?.id).toBe('Z00000001')
    expect(linkLabel(link!)).toBe('Fidelity ••0001')
    expect(linkLabel(link!)).not.toContain('Z0000')
  })

  it('is there for a Closed Account too', () => {
    expect(accountLink(OLD_IRA, LINKS)?.id).toBe('Z00000007')
  })

  it('is none for an unlinked Account, and an ignored number goes to no Account', () => {
    expect(accountLink(CHECKING, LINKS)).toBeUndefined()
    expect(
      accountLink(CHECKING, [...LINKS, { id: 'Z00000005', ignored: true, accountId: 'aChecking', name: 'Cash' }]),
    ).toBeUndefined()
  })
})

describe('removing a link', () => {
  it('asks first, naming the Account and the masked number, and says the Account and its Balances stay', () => {
    const message = removeLinkMessage(accountLink(BROKERAGE, LINKS)!, BROKERAGE)
    expect(message).toBe(
      'The next Fidelity file will ask where Individual (Fidelity ••0001) goes. Brokerage and its balances stay as they are.',
    )
    expect(message).not.toContain('Z00000001')
  })

  it('takes away only that link', () => {
    expect(withoutLink(LINKS, 'Z00000001').map((l) => l.id)).toEqual(['Z00000007', 'Z00000006'])
  })
})

const read = readFidelityFile(
  readFileSync(new URL('./fixtures/fidelity-positions-made-up.csv', import.meta.url), 'utf8'),
  'positions.csv',
)
if (!read.ok) throw new Error(read.error)
const FILE = read
const TODAY = '2026-11-26'
const ACCOUNTS = [BROKERAGE, OLD_IRA, CHECKING, account('a401', '401k', 'retirement')]
const ctx = (links: FidelityLink[]): UploadContext => ({ accounts: ACCOUNTS, balances: [], links, today: TODAY })

describe('the next upload after a link is removed', () => {
  it('treats that Fidelity account as unlinked and offers the Account it went to again', () => {
    const before = planUpload(FILE, TODAY, ctx(LINKS))
    expect(before.rows.find((r) => r.fidelity.number === 'Z00000001')?.linked?.id).toBe('aBrok')

    const after = ctx(withoutLink(LINKS, 'Z00000001'))
    const p = planUpload(FILE, TODAY, after)
    expect(p.rows.find((r) => r.fidelity.number === 'Z00000001')?.linked).toBeNull()
    const choices = initialChoices(p, after)
    // Fidelity calls it "Individual", so it starts on New account, with Brokerage offered.
    expect(choices['Z00000001']).toMatchObject({ to: 'new', name: 'Individual' })
    expect(offeredAccounts(choices, 'Z00000001', after).map((a) => a.name)).toContain('Brokerage')
    expect(offeredAccounts(choices, '88800401', after).map((a) => a.name)).toContain('Brokerage')
  })
})

describe('Stop ignoring in the review', () => {
  it('moves the Fidelity account into the rows, unlinked, keeping the choices already made on the others', () => {
    const open = ctx(LINKS)
    const p = planUpload(FILE, TODAY, open)
    expect(p.ignored.map((f) => f.number)).toEqual(['Z00000006'])
    const picked = choose(p, initialChoices(p, open), '88800401', { to: 'account', accountId: 'a401' }, open)

    const back = ctx(withoutLink(LINKS, 'Z00000006'))
    const replanned = planUpload(FILE, TODAY, back)
    expect(replanned.ignored).toEqual([])
    expect(replanned.rows.find((r) => r.fidelity.number === 'Z00000006')?.linked).toBeNull()
    const choices = initialChoices(replanned, back, picked)
    expect(choices['88800401']).toEqual({ to: 'account', accountId: 'a401', checked: true })
    expect(choices['Z00000006']).toMatchObject({ to: 'new', name: 'RHRP®', checked: true })
  })

  it('keeps a linked row the review unchecked unchecked', () => {
    const open = ctx(LINKS)
    const p = planUpload(FILE, TODAY, open)
    const picked = toggle(initialChoices(p, open), 'Z00000001', false)
    const back = ctx(withoutLink(LINKS, 'Z00000006'))
    expect(initialChoices(planUpload(FILE, TODAY, back), back, picked)['Z00000001']).toEqual({
      to: 'account',
      accountId: 'aBrok',
      checked: false,
    })
  })

  it('doesn’t start it on an Account already picked on another row', () => {
    const accounts = [...ACCOUNTS, account('aRhrp', 'rhrp®', 'investments')]
    const open: UploadContext = { ...ctx(LINKS), accounts }
    const p = planUpload(FILE, TODAY, open)
    const picked = choose(p, initialChoices(p, open), '88800401', { to: 'account', accountId: 'aRhrp' }, open)
    const back: UploadContext = { ...open, links: withoutLink(LINKS, 'Z00000006') }
    const choices = initialChoices(planUpload(FILE, TODAY, back), back, picked)
    expect(choices['Z00000006']).toMatchObject({ to: 'new' })
  })
})

describe('naming a Fidelity account in a message', () => {
  it('uses its Account’s name, else Fidelity’s name for it, and never its number', () => {
    expect(fidelityAccountLabel(BROKERAGE, 'Individual')).toBe('Brokerage')
    expect(fidelityAccountLabel(undefined, 'RHRP®')).toBe('RHRP®')
    expect(fidelityAccountLabel(undefined, undefined)).toBe('the account')
    expect(removeLinkAction(LINKS[0], BROKERAGE)).toBe('remove the Fidelity link for “Brokerage”')
    expect(removeLinkAction(LINKS[2], undefined)).toBe('stop ignoring “RHRP®”')
    for (const link of LINKS) expect(removeLinkAction(link, BROKERAGE)).not.toContain(link.id)
  })
})
