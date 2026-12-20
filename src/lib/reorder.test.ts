import { describe, expect, it } from 'vitest'
import { dragBounds, dropIndex, moveItem, orderUpdates, shiftFor, type RowBox } from './reorder'

function stack(heights: number[], start = 0): RowBox[] {
  let y = start
  return heights.map((height) => {
    const box = { top: y, bottom: y + height }
    y += height
    return box
  })
}

describe('drag to reorder', () => {
  it('moves an item up or down the list', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })

  it('swaps a two-row group when the last row is shorter (border-bottom removed on last child)', () => {
    const rows = stack([61, 60])
    const down = dragBounds(rows, 0)
    expect(down).toEqual({ min: 0, max: 60 })
    expect(dropIndex(rows, 0, 0)).toBe(0)
    expect(dropIndex(rows, 0, 30)).toBe(0)
    expect(dropIndex(rows, 0, 31)).toBe(1)
    expect(dropIndex(rows, 0, down.max)).toBe(1)

    const up = dragBounds(rows, 1)
    expect(up).toEqual({ min: -61, max: 0 })
    expect(dropIndex(rows, 1, 0)).toBe(1)
    expect(dropIndex(rows, 1, -30.5)).toBe(1)
    expect(dropIndex(rows, 1, -31)).toBe(0)
    expect(dropIndex(rows, 1, up.min)).toBe(0)
  })

  it('reaches first, middle, and last slots in an equal-height list within dragBounds', () => {
    const rows = stack([68, 68, 68, 68])

    // First row down to every slot, including last at max bound
    const fromFirst = dragBounds(rows, 0)
    expect(fromFirst).toEqual({ min: 0, max: 204 })
    expect(dropIndex(rows, 0, 0)).toBe(0)
    expect(dropIndex(rows, 0, 34)).toBe(0)
    expect(dropIndex(rows, 0, 35)).toBe(1)
    expect(dropIndex(rows, 0, 103)).toBe(2)
    expect(dropIndex(rows, 0, 171)).toBe(3)
    expect(dropIndex(rows, 0, fromFirst.max)).toBe(3)

    // Second-to-last row down to last at max bound
    const fromSecondToLast = dragBounds(rows, 2)
    expect(fromSecondToLast).toEqual({ min: -136, max: 68 })
    expect(dropIndex(rows, 2, 34)).toBe(2)
    expect(dropIndex(rows, 2, 35)).toBe(3)
    expect(dropIndex(rows, 2, fromSecondToLast.max)).toBe(3)

    // Last row up to every slot, including first at min bound
    const fromLast = dragBounds(rows, 3)
    expect(fromLast).toEqual({ min: -204, max: 0 })
    expect(dropIndex(rows, 3, -34)).toBe(3)
    expect(dropIndex(rows, 3, -35)).toBe(2)
    expect(dropIndex(rows, 3, -103)).toBe(1)
    expect(dropIndex(rows, 3, -171)).toBe(0)
    expect(dropIndex(rows, 3, fromLast.min)).toBe(0)
  })

  it('reaches every slot in both directions with unequal row heights', () => {
    // Tall row between/beside short rows: 120, 50, 90, 40
    const rows = stack([120, 50, 90, 40])

    // Tallest row (120px) dragged down over short rows
    const downBounds = dragBounds(rows, 0)
    expect(downBounds).toEqual({ min: 0, max: 180 })
    expect(dropIndex(rows, 0, 25)).toBe(0) // halfway over 50px row 1
    expect(dropIndex(rows, 0, 26)).toBe(1)
    expect(dropIndex(rows, 0, 95)).toBe(1) // halfway over 90px row 2 (50 + 45)
    expect(dropIndex(rows, 0, 96)).toBe(2)
    expect(dropIndex(rows, 0, 160)).toBe(2) // halfway over 40px row 3 (50 + 90 + 20)
    expect(dropIndex(rows, 0, 161)).toBe(3)
    expect(dropIndex(rows, 0, downBounds.max)).toBe(3)

    // Tall row dragged up above a shorter row (50px row 0, 150px row 1)
    const shortThenTall = stack([50, 150])
    const tallUp = dragBounds(shortThenTall, 1)
    expect(tallUp).toEqual({ min: -50, max: 0 })
    expect(dropIndex(shortThenTall, 1, -25)).toBe(1)
    expect(dropIndex(shortThenTall, 1, -26)).toBe(0)
    expect(dropIndex(shortThenTall, 1, tallUp.min)).toBe(0)

    // Short last row (40px) dragged up over taller rows to first slot
    const upBounds = dragBounds(rows, 3)
    expect(upBounds).toEqual({ min: -260, max: 0 })
    expect(dropIndex(rows, 3, -45)).toBe(3)
    expect(dropIndex(rows, 3, -46)).toBe(2)
    expect(dropIndex(rows, 3, -115)).toBe(2) // 90 + 25
    expect(dropIndex(rows, 3, -116)).toBe(1)
    expect(dropIndex(rows, 3, -200)).toBe(1) // 90 + 50 + 60
    expect(dropIndex(rows, 3, -201)).toBe(0)
    expect(dropIndex(rows, 3, upBounds.min)).toBe(0)

    // Middle row moving both directions in the same drag
    const midBounds = dragBounds(rows, 2)
    expect(midBounds).toEqual({ min: -170, max: 40 })
    expect(dropIndex(rows, 2, 21)).toBe(3)
    expect(dropIndex(rows, 2, 0)).toBe(2)
    expect(dropIndex(rows, 2, -26)).toBe(1)
    expect(dropIndex(rows, 2, -111)).toBe(0)
    expect(dropIndex(rows, 2, midBounds.min)).toBe(0)
    expect(dropIndex(rows, 2, midBounds.max)).toBe(3)
  })

  it('is invariant to non-zero list offsets and fractional row heights', () => {
    const rows = stack([80.390625, 68, 68, 68, 68], 1512.53125)
    const down = dragBounds(rows, 3)
    expect(down).toEqual({ min: -216.390625, max: 68 })
    expect(dropIndex(rows, 3, 34)).toBe(3)
    expect(dropIndex(rows, 3, 34.5)).toBe(4)
    expect(dropIndex(rows, 3, down.max)).toBe(4)

    const tallDown = dragBounds(rows, 0)
    expect(dropIndex(rows, 0, tallDown.max)).toBe(4)
    const up = dragBounds(rows, 4)
    expect(dropIndex(rows, 4, up.min)).toBe(0)
  })

  it('handles empty lists and single rows safely', () => {
    expect(dragBounds([], 0)).toEqual({ min: 0, max: 0 })
    expect(dropIndex([], 0, 50)).toBe(0)
    const one = stack([60])
    expect(dragBounds(one, 0)).toEqual({ min: 0, max: 0 })
    expect(dropIndex(one, 0, 0)).toBe(0)
    expect(dragBounds(one, -1)).toEqual({ min: 0, max: 0 })
  })

  it('shifts the rows between the old and new place to make room', () => {
    // Row 0 dragged down to 2: rows 1 and 2 move up.
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 0, 2, 50))).toEqual([0, -50, -50, 0])
    // Row 3 dragged up to 1: rows 1 and 2 move down.
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 3, 1, 50))).toEqual([0, 50, 50, 0])
  })

  it('numbers the new order top to bottom, writing only what changed', () => {
    expect(
      orderUpdates([{ id: 'a', sortOrder: 0 }, { id: 'c', sortOrder: 2 }, { id: 'b', sortOrder: 1 }, { id: 'new' }]),
    ).toEqual([
      { id: 'c', sortOrder: 1 },
      { id: 'b', sortOrder: 2 },
      { id: 'new', sortOrder: 3 },
    ])
  })
})
