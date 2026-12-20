// Drag to reorder a task list (src/lib/useReorder.ts). Pure, so it can be tested.

/** `ids` with the one at `from` moved to `to`. */
export function moveItem<T>(ids: T[], from: number, to: number): T[] {
  const next = [...ids]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export type RowBox = { top: number; bottom: number }

/** Vertical travel limits that keep the dragged row inside the list's first-to-last bounds. */
export function dragBounds(rows: readonly RowBox[], from: number): { min: number; max: number } {
  if (!rows.length || from < 0 || from >= rows.length) return { min: 0, max: 0 }
  return {
    min: rows[0].top - rows[from].top,
    max: rows[rows.length - 1].bottom - rows[from].bottom,
  }
}

/**
 * Where a dragged row would land after moving vertically by `dy`. Comparing the dragged row's leading edge
 * (top when moving up, bottom when moving down) against each neighbor's midpoint matches the halfway point
 * between consecutive resting slots for both equal and unequal row heights, so first and last slots stay
 * reachable within `dragBounds`.
 */
export function dropIndex(rows: readonly RowBox[], from: number, dy: number): number {
  if (!rows.length || from < 0 || from >= rows.length) return from
  const dragged = rows[from]
  const top = dragged.top + dy
  const bottom = dragged.bottom + dy
  let to = from
  for (let i = from - 1; i >= 0; i--) {
    if (top < (rows[i].top + rows[i].bottom) / 2) to = i
    else break
  }
  for (let i = from + 1; i < rows.length; i++) {
    if (bottom > (rows[i].top + rows[i].bottom) / 2) to = i
    else break
  }
  return to
}

/** How far each row moves to make room: rows between the old and new place shift by the dragged row's height. */
export function shiftFor(i: number, from: number, to: number, height: number): number {
  if (from < to && i > from && i <= to) return -height
  if (to < from && i >= to && i < from) return height
  return 0
}

/** The new `sortOrder` for each task in a dragged list whose order changed (0, 1, 2, … top to bottom). */
export function orderUpdates(
  ordered: { id: string; sortOrder?: number | null }[],
): { id: string; sortOrder: number }[] {
  return ordered.flatMap((t, i) => (t.sortOrder === i ? [] : [{ id: t.id, sortOrder: i }]))
}
