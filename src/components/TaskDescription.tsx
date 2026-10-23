import type { Task } from '../data/types'
import { useEscape } from '../lib/useEscape'
import { NotesIcon } from './Icons'
import { Linkify } from './Linkify'

/** Notes icon on a task row that has a description; opens it in a pop-up. Rows without one show nothing. */
export function DescriptionButton({ task, onOpen }: { task: Task; onOpen: () => void }) {
  if (!task.description) return null
  return (
    <button
      type="button"
      className="icon-ghost desc-btn"
      aria-label={`Description: ${task.title}`}
      title="Description"
      onClick={(e) => {
        // Rows open the task sheet on tap; this opens only the description.
        e.stopPropagation()
        onOpen()
      }}
    >
      <NotesIcon size={18} />
    </button>
  )
}

/** Just the task's description, readable without opening the editing sheet. Edit task opens that sheet. */
export function DescriptionSheet({ task, onClose, onEdit }: { task: Task; onClose: () => void; onEdit: () => void }) {
  useEscape(onClose)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Description: ${task.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{task.title}</h2>
        <p className="sheet-text desc-text">
          <Linkify text={task.description ?? ''} />
        </p>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onEdit}>
            Edit task
          </button>
          <button type="button" className="btn primary" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
