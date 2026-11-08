import { useSheet } from '../lib/useSheet'

type Props = {
  title: string
  message: string
  onConfirm: () => void
  onClose: () => void
  confirmLabel?: string
}

/** "Are you sure?" step before anything is deleted. Cancel is focused so a stray Enter doesn't delete. */
export function ConfirmDeleteSheet({ title, message, onConfirm, onClose, confirmLabel = 'Delete' }: Props) {
  const sheetRef = useSheet(onClose)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div ref={sheetRef} className="sheet" role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <p className="sheet-text">{message}</p>
        <div className="sheet-actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
