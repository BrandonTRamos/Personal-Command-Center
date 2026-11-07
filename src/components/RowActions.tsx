import type { ReactNode } from 'react'
import { PencilIcon, TrashIcon } from './Icons'

type Props = {
  title: string
  onEdit: () => void
  onDelete: () => void
  /** Shown before Edit, e.g. the description button. */
  before?: ReactNode
  /** A pencil instead of the word "Edit" (the phone, where the row buttons are all icons). */
  iconEdit?: boolean
}

/** Edit and a trash button at the end of a task row. */
export function RowActions({ title, onEdit, onDelete, before, iconEdit = false }: Props) {
  return (
    <span className="row-actions">
      {before}
      {iconEdit ? (
        <button type="button" className="icon-ghost notes-btn" aria-label={`Edit ${title}`} onClick={onEdit}>
          <PencilIcon size={18} />
        </button>
      ) : (
        <button type="button" className="link-btn" aria-label={`Edit ${title}`} onClick={onEdit}>
          Edit
        </button>
      )}
      <button type="button" className="icon-ghost" aria-label={`Delete ${title}`} onClick={onDelete}>
        <TrashIcon size={18} />
      </button>
    </span>
  )
}
