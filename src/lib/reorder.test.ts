import { describe, expect, it } from 'vitest'
import { dropIndex, moveItem, orderUpdates, shiftFor } from './reorder'

describe('drag to reorder', () => {
  it('moves an item up or down the list', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b'])
  })

  it('lands the dragged row past every row whose middle it has crossed', () => {
    const mids = [25, 75, 125, 175]
    expect(dropIndex(mids, 0, 25)).toBe(0)
    expect(dropIndex(mids, 0, 80)).toBe(1)
    expect(dropIndex(mids, 0, 400)).toBe(3)
    expect(dropIndex(mids, 3, 100)).toBe(2)
    expect(dropIndex(mids, 3, -50)).toBe(0)
  })

  it('shifts the rows between the old and new place to make room', () => {
    // Row 0 dragged down to 2: rows 1 and 2 move up.
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 0, 2, 50))).toEqual([0, -50, -50, 0])
    // Row 3 dragged up to 1: rows 1 and 2 move down.
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 3, 1, 50))).toEqual([0, 50, 50, 0])
  })

  it('numbers the new order top to bottom, writing only what changed', () => {
    expect(
      orderUpdates([
        { id: 'a', sortOrder: 0 },
        { id: 'c', sortOrder: 2 },
        { id: 'b', sortOrder: 1 },
        { id: 'new' },
      ]),
    ).toEqual([
      { id: 'c', sortOrder: 1 },
      { id: 'b', sortOrder: 2 },
      { id: 'new', sortOrder: 3 },
    ])
  })
})
