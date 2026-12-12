import type { Task } from '../data/types'
import { taskNotes } from '../lib/tasks'
import { Sheet } from './Sheet'
import { NotesIcon } from './Icons'
import { Linkify } from './Linkify'

/** Notes icon on a task row that has notes; opens them in a pop-up. Rows without notes show nothing. */
export function NotesButton({ task, onOpen }: { task: Task; onOpen: () => void }) {
  if (!taskNotes(task)) return null
  return (
    <button
      type="button"
      className="icon-ghost notes-btn"
      aria-label={`Notes: ${task.title}`}
      title="Notes"
      onClick={(e) => {
        // Rows open the task sheet on tap; this opens only the notes.
        e.stopPropagation()
        onOpen()
      }}
    >
      <NotesIcon size={18} />
    </button>
  )
}

/** Just the task's notes, readable without opening the editing sheet. Edit task opens that sheet. */
export function NotesSheet({ task, onClose, onEdit }: { task: Task; onClose: () => void; onEdit: () => void }) {
  return (
    <Sheet label={`Notes: ${task.title}`} onClose={onClose} className="task-sheet">
      <h2>{task.title}</h2>
      <p className="sheet-text notes-text">
        <Linkify text={taskNotes(task)} />
      </p>
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onEdit}>
          Edit task
        </button>
        <button type="button" className="btn primary" autoFocus onClick={onClose}>
          Close
        </button>
      </div>
    </Sheet>
  )
}
