import { describe, expect, it } from 'vitest'
import { targetIn } from './openFromNotification'

const base = 'https://app.example'

describe('targetIn', () => {
  it('reads what a notification opens', () => {
    expect(targetIn('/?briefing=b1', base)).toEqual({ briefing: 'b1' })
    expect(targetIn('/?note=n1', base)).toEqual({ note: 'n1' })
    expect(targetIn('/?page=orders', base)).toEqual({ page: 'orders' })
    expect(targetIn('/?page=aws', base)).toEqual({ page: 'aws' })
    expect(targetIn('/', base)).toBeNull()
  })

  it('opens a House Job from a booked push', () => {
    expect(targetIn(`${base}/?house=home-maintenance-v1-row-2`, base)).toEqual({ house: 'home-maintenance-v1-row-2' })
  })
})
