import { describe, expect, it } from 'vitest'
import { hideDelay, LINGER_MS, MIN_MS } from './splashTiming'

describe('hideDelay', () => {
  it('holds an early finish until the minimum time', () => {
    expect(hideDelay(100, 0)).toBe(MIN_MS - 100)
  })

  it('goes at once after the minimum when nothing asks to pause', () => {
    expect(hideDelay(MIN_MS + 500, 0)).toBe(0)
  })

  it('pauses on a network finish', () => {
    expect(hideDelay(2000, LINGER_MS)).toBe(LINGER_MS)
  })

  it('skips the pause when everything came from the saved copy', () => {
    expect(hideDelay(2000, LINGER_MS, true)).toBe(0)
    expect(hideDelay(200, LINGER_MS, true)).toBe(MIN_MS - 200)
  })

  it('keeps the minimum when it is longer than the pause', () => {
    expect(hideDelay(100, LINGER_MS)).toBe(MIN_MS - 100)
  })
})
