import { TrashIcon } from './Icons'

type Props = {
  title: string
  onEdit: () => void
  onDelete: () => void
}

/** "Edit" link and a trash button at the end of a task row. */
export function RowActions({ title, onEdit, onDelete }: Props) {
  return (
    <span className="row-actions">
      <button type="button" className="link-btn" aria-label={`Edit ${title}`} onClick={onEdit}>
        Edit
      </button>
      <button type="button" className="icon-ghost" aria-label={`Delete ${title}`} onClick={onDelete}>
        <TrashIcon size={18} />
      </button>
    </span>
  )
}
