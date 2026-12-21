import { describe, expect, it } from 'vitest'
import { placeInColumns } from './noteColumns'

const LEFT = 0
const RIGHT = 1

describe('placeInColumns', () => {
  it('puts each card at the top of whichever column is free first', () => {
    // A tall card on the left leaves room for two short ones beside it.
    expect(placeInColumns([300, 100, 100, 80], 10)).toEqual({
      cards: [
        { column: LEFT, top: 0 },
        { column: RIGHT, top: 0 },
        { column: RIGHT, top: 110 },
        { column: RIGHT, top: 220 },
      ],
      height: 300,
    })
  })

  it('goes left first when the columns end almost level, so a row still reads left to right', () => {
    expect(placeInColumns([112, 100, 50, 50], 10).cards.slice(2)).toEqual([
      { column: LEFT, top: 122 },
      { column: RIGHT, top: 110 },
    ])
  })

  it('has no height with no cards, and no trailing gap with one', () => {
    expect(placeInColumns([], 10)).toEqual({ cards: [], height: 0 })
    expect(placeInColumns([90], 10)).toEqual({ cards: [{ column: LEFT, top: 0 }], height: 90 })
  })
})
