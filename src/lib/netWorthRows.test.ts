import { describe, expect, it } from 'vitest'
import type { Balance } from '../data/types'
import type { Write } from './eitherWrite'
import { accountsFromRows, balanceFromRow, linkFromRow, saveBalanceRow, saveLinkRow } from './netWorthRows'

const row = { id: 'a', name: 'Fidelity 401k', kind: 'retirement', heldAt: null, updateEvery: null, closedOn: null, createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T10:00:00Z' }

describe('Accounts from stored rows', () => {
  it('turns empty fields into unset ones', () => {
    expect(accountsFromRows([row])).toEqual([{ id: 'a', name: 'Fidelity 401k', kind: 'retirement', createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-02T10:00:00Z' }])
  })

  it('keeps where it’s held, a known rhythm and the closing day', () => {
    expect(accountsFromRows([{ ...row, heldAt: 'Fidelity', updateEvery: 3, closedOn: '2026-10-15' }])[0]).toMatchObject({ heldAt: 'Fidelity', updateEvery: 3, closedOn: '2026-10-15' })
  })

  it('leaves out an Account with an unknown Kind and ignores an unknown rhythm', () => {
    expect(accountsFromRows([{ ...row, kind: 'savings' }, { ...row, id: 'b', updateEvery: 2 }]).map((a) => [a.id, a.updateEvery])).toEqual([['b', undefined]])
  })
})

describe('Balances from stored rows', () => {
  it('turns an empty source (Brandon’s own) into an unset one', () => {
    const stored = { id: 'a:2026-11-01', accountId: 'a', date: '2026-11-01', amount: 1200.5, source: null, createdAt: 'c', updatedAt: 'u' }
    expect(balanceFromRow(stored)).toEqual({ id: 'a:2026-11-01', accountId: 'a', date: '2026-11-01', amount: 1200.5, createdAt: 'c', updatedAt: 'u' })
    expect(balanceFromRow({ ...stored, source: 'Finance agent' }).source).toBe('Finance agent')
  })
})

describe('saving a Balance', () => {
  const balance: Balance = { id: 'a:2026-11-01', accountId: 'a', date: '2026-11-01', amount: 1200, updatedAt: 'shown' }
  const fields = { id: 'a:2026-11-01', accountId: 'a', date: '2026-11-01', amount: 1200, source: null }
  const model = (refuse?: Write) => {
    const calls: [Write, object][] = []
    const write = (kind: Write) => async (input: object) => {
      calls.push([kind, input])
      return kind === refuse ? { errors: [{ message: 'The conditional request failed' }] } : { data: { updatedAt: 'saved' } }
    }
    return { calls, create: write('create'), update: write('update') }
  }

  it('creates a new day’s Balance, writing only its stored fields', async () => {
    const m = model()
    expect(await saveBalanceRow(balance, false, m)).toEqual({ data: { updatedAt: 'saved' } })
    expect(m.calls).toEqual([['create', fields]])
  })

  it('updates the day’s Balance it replaces', async () => {
    const m = model()
    await saveBalanceRow({ ...balance, source: 'Finance agent' }, true, m)
    expect(m.calls).toEqual([['update', { ...fields, source: 'Finance agent' }]])
  })

  it('makes the other write when another device created or deleted that day’s row since the list was read', async () => {
    const created = model('create')
    await saveBalanceRow(balance, false, created)
    expect(created.calls.map(([k]) => k)).toEqual(['create', 'update'])
    const deleted = model('update')
    await saveBalanceRow(balance, true, deleted)
    expect(deleted.calls.map(([k]) => k)).toEqual(['update', 'create'])
  })
})

describe('Fidelity links', () => {
  it('turns empty fields into unset ones', () => {
    const stored = { id: 'Z00000001', accountId: 'a', ignored: null, name: 'Individual', createdAt: 'c', updatedAt: 'u' }
    expect(linkFromRow(stored)).toEqual({ id: 'Z00000001', accountId: 'a', name: 'Individual', createdAt: 'c', updatedAt: 'u' })
    expect(linkFromRow({ ...stored, accountId: null, ignored: true })).toEqual({ id: 'Z00000001', ignored: true, name: 'Individual', createdAt: 'c', updatedAt: 'u' })
  })

  it('saves a link by its number, creating or updating and making the other write when that row appeared or went since', async () => {
    const calls: [Write, object][] = []
    const model = (refuse?: Write) => {
      const write = (kind: Write) => async (input: object) => {
        calls.push([kind, input])
        return kind === refuse ? { errors: [{ message: 'The conditional request failed' }] } : {}
      }
      return { create: write('create'), update: write('update') }
    }
    await saveLinkRow({ id: 'Z1', accountId: 'a', name: 'Individual', updatedAt: 'shown' }, false, model())
    await saveLinkRow({ id: 'Z1', accountId: 'a', name: 'Individual' }, true, model('update'))
    expect(calls).toEqual([
      ['create', { id: 'Z1', accountId: 'a', ignored: null, name: 'Individual' }],
      ['update', { id: 'Z1', accountId: 'a', ignored: null, name: 'Individual' }],
      ['create', { id: 'Z1', accountId: 'a', ignored: null, name: 'Individual' }],
    ])
  })
})
