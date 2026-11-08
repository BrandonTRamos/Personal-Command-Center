import type { ReactNode } from 'react'
import { useReorder, type RowDragProps } from '../lib/useReorder'

type Props<T> = {
  items: T[]
  className: string
  /** Off (e.g. while searching) the rows don't lift on a long press. */
  enabled: boolean
  /** The ids in their new order, top to bottom. */
  onReorder: (ids: string[]) => void
  /** Each row, given the props that let it be dragged (pass them to SwipeRow's `reorder`). */
  row: (item: T, reorder: RowDragProps) => ReactNode
}

/** A list whose rows can be touched and held, then dragged to a new place. */
export function ReorderList<T extends { id: string }>({ items, className, enabled, onReorder, row }: Props<T>) {
  const { listRef, rowProps } = useReorder(
    items.map((t) => t.id),
    onReorder,
    enabled,
  )
  return (
    <div ref={listRef} className={className}>
      {items.map((t) => row(t, rowProps(t.id)))}
    </div>
  )
}
