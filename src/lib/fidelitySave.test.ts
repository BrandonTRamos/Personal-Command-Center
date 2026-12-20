import { describe, expect, it } from 'vitest'
import type { Account, Balance, FidelityLink, HoldingsRecord } from '../data/types'
import { saveUpload, type UploadSaves } from './fidelitySave'
import type { UploadWrite } from './fidelityUpload'
import { savedMessage } from './fidelityUpload'

const DAY = '2026-11-26'
const account = (id: string, name: string): Account => ({ id, name, kind: 'retirement', heldAt: 'Fidelity' })
const link = (number: string, accountId: string, name: string): FidelityLink => ({ id: number, accountId, name })
const balance = (accountId: string, amount: number): Balance => ({
  id: `${accountId}:${DAY}`,
  accountId,
  date: DAY,
  amount,
  source: 'Fidelity file',
})
const record = (accountId: string, total: number): HoldingsRecord => ({
  id: `${accountId}:${DAY}`,
  accountId,
  date: DAY,
  total,
  holdings: [],
})

/** A row with everything: a new Account, its link, its Holdings and its Balance. */
const full = (number: string, id: string, name: string, amount: number): UploadWrite => ({
  number,
  account: account(id, name),
  createAccount: true,
  link: { link: link(number, id, name), exists: false },
  holdings: { record: record(id, amount), exists: false },
  balance: { balance: balance(id, amount), replaces: undefined },
})

/** Saves that record what was asked, in order, and fail for the given steps (e.g. "holdings:a2"). */
function fakeSaves(failing: string[] = []) {
  const calls: string[] = []
  const step = (what: string) => {
    calls.push(what)
    return Promise.resolve(!failing.includes(what))
  }
  const saves: UploadSaves = {
    addAccount: (a) => step(`account:${a.id}`),
    saveLink: (l) => step(`link:${l.link.id}`),
    saveHoldings: (h) => step(`holdings:${h.record.accountId}`),
    saveBalance: (_a, b) => step(`balance:${b.balance.accountId}`),
  }
  return { calls, saves }
}

describe('saving a Fidelity review', () => {
  it('saves each row’s new Account, then its link, then its Holdings, then its Balance', async () => {
    const { calls, saves } = fakeSaves()
    const outcome = await saveUpload([full('Z1', 'a1', '401k', 100)], saves)
    expect(calls).toEqual(['account:a1', 'link:Z1', 'holdings:a1', 'balance:a1'])
    expect(outcome).toEqual({ planned: 1, recorded: 1, failed: [] })
  })

  it('starts every row at once, in the review’s order, so one row never waits on another', async () => {
    const { calls, saves } = fakeSaves()
    const pending = saveUpload([full('Z1', 'a1', '401k', 100), full('Z2', 'a2', 'Roth IRA', 200)], saves)
    // Before anything has settled, each row's first write has already gone out.
    expect(calls).toEqual(['account:a1', 'account:a2'])
    await pending
    expect(calls.filter((c) => c.endsWith('a2'))).toEqual(['account:a2', 'holdings:a2', 'balance:a2'])
  })

  it('saves nothing else for a row whose new Account fails; the other rows stand', async () => {
    const { calls, saves } = fakeSaves(['account:a1'])
    const outcome = await saveUpload([full('Z1', 'a1', '401k', 100), full('Z2', 'a2', 'Roth IRA', 200)], saves)
    expect(calls.filter((c) => c.endsWith('a1') || c.endsWith('Z1'))).toEqual(['account:a1'])
    expect(calls).toContain('balance:a2')
    expect(outcome).toEqual({ planned: 2, recorded: 1, failed: ['Z1'] })
  })

  it('records no Holdings or Balance when the link fails, and no Balance when the Holdings fail', async () => {
    const linkFails = fakeSaves(['link:Z1'])
    await saveUpload([full('Z1', 'a1', '401k', 100)], linkFails.saves)
    expect(linkFails.calls).toEqual(['account:a1', 'link:Z1'])
    const holdingsFail = fakeSaves(['holdings:a1'])
    const outcome = await saveUpload([full('Z1', 'a1', '401k', 100)], holdingsFail.saves)
    expect(holdingsFail.calls).toEqual(['account:a1', 'link:Z1', 'holdings:a1'])
    expect(outcome).toEqual({ planned: 1, recorded: 0, failed: ['Z1'] })
  })

  it('counts only the Balances that saved', async () => {
    const { saves } = fakeSaves(['balance:a2'])
    const outcome = await saveUpload(
      [full('Z1', 'a1', '401k', 100), full('Z2', 'a2', 'Roth IRA', 200), full('Z3', 'a3', 'HSA', 300)],
      saves,
    )
    expect(outcome).toEqual({ planned: 3, recorded: 2, failed: ['Z2'] })
    expect(savedMessage(outcome, DAY, DAY)).toBe('Updated 2 accounts from Fidelity · Nov 26')
  })

  it('skips what a row doesn’t have: an existing Account, an unchanged link, no Holdings, an ignore with only its link', async () => {
    const { calls, saves } = fakeSaves()
    const writes: UploadWrite[] = [
      { number: 'Z1', account: account('a1', '401k'), balance: { balance: balance('a1', 100), replaces: undefined } },
      { number: 'Z6', link: { link: { id: 'Z6', ignored: true, name: 'RHRP®' }, exists: false } },
    ]
    const outcome = await saveUpload(writes, saves)
    expect(calls).toEqual(['balance:a1', 'link:Z6'])
    expect(outcome).toEqual({ planned: 1, recorded: 1, failed: [] })
  })

  it('reports a failed ignore or name refresh, though it records no Balance', async () => {
    const { saves } = fakeSaves(['link:Z6'])
    const outcome = await saveUpload(
      [{ number: 'Z6', link: { link: { id: 'Z6', ignored: true, name: 'RHRP®' }, exists: true } }],
      saves,
    )
    expect(outcome).toEqual({ planned: 0, recorded: 0, failed: ['Z6'] })
  })
})

describe('what the page says once a review has saved', () => {
  it('counts the accounts updated, says when only choices were remembered, and says nothing when every Balance failed', () => {
    expect(savedMessage({ planned: 3, recorded: 3, failed: [] }, DAY, DAY)).toBe(
      'Updated 3 accounts from Fidelity · Nov 26',
    )
    expect(savedMessage({ planned: 1, recorded: 1, failed: [] }, '2026-10-31', DAY)).toBe(
      'Updated 1 account from Fidelity · Oct 31',
    )
    expect(savedMessage({ planned: 0, recorded: 0, failed: [] }, DAY, DAY)).toBe(
      'Remembered your choices · no balances recorded',
    )
    // The red message has named what failed.
    expect(savedMessage({ planned: 2, recorded: 0, failed: ['Z1', 'Z2'] }, DAY, DAY)).toBeNull()
    expect(savedMessage({ planned: 0, recorded: 0, failed: ['Z6'] }, DAY, DAY)).toBeNull()
  })
})
