import { expect, it } from 'vitest'
import { expiredRepeat } from './tasks'

it('expires ordinary repeating completions but retains maintenance history indefinitely', () => {
  const old = { done: true, doneAt: '2020-01-01', repeat: 'FREQ=MONTHLY' }
  expect(expiredRepeat(old, '2026-08-01')).toBe(true)
  expect(expiredRepeat({ ...old, maintenanceId: 'house' }, '2026-08-01')).toBe(false)
  expect(expiredRepeat({ ...old, done: false }, '2026-08-01')).toBe(false)
})
