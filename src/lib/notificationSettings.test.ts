import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../amplify/functions/notify/plan'
import { existenceChanged, loadOutcome, saveOrder, settingsForRun } from './notificationSettings'

const row = {
  briefEnabled: false,
  briefTime: '06:15',
  remindersEnabled: true,
  reminderMinutes: 30,
  briefingsEnabled: true,
  ordersEnabled: false,
  researchEnabled: false,
  bookingsEnabled: false,
  buildsEnabled: false,
}

describe('loadOutcome', () => {
  it('uses the saved values when a row comes back', () => {
    expect(loadOutcome({ data: row })).toEqual({ kind: 'saved', settings: row })
  })

  it('fills fields older rows lack with the defaults', () => {
    const old = { ...row, briefingsEnabled: null, ordersEnabled: undefined, researchEnabled: null, bookingsEnabled: null, buildsEnabled: null }
    expect(loadOutcome({ data: old })).toEqual({
      kind: 'saved',
      settings: {
        ...row,
        briefingsEnabled: DEFAULT_SETTINGS.briefingsEnabled,
        ordersEnabled: DEFAULT_SETTINGS.ordersEnabled,
        researchEnabled: DEFAULT_SETTINGS.researchEnabled,
        bookingsEnabled: true,
        buildsEnabled: true,
      },
    })
  })

  it('uses the defaults only when the server answers with no row and no errors', () => {
    expect(loadOutcome({ data: null })).toEqual({ kind: 'none', settings: DEFAULT_SETTINGS })
    expect(loadOutcome({ data: null, errors: [] })).toEqual({ kind: 'none', settings: DEFAULT_SETTINGS })
  })

  it('fails when the response carries errors, even with no row', () => {
    expect(loadOutcome({ data: null, errors: [{ message: 'Network error' }] })).toEqual({ kind: 'failed' })
  })

  it('fails when the response carries errors alongside a row', () => {
    expect(loadOutcome({ data: row, errors: [{ message: 'Partial' }] })).toEqual({ kind: 'failed' })
  })

  it('fails when the response has no data field at all', () => {
    expect(loadOutcome({})).toEqual({ kind: 'failed' })
  })
})

describe('settingsForRun (the push sender)', () => {
  it('never plans with the defaults when the read came back with errors', () => {
    expect(() => settingsForRun({ data: null, errors: [{ message: 'Network error' }] })).toThrow(/couldn't be read/i)
  })

  it('fails when the read gave no answer at all', () => {
    expect(() => settingsForRun({})).toThrow(/couldn't be read/i)
    expect(() => settingsForRun(undefined)).toThrow(/couldn't be read/i)
  })

  it('fails when errors come back alongside a row', () => {
    expect(() => settingsForRun({ data: row, errors: [{ message: 'Partial' }] })).toThrow(/couldn't be read/i)
  })

  it('uses the defaults only when the settings have never been saved', () => {
    expect(settingsForRun({ data: null })).toEqual(DEFAULT_SETTINGS)
  })

  it('uses a saved row, with defaults for the fields older rows lack', () => {
    expect(settingsForRun({ data: row })).toEqual(row)
    expect(settingsForRun({ data: { ...row, ordersEnabled: null, bookingsEnabled: undefined } })).toEqual({
      ...row,
      ordersEnabled: DEFAULT_SETTINGS.ordersEnabled,
      bookingsEnabled: DEFAULT_SETTINGS.bookingsEnabled,
    })
  })
})

describe('saveOrder', () => {
  it('updates first when a row is known to exist, creating only if it has gone', () => {
    expect(saveOrder('saved')).toEqual(['update', 'create'])
  })

  it('creates first when the server said there was none, updating if another device made it', () => {
    expect(saveOrder('none')).toEqual(['create', 'update'])
  })
})

describe('save fallbacks', () => {
  const conditional = [{ errorType: 'DynamoDB:ConditionalCheckFailedException', message: 'The conditional request failed' }]

  it('falls back when the write was refused because the row appeared or vanished', () => {
    expect(existenceChanged(conditional)).toBe(true)
    expect(existenceChanged([{ message: 'The conditional request failed' }])).toBe(true)
  })

  it('does not fall back on other errors or success', () => {
    expect(existenceChanged([{ message: 'Network error' }])).toBe(false)
    expect(existenceChanged([{ message: 'Unauthorized', errorType: 'Unauthorized' }])).toBe(false)
    expect(existenceChanged(undefined)).toBe(false)
    expect(existenceChanged([])).toBe(false)
  })
})
