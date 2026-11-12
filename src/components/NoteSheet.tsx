import { useState, type SubmitEvent } from 'react'
import type { Note } from '../data/types'
import { checkNote, noteMeta, NOTE_TEXT_MAX, NOTE_TITLE_MAX } from '../lib/notes'
import { useNow } from '../lib/now'
import type { NoteFields } from '../lib/useNotes'
import { useSheet } from '../lib/useSheet'
import { CheckSquareIcon } from './Icons'

type Props = {
  /** The note being edited; none for a new one. */
  note?: Note
  onSave: (fields: NoteFields) => void
  onClose: () => void
  /** Existing notes only: the note as it stands in the sheet, to make into a task. */
  onMakeTask?: (fields: NoteFields) => void
  onDelete?: () => void
}

/** Writes a new note, or edits one (with Make it a task and Delete). */
export function NoteSheet({ note, onSave, onClose, onMakeTask, onDelete }: Props) {
  const sheetRef = useSheet(onClose)
  const now = useNow()
  const [title, setTitle] = useState(note?.title ?? '')
  const [text, setText] = useState(note?.text ?? '')
  const check = checkNote({ title, text })
  const changed = !note || title.trim() !== (note.title ?? '') || text.trim() !== note.text
  const fields = check.ok ? { title: check.title, text: check.text } : null

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!fields) return
    if (changed) onSave(fields)
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={note ? 'Edit note' : 'New note'}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2>{note ? 'Note' : 'New note'}</h2>
        <input
          className="field"
          type="text"
          placeholder="Title (optional)"
          aria-label="Title"
          maxLength={NOTE_TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="field note-field"
          rows={8}
          placeholder="Write a note…"
          aria-label="Note"
          autoFocus={!note}
          maxLength={NOTE_TEXT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {note && <p className="muted-13">{noteMeta(note, now)}</p>}
        {note && onMakeTask && (
          <button type="button" className="btn note-make-task" disabled={!fields} onClick={() => fields && onMakeTask(fields)}>
            <CheckSquareIcon size={18} />
            Make it a task
          </button>
        )}
        <div className="sheet-actions">
          {onDelete && (
            <button type="button" className="btn danger-outline" onClick={onDelete}>
              Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!fields}>
            {note ? 'Save' : 'Add note'}
          </button>
        </div>
      </form>
    </div>
  )
}
