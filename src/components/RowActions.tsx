import type { ReactNode } from 'react'
import { TrashIcon } from './Icons'

type Props = {
  title: string
  onDelete: () => void
  /** Shown before the trash button. */
  before?: ReactNode
}

/** The buttons at the end of a task row, with a trash button last. */
export function RowActions({ title, onDelete, before }: Props) {
  return (
    <span className="row-actions">
      {before}
      <button type="button" className="icon-ghost delete" aria-label={`Delete ${title}`} onClick={onDelete}>
        <TrashIcon size={18} />
      </button>
    </span>
  )
}
