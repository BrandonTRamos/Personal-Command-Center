import { useEscape } from '../lib/useEscape'

type Props = {
  title: string
  message: string
  onConfirm: () => void
  onClose: () => void
}

/** "Are you sure?" step before anything is deleted. Cancel is focused so a stray Enter doesn't delete. */
export function ConfirmDeleteSheet({ title, message, onConfirm, onClose }: Props) {
  useEscape(onClose)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p className="sheet-text">{message}</p>
        <div className="sheet-actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn danger" onClick={onConfirm}>
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
