// Drag to reorder a task list (src/lib/useReorder.ts). Pure, so it can be tested.

/** `ids` with the one at `from` moved to `to`. */
export function moveItem<T>(ids: T[], from: number, to: number): T[] {
  const next = [...ids]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/**
 * Where a dragged row would land: the number of other rows whose middle it has passed. `mids` are the rows' middles
 * (top to bottom, the dragged one included, at its starting place); `centre` is the dragged row's middle now.
 */
export function dropIndex(mids: number[], from: number, centre: number): number {
  let to = 0
  mids.forEach((mid, i) => {
    if (i !== from && centre > mid) to++
  })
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
