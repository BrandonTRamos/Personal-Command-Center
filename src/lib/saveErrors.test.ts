import { describe, expect, it } from 'vitest'
import { saveErrorText } from './saveErrors'

describe('saveErrorText', () => {
  it('does not claim an entire multi-write command was rolled back after a partial save', () => {
    expect(saveErrorText('record maintenance', new Error('Next occurrence failed'), true, false).detail).toBe(
      'Next occurrence failed. Check the saved item before retrying.',
    )
  })
  it('says what failed and that the change was undone', () => {
    expect(saveErrorText('add “Buy milk”', new Error('Network error'), true)).toEqual({
      title: "Couldn't add “Buy milk”",
      detail: 'Network error. Your change was undone.',
    })
  })

  it('says when the device is offline', () => {
    expect(saveErrorText('clear “Car registration”', new Error('Network error'), false).detail).toBe(
      "You're offline. Your change was undone.",
    )
  })

  it('falls back when there is no message, and shortens long ones', () => {
    expect(saveErrorText('move “Rent”', null, true).detail).toBe('The server didn’t accept it. Your change was undone.')
    const detail = saveErrorText('move “Rent”', new Error('x'.repeat(300)), true).detail
    expect(detail.length).toBeLessThan(140)
    expect(detail).toContain('…')
  })

  it('explains a save refused because the item changed elsewhere, without the database jargon', () => {
    const err = new Error(
      'The conditional request failed (Service: DynamoDb, Status Code: 400, Request ID: 1BJL8BUIBV04S4I7A9)',
    )
    expect(saveErrorText('save “Furnace or heat pump service”', err, true).detail).toBe(
      'It changed somewhere else first. Your change was undone.',
    )
  })
})
