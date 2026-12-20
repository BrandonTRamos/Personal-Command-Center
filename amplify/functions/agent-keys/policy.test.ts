import { describe, expect, it } from 'vitest'
import { DEFAULT_SCOPES, keyPolicy, newKeyPolicy, normalizeScopes } from './policy'

const now = Date.parse('2026-11-08T12:00:00.000Z')

describe('key permissions and expiry', () => {
  it('creates explicit default permissions and a 90-day expiry', () => {
    expect(newKeyPolicy(undefined, now)).toEqual({
      scopes: [...DEFAULT_SCOPES],
      expiresAt: '2027-02-06T12:00:00.000Z',
    })
    expect(newKeyPolicy(['get_today'], now).scopes).toEqual(['get_today'])
  })

  it('leaves the Net worth tools out of a key made without naming them, and gives them only when named', () => {
    const defaults = newKeyPolicy(undefined, now).scopes
    expect(defaults).not.toContain('record_balance')
    expect(defaults).not.toContain('get_net_worth')
    expect(newKeyPolicy(['get_net_worth'], now).scopes).toEqual(['get_net_worth'])
    expect(newKeyPolicy(['get_today', 'record_balance'], now).scopes).toEqual(['get_today', 'record_balance'])
    expect(keyPolicy({ scopes: ['record_balance'], expiresAt: '2027-01-01T00:00:00.000Z' }, now)).toMatchObject({
      kind: 'active',
      scopes: ['record_balance'],
    })
  })

  it('rejects malformed or empty new scopes', () => {
    for (const input of [null, [], [''], ['delete_everything'], ['get_today', 'get_today'], 'get_today', [null]]) {
      expect(() => normalizeScopes(input)).toThrow()
    }
  })

  it('refuses a stored key with no permissions or expiry, or only one of them', () => {
    for (const input of [{}, { scopes: ['get_today'] }, { expiresAt: '2027-01-01T00:00:00.000Z' }, { scopes: null }])
      expect(keyPolicy(input, now)).toEqual({ kind: 'invalid' })
  })

  it('denies expired and malformed policy attributes', () => {
    for (const input of [
      { scopes: ['get_today'], expiresAt: '2026-11-08T12:00:00.000Z' },
      { scopes: ['get_today'], expiresAt: 'forever' },
      { scopes: ['unknown'], expiresAt: '2027-01-01T00:00:00.000Z' },
      { scopes: [], expiresAt: '2027-01-01T00:00:00.000Z' },
    ])
      expect(keyPolicy(input, now)).toEqual({ kind: 'invalid' })
    expect(keyPolicy({ scopes: ['get_today'], expiresAt: '2027-01-01T00:00:00.000Z' }, now)).toEqual({
      kind: 'active',
      scopes: ['get_today'],
      expiresAt: '2027-01-01T00:00:00.000Z',
    })
  })
})
