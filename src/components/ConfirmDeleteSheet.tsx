import type { Task } from '../data/types'

type Props = {
  task: Task
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDeleteSheet({ task, onConfirm, onClose }: Props) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="alertdialog"
        aria-modal="true"
        aria-label="Delete task"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>Delete this task?</h2>
        <p className="sheet-text">“{task.title}” will be permanently removed. This can't be undone.</p>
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
