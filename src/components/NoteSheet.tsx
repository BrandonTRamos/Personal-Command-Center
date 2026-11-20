import { useState, type SubmitEvent } from 'react'
import type { Note, NoteFollowUp } from '../data/types'
import { canAskFollowUp, checkNote, findingsMeta, noteMeta, NOTE_TEXT_MAX, NOTE_TITLE_MAX } from '../lib/notes'
import { useNow } from '../lib/now'
import type { NoteEdit } from '../lib/useNotes'
import { useSheet } from '../lib/useSheet'
import { CheckSquareIcon, SearchIcon } from './Icons'
import { Linkify } from './Linkify'
import { AskFollowUp, FollowUpThread } from './NoteFollowUps'

type Props = {
  /** The note being edited; none for a new one. */
  note?: Note
  onSave: (edit: NoteEdit) => void
  onClose: () => void
  /** Existing notes only: the note as it stands in the sheet, to make into a task. */
  onMakeTask?: (edit: NoteEdit) => void
  onDelete?: () => void
  /** Existing notes: the follow-up questions about its findings, oldest first. */
  followUps?: NoteFollowUp[]
  /** Asks the agents a follow-up question (saved at once, not on Save). */
  onAsk?: (question: string) => void
}

/** Writes a new note, or edits one (with Research, its findings and follow-ups, Make it a task and Delete). */
export function NoteSheet({ note, onSave, onClose, onMakeTask, onDelete, followUps = [], onAsk }: Props) {
  const sheetRef = useSheet(onClose)
  const now = useNow()
  const [title, setTitle] = useState(note?.title ?? '')
  const [text, setText] = useState(note?.text ?? '')
  const [research, setResearch] = useState(note?.research ?? false)
  // Removing findings waits for Save, so Cancel (or Undo) keeps them.
  const [removeFindings, setRemoveFindings] = useState(false)
  const check = checkNote({ title, text })
  const changed =
    !note ||
    title.trim() !== (note.title ?? '') ||
    text.trim() !== note.text ||
    research !== (note.research ?? false) ||
    removeFindings
  const edit: NoteEdit | null = check.ok ? { title: check.title, text: check.text, research, removeFindings } : null
  const findings = note?.findings && !removeFindings ? note.findings : null

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!edit) return
    if (changed) onSave(edit)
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

        <label className="note-research-switch">
          <input type="checkbox" role="switch" className="switch" checked={research} onChange={(e) => setResearch(e.target.checked)} />
          <span className="note-research-label">
            <strong>Research</strong>
            <span>
              {findings
                ? 'An agent researched this. Its findings are below.'
                : research
                  ? 'An agent will look into this and post what it finds under the note.'
                  : 'Ask an agent to look into this for you.'}
            </span>
          </span>
        </label>

        {findings && note && (
          <section className="note-findings" aria-label="Research findings">
            <div className="note-findings-head">
              <span className="note-findings-who">
                <SearchIcon size={14} />
                {findingsMeta(note, now)}
              </span>
              <button type="button" className="link-btn" onClick={() => setRemoveFindings(true)}>
                Remove
              </button>
            </div>
            <p className="note-findings-text">
              <Linkify text={findings} />
            </p>
          </section>
        )}
        {findings && note && (
          <FollowUpThread followUps={followUps} now={now} />
        )}
        {findings && note && onAsk && canAskFollowUp(note) && <AskFollowUp note={note} onAsk={onAsk} />}
        {removeFindings && (
          <p className="muted-13 note-findings-removed">
            {followUps.length ? 'Findings and follow-up questions' : 'Findings'} will be removed when you save
            {research ? ', and an agent will research this again.' : '.'}{' '}
            <button type="button" className="link-btn" onClick={() => setRemoveFindings(false)}>
              Undo
            </button>
          </p>
        )}

        {note && onMakeTask && (
          <button type="button" className="btn note-make-task" disabled={!edit} onClick={() => edit && onMakeTask(edit)}>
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
          <button type="submit" className="btn primary" disabled={!edit}>
            {note ? 'Save' : 'Add note'}
          </button>
        </div>
      </form>
    </div>
  )
}
