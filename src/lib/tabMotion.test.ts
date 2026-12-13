import { expect, it } from 'vitest'
import { tabEntrance } from './tabMotion'

// Podcasts tab motion: use the visible order, not the number of stops skipped.
it('enters from the right going forward and from the left going back', () => {
  expect(tabEntrance(0, 4, 4, true)?.travel).toBe(26)
  expect(tabEntrance(4, 3, 3, true)?.travel).toBe(-26)
  expect(tabEntrance(1, 3, 3, false)?.travel).toBe(14)
  expect(tabEntrance(3, 0, 0, false)?.travel).toBe(-14)
})

it('skips first render, a repeated selection and a superseded request', () => {
  expect(tabEntrance(-1, 0, 0, true)).toBeNull()
  expect(tabEntrance(2, 2, 2, false)).toBeNull()
  expect(tabEntrance(1, 2, 3, true)).toBeNull()
})
