import { describe, expect, it } from 'vitest'
import { canStartDrag, firstMove, shouldDismiss } from './sheetDrag'

describe('swipe a sheet down to close', () => {
  it('starts from the top of the sheet, or anywhere while scrolled to the top', () => {
    expect(canStartDrag({ offsetFromTop: 20, scrollTop: 300, onControl: false })).toBe(true)
    expect(canStartDrag({ offsetFromTop: 400, scrollTop: 0, onControl: false })).toBe(true)
    expect(canStartDrag({ offsetFromTop: 400, scrollTop: 120, onControl: false })).toBe(false)
    expect(canStartDrag({ offsetFromTop: 20, scrollTop: 0, onControl: true })).toBe(false)
  })

  it('only takes over downward movement', () => {
    expect(firstMove(1, 2)).toBeNull()
    expect(firstMove(2, 6)).toBe('drag')
    expect(firstMove(0, -6)).toBe('pass')
    expect(firstMove(9, 5)).toBe('pass')
  })

  it('closes when pulled far enough or flicked', () => {
    expect(shouldDismiss(150, 0.1, 600)).toBe(true)
    expect(shouldDismiss(100, 0.1, 300)).toBe(true)
    expect(shouldDismiss(100, 0.1, 600)).toBe(false)
    expect(shouldDismiss(40, 0.8, 600)).toBe(true)
    expect(shouldDismiss(20, 0.8, 600)).toBe(false)
    expect(shouldDismiss(-50, 2, 600)).toBe(false)
  })
})
