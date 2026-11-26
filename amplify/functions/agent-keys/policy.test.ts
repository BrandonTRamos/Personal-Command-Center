import { describe, expect, it } from 'vitest'
import { keyPolicy, newKeyPolicy, normalizeScopes } from './policy'

const now = Date.parse('2026-11-08T12:00:00.000Z')

describe('key permissions and expiry', () => {
  it('creates explicit default permissions and a 90-day expiry', () => {
    expect(newKeyPolicy(undefined, now)).toEqual({
      scopes: ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing'],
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
    expect(keyPolicy({ scopes: ['record_balance'], expiresAt: '2027-01-01T00:00:00.000Z' }, now)).toMatchObject({ kind: 'active', scopes: ['record_balance'] })
  })

  it('rejects malformed or empty new scopes', () => {
    for (const input of [null, [], [''], ['delete_everything'], ['get_today', 'get_today'], 'get_today', [null]]) {
      expect(() => normalizeScopes(input)).toThrow()
    }
  })

  it('identifies only a fully missing policy as a legacy key', () => {
    expect(keyPolicy({}, now)).toEqual({ kind: 'legacy' })
    for (const input of [
      { scopes: ['get_today'] }, { expiresAt: '2027-01-01T00:00:00.000Z' },
      { scopes: null }, { legacyGraceStartedAt: '2026-11-01T00:00:00.000Z' },
    ]) expect(keyPolicy(input, now)).toEqual({ kind: 'invalid' })
  })

  it('denies expired and malformed policy attributes', () => {
    for (const input of [
      { scopes: ['get_today'], expiresAt: '2026-11-08T12:00:00.000Z' },
      { scopes: ['get_today'], expiresAt: 'forever' },
      { scopes: ['unknown'], expiresAt: '2027-01-01T00:00:00.000Z' },
      { scopes: [], expiresAt: '2027-01-01T00:00:00.000Z' },
      { scopes: ['get_today'], expiresAt: '2027-01-01T00:00:00.000Z', legacyGraceStartedAt: null },
      { scopes: ['get_today'], expiresAt: '2027-01-01T00:00:00.000Z', legacyGraceStartedAt: '2026-11-08T12:00:00.000Z' },
    ]) expect(keyPolicy(input, now)).toEqual({ kind: 'invalid' })
    expect(keyPolicy({ scopes: ['get_today'], expiresAt: '2027-01-01T00:00:00.000Z' }, now)).toEqual({
      kind: 'active', scopes: ['get_today'], expiresAt: '2027-01-01T00:00:00.000Z', rotationNeeded: false,
    })
  })

  it('keeps a migrated legacy deadline fixed and requires rotation', () => {
    const input = {
      scopes: ['add_summary', 'add_task', 'get_today', 'publish_briefing'],
      expiresAt: '2026-12-08T12:00:00.000Z', legacyGraceStartedAt: '2026-11-08T12:00:00.000Z',
    }
    expect(keyPolicy(input, now)).toEqual({ kind: 'active', scopes: input.scopes, expiresAt: input.expiresAt, rotationNeeded: true })
    expect(keyPolicy(input, Date.parse('2026-12-08T12:00:00.000Z'))).toEqual({ kind: 'invalid' })
  })

  it('accepts legacy keys migrated with every tool, before or after the notes tools existed, but not fewer', () => {
    const grace = { expiresAt: '2026-12-08T12:00:00.000Z', legacyGraceStartedAt: '2026-11-08T12:00:00.000Z' }
    const all = ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing']
    expect(keyPolicy({ ...grace, scopes: all }, now)).toMatchObject({ kind: 'active', scopes: all, rotationNeeded: true })
    expect(keyPolicy({ ...grace, scopes: ['add_summary', 'add_task', 'get_today'] }, now)).toEqual({ kind: 'invalid' })
  })
  it('leaves keys made before postpone_house without it', () => {
    const before = ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'get_today', 'publish_briefing']
    const policy = keyPolicy({ scopes: before, expiresAt: '2027-01-01T00:00:00.000Z' }, now)
    expect(policy).toMatchObject({ kind: 'active', scopes: before })
    expect(policy.kind === 'active' && policy.scopes).not.toContain('postpone_house')
  })
  it('leaves keys made before the Home profile tools without them', () => {
    const before = ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_today', 'publish_briefing']
    const policy = keyPolicy({ scopes: before, expiresAt: '2027-01-01T00:00:00.000Z' }, now)
    expect(policy).toMatchObject({ kind: 'active', scopes: before })
    expect(policy.kind === 'active' && policy.scopes).not.toContain('save_home_fact')
  })
  it('leaves keys made before save_vendor without it', () => {
    const before = ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'get_today', 'publish_briefing']
    const policy = keyPolicy({ scopes: before, expiresAt: '2027-01-01T00:00:00.000Z' }, now)
    expect(policy).toMatchObject({ kind: 'active', scopes: before })
    expect(policy.kind === 'active' && policy.scopes).not.toContain('save_vendor')
  })
  it('leaves keys made before record_house_service without it', () => {
    const before = ['add_summary', 'add_task', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'get_today', 'publish_briefing']
    const policy = keyPolicy({ scopes: before, expiresAt: '2027-01-01T00:00:00.000Z' }, now)
    expect(policy).toMatchObject({ kind: 'active', scopes: before })
    expect(policy.kind === 'active' && policy.scopes).not.toContain('record_house_service')
  })
  it('leaves keys made before book_house without it', () => {
    const before = ['get_house', 'add_house', 'update_house', 'house_action', 'record_house_service', 'get_today']
    const policy = keyPolicy({ scopes: before, expiresAt: '2027-01-01T00:00:00.000Z' }, now)
    expect(policy).toMatchObject({ kind: 'active', scopes: before })
    expect(policy.kind === 'active' && policy.scopes).not.toContain('book_house')
  })
})
