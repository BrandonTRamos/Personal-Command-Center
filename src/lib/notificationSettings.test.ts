import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../amplify/functions/notify/plan'
import { alreadyExists, loadOutcome, notFound, saveOrder } from './notificationSettings'

const row = {
  briefEnabled: false,
  briefTime: '06:15',
  remindersEnabled: true,
  reminderMinutes: 30,
  briefingsEnabled: true,
  ordersEnabled: false,
}

describe('loadOutcome', () => {
  it('uses the saved values when a row comes back', () => {
    expect(loadOutcome({ data: row })).toEqual({ kind: 'saved', settings: row })
  })

  it('fills fields older rows lack with the defaults', () => {
    const old = { ...row, briefingsEnabled: null, ordersEnabled: undefined }
    expect(loadOutcome({ data: old })).toEqual({
      kind: 'saved',
      settings: { ...row, briefingsEnabled: DEFAULT_SETTINGS.briefingsEnabled, ordersEnabled: DEFAULT_SETTINGS.ordersEnabled },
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

  it('fails when the request threw or returned nothing usable', () => {
    expect(loadOutcome(new Error('offline'))).toEqual({ kind: 'failed' })
    expect(loadOutcome(undefined)).toEqual({ kind: 'failed' })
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

  it('recognises a create refused because the row already exists', () => {
    expect(alreadyExists(conditional)).toBe(true)
    expect(alreadyExists([{ message: 'Network error' }])).toBe(false)
    expect(alreadyExists(undefined)).toBe(false)
  })

  it('recognises an update refused because the row is missing', () => {
    expect(notFound(conditional)).toBe(true)
    expect(notFound([{ message: 'Unauthorized' }])).toBe(false)
  })
})
