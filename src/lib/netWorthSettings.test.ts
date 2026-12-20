import { describe, expect, it } from 'vitest'
import type { Write } from './eitherWrite'
import {
  chartEmptyMessage,
  checkStartDate,
  DEFAULT_NET_WORTH_START_DATE,
  NET_WORTH_SETTINGS_ID,
  saveNetWorthSettingsRow,
  settingsFromRow,
  startDateFromRow,
  startDateLabel,
} from './netWorthSettings'

const today = '2026-11-29'

describe('DEFAULT_NET_WORTH_START_DATE', () => {
  it('defaults to Friday, Nov 27, 2026', () => {
    expect(DEFAULT_NET_WORTH_START_DATE).toBe('2026-11-27')
  })
})

describe('startDateFromRow & settingsFromRow', () => {
  it('defaults to 2026-11-27 when no row has been saved yet', () => {
    expect(startDateFromRow(null)).toBe('2026-11-27')
    expect(startDateFromRow(undefined)).toBe('2026-11-27')
  })

  it('returns null when an existing row explicitly cleared startDate', () => {
    expect(startDateFromRow({ startDate: null })).toBeNull()
    expect(startDateFromRow({ startDate: undefined })).toBeNull()
    expect(startDateFromRow({ startDate: '' })).toBeNull()
  })

  it('returns a valid saved YYYY-MM-DD startDate', () => {
    expect(startDateFromRow({ startDate: '2026-11-27' })).toBe('2026-11-27')
    expect(startDateFromRow({ startDate: '2025-01-01' })).toBe('2025-01-01')
  })

  it('falls back to the default when a stored row holds an unreadable date string', () => {
    expect(startDateFromRow({ startDate: 'not-a-date' })).toBe(DEFAULT_NET_WORTH_START_DATE)
    expect(startDateFromRow({ startDate: '2026-02-30' })).toBe(DEFAULT_NET_WORTH_START_DATE)
  })

  it('maps a stored row into NetWorthSettings', () => {
    expect(
      settingsFromRow({ id: NET_WORTH_SETTINGS_ID, startDate: '2026-11-27', createdAt: 'c', updatedAt: 'u' }),
    ).toEqual({
      id: 'default',
      startDate: '2026-11-27',
      createdAt: 'c',
      updatedAt: 'u',
    })
    expect(settingsFromRow({ id: NET_WORTH_SETTINGS_ID, startDate: null })).toEqual({
      id: 'default',
      startDate: null,
    })
  })
})

describe('saveNetWorthSettingsRow', () => {
  const model = (refuse?: Write) => {
    const calls: [Write, object][] = []
    const write = (kind: Write) => async (input: object) => {
      calls.push([kind, input])
      return kind === refuse
        ? { errors: [{ message: 'The conditional request failed' }] }
        : { data: { updatedAt: 'saved' } }
    }
    return { calls, create: write('create'), update: write('update') }
  }

  it('creates when no row was loaded, and updates when one was', async () => {
    const fresh = model()
    await saveNetWorthSettingsRow({ id: NET_WORTH_SETTINGS_ID, startDate: '2026-11-28' }, false, fresh)
    expect(fresh.calls).toEqual([['create', { id: 'default', startDate: '2026-11-28' }]])

    const existing = model()
    await saveNetWorthSettingsRow({ id: NET_WORTH_SETTINGS_ID, startDate: null }, true, existing)
    expect(existing.calls).toEqual([['update', { id: 'default', startDate: null }]])
  })

  it('falls back to the other write when another device created or deleted the row since loading', async () => {
    const racedCreate = model('create')
    await saveNetWorthSettingsRow({ id: NET_WORTH_SETTINGS_ID, startDate: '2026-11-27' }, false, racedCreate)
    expect(racedCreate.calls.map(([k]) => k)).toEqual(['create', 'update'])

    const racedUpdate = model('update')
    await saveNetWorthSettingsRow({ id: NET_WORTH_SETTINGS_ID, startDate: '2026-11-27' }, true, racedUpdate)
    expect(racedUpdate.calls.map(([k]) => k)).toEqual(['update', 'create'])
  })
})

describe('checkStartDate', () => {
  it('accepts blank / null / undefined to clear the start date', () => {
    expect(checkStartDate('', today)).toEqual({ ok: true, startDate: null })
    expect(checkStartDate('   ', today)).toEqual({ ok: true, startDate: null })
    expect(checkStartDate(null, today)).toEqual({ ok: true, startDate: null })
    expect(checkStartDate(undefined, today)).toEqual({ ok: true, startDate: null })
  })

  it('accepts today and earlier real calendar days, trimming whitespace', () => {
    expect(checkStartDate('2026-11-27', today)).toEqual({ ok: true, startDate: '2026-11-27' })
    expect(checkStartDate(' 2026-11-29 ', today)).toEqual({ ok: true, startDate: '2026-11-29' })
    expect(checkStartDate('2024-02-29', today)).toEqual({ ok: true, startDate: '2024-02-29' })
  })

  it('refuses future dates', () => {
    expect(checkStartDate('2026-11-30', today)).toEqual({ ok: false, error: 'The start date can’t be in the future.' })
    expect(checkStartDate('2027-01-01', today)).toEqual({ ok: false, error: 'The start date can’t be in the future.' })
  })

  it('refuses invalid dates and non-strings', () => {
    const bad = 'The start date should be a real day, like 2026-11-27.'
    for (const value of ['2026-02-29', '2026-13-01', '11/27/2026', 'yesterday', 12345, true, {}]) {
      expect(checkStartDate(value, today)).toEqual({ ok: false, error: bad })
    }
  })
})

describe('display labels', () => {
  it('formats the start date button label', () => {
    expect(startDateLabel('2026-11-27', today)).toBe('Nov 27')
    expect(startDateLabel('2025-11-27', today)).toBe('Nov 27, 2025')
    expect(startDateLabel(null, today)).toBe('First balance')
    expect(startDateLabel(undefined, today)).toBe('First balance')
    expect(startDateLabel('invalid', today)).toBe('First balance')
  })

  it('gives an accurate empty-chart message when the start date is today or later', () => {
    expect(chartEmptyMessage(null, today)).toBe(
      'Record a balance for an earlier day to see how your Net worth changes.',
    )
    expect(chartEmptyMessage('2026-11-27', today)).toBe(
      'Record a balance for an earlier day to see how your Net worth changes.',
    )
    expect(chartEmptyMessage('2026-11-29', today)).toBe(
      'Your history starts today. Changes will show once another day passes, or pick an earlier start date.',
    )
    expect(chartEmptyMessage('2026-12-01', today)).toBe(
      'Your history starts Dec 1. Pick an earlier start date to see changes sooner.',
    )
  })
})
