export type CardPlace = { column: 0 | 1; top: number }

// Columns ending this close (px) count as level: the next card goes left, so the pair reads as a row.
const LEVEL = 24

// Two columns of cards at their own heights, in list order: each goes in the column that's free first.
export function placeInColumns(heights: number[], gap: number): { cards: CardPlace[]; height: number } {
  const next = [0, 0]
  const cards = heights.map((height): CardPlace => {
    const column = next[0] - next[1] < LEVEL ? 0 : 1
    const top = next[column]
    next[column] = top + height + gap
    return { column, top }
  })
  return { cards, height: Math.max(0, Math.max(...next) - gap) }
}
