import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import type { NewTask, Note, NoteFollowUp } from '../data/types'
import { AddTaskSheet } from '../components/AddTaskSheet'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import { CheckSquareIcon, ChevronLeftIcon, PlusIcon, SearchIcon, SparkIcon } from '../components/Icons'
import { Linkify, RowOpen } from '../components/Linkify'
import { NavTitle } from '../components/NavTitle'
import { AskFollowUp, FollowUpThread } from '../components/NoteFollowUps'
import { NoteSheet } from '../components/NoteSheet'
import { toISODate } from '../lib/dates'
import {
  canAskFollowUp,
  checkNote,
  findingsMeta,
  followUpsOf,
  latestResearchAt,
  matchesNoteFilter,
  newResearch,
  noteLabel,
  noteMeta,
  NOTE_TEXT_MAX,
  noteFilterChips,
  notesSummary,
  researchState,
  taskFromNote,
  type NoteFilter,
} from '../lib/notes'
import { useNow } from '../lib/now'
import { useInView } from '../lib/useInView'
import type { NotesApi } from '../lib/useNotes'
import { SearchButton } from '../components/SearchButton'

type Props = {
  /** The notes (useNotes, shared with Today's research pill). */
  api: NotesApi
  /** How a note becomes a task, and how its Undo takes the task away again. */
  tasks: {
    add: (task: NewTask) => { id: string; saved: Promise<boolean> }
    remove: (id: string) => void
  }
  /** Categories in use, suggested when a note is made into a task. */
  categories: string[]
  desktop?: boolean
  /** A note to open (from a "Research ready" notification); `onOpened` is called once it's open. */
  openNoteId?: string | null
  onOpened?: () => void
  /** Phone: back to More, where Notes is reached from. */
  onBack?: () => void
}

const UNDO_MS = 8000

/** Notes: one card per note, the user's and agents' (MCP add_note), newest first. */
export function Notes({ api, tasks, categories, desktop = false, openNoteId, onOpened, onBack }: Props) {
  const now = useNow()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  // The sheet: a new note (null id) or the one being edited.
  const [chosen, setChosen] = useState<{ id: string | null } | null>(null)
  // Opened from a notification: that note's sheet, once the note has loaded, until it's closed.
  const notified = openNoteId && api.notes.some((n) => n.id === openNoteId) ? { id: openNoteId } : null
  const editing = chosen ?? notified
  const setEditing = (next: { id: string | null } | null) => {
    setChosen(next)
    if (notified) onOpened?.()
  }
  const [deleteId, setDeleteId] = useState<string | null>(null)
  // The note being made into a task, as it stood (with any edits from the sheet).
  const [making, setMaking] = useState<{ note: Note; followUps: NoteFollowUp[] } | null>(null)
  // The note just moved to Tasks, for Undo.
  const [moved, setMoved] = useState<{ note: Note; taskId: string } | null>(null)
  const editNote = editing?.id ? api.notes.find((n) => n.id === editing.id) : undefined
  const deleteNote = api.notes.find((n) => n.id === deleteId)
  // Notes with findings or answers not yet opened ("New"; Today's pill). Opening one marks it seen, and so does an
  // answer arriving while it's open.
  const unseen = new Set(newResearch(api.notes, api.followUps).map((r) => r.note.id))
  const { markSeen } = api
  const openId = editNote?.id
  const seenUpTo = editNote && unseen.has(editNote.id) ? latestResearchAt(editNote, followUpsOf(editNote.id, api.followUps)) : undefined
  // Once per note and time, so a failed save (offline) isn't retried in a loop; it stays new until opened again.
  const marked = useRef('')
  useEffect(() => {
    if (!openId || !seenUpTo || marked.current === `${openId}@${seenUpTo}`) return
    marked.current = `${openId}@${seenUpTo}`
    markSeen(openId, seenUpTo)
  }, [openId, seenUpTo, markSeen])

  useEffect(() => {
    if (!moved) return
    const timer = window.setTimeout(() => setMoved(null), UNDO_MS)
    return () => window.clearTimeout(timer)
  }, [moved])

  // The task carries the note's follow-ups too, unless they're being removed with the findings.
  const makeTask = (note: Note, dropFollowUps = false) => {
    const open = () => {
      setEditing(null)
      setMaking({ note, followUps: dropFollowUps ? [] : followUpsOf(note.id, api.followUps) })
    }
    if (desktop) open()
    else flushSync(open)
  }

  const addTask = (task: NewTask) => {
    if (!making) return
    const { id, saved } = tasks.add(task)
    api.moveToTask(making.note.id, id, saved)
    setMoved({ note: making.note, taskId: id })
  }

  const undoMove = () => {
    if (!moved) return
    tasks.remove(moved.taskId)
    api.restore(moved.note.id)
    setMoved(null)
  }

  // Status chips (All, Ready, Pending, Scratch): one at a time; tapping the one that's on, or All, goes back to All.
  const [filter, setFilter] = useState<NoteFilter>('all')
  const chips = noteFilterChips(api.notes, api.followUps, filter)
  const visible = api.notes.filter((n) => matchesNoteFilter(n, filter))
  const filterLabel = chips.find((c) => c.id === filter)?.label ?? ''
  const summary = api.ready ? notesSummary(api.notes, api.followUps) : 'Loading…'

  // Quick capture: a one-line note (or research question) without opening the sheet.
  const [draft, setDraft] = useState('')
  const [draftResearch, setDraftResearch] = useState(false)
  const captureRef = useRef<HTMLInputElement>(null)
  const submitCapture = (event: FormEvent) => {
    event.preventDefault()
    const checked = checkNote({ text: draft })
    if (!checked.ok) return
    api.add({ text: checked.text, research: draftResearch })
    // Show the new note: back to All when the chip that's on would hide it.
    if (!matchesNoteFilter({ research: draftResearch }, filter)) setFilter('all')
    setDraft('')
    setDraftResearch(false)
    // Add disappears with the text, so keep focus (and the phone keyboard) in the box for the next one.
    captureRef.current?.focus()
  }

  return (
    <>
      {!desktop && <NavTitle title="Notes" shown={!titleInView} />}
      <div className={desktop ? 'dt-content notes-desktop' : 'screen stack-18'}>
        {!desktop && onBack && (
          <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
            <ChevronLeftIcon size={20} />
            More
          </button>
        )}
        <header className={desktop ? 'dt-head' : 'screen-head'}>
          <div className="stack-6">
            {desktop && <div className="eyebrow-date">{summary}</div>}
            <h1 ref={titleRef} className="title">
              Notes
            </h1>
            {!desktop && <div className="muted-13">{summary}</div>}
          </div>
          <div className="screen-top-actions">
            <button type="button" className="icon-btn solid" aria-label="New note" onClick={() => setEditing({ id: null })}>
              <PlusIcon />
            </button>
            <SearchButton />
          </div>
        </header>

        <form className="note-capture" onSubmit={submitCapture}>
          <input
            ref={captureRef}
            className="note-capture-input"
            type="text"
            placeholder="Jot a note or question…"
            aria-label="Quick capture note"
            maxLength={NOTE_TEXT_MAX}
            enterKeyHint="done"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="button"
            className="note-capture-research"
            aria-pressed={draftResearch}
            onClick={() => setDraftResearch((on) => !on)}
          >
            <SparkIcon size={13} />
            Research
          </button>
          {draft.trim().length > 0 && (
            <button type="submit" className="note-capture-add">
              Add
            </button>
          )}
        </form>

        {chips.length > 0 && (
          <div className="note-filters" role="group" aria-label="Filter notes">
            {chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                className="note-filter"
                aria-pressed={filter === chip.id}
                data-highlight={chip.highlight && filter !== chip.id ? 'true' : undefined}
                onClick={() => setFilter(chip.id === 'all' || chip.id === filter ? 'all' : chip.id)}
              >
                {chip.highlight && filter !== chip.id && <span className="note-filter-dot" aria-hidden="true" />}
                {chip.label}
                <span className="note-filter-count">{chip.count}</span>
              </button>
            ))}
          </div>
        )}

        {moved && (
          <div className="task-undo" role="status">
            <span>Moved to Tasks: “{noteLabel(moved.note)}”</span>
            <button type="button" onClick={undoMove}>
              Undo
            </button>
          </div>
        )}

        {visible.length > 0 ? (
          <div className="note-list">
            {visible.map((note) => (
              <article key={note.id} className="card note-card" aria-label={noteLabel(note)}>
                <RowOpen onOpen={() => setEditing({ id: note.id })}>
                  {note.title && <h2 className="note-title">{note.title}</h2>}
                  <p className="note-text">
                    <Linkify text={note.text} />
                  </p>
                  <NoteResearch note={note} followUps={followUpsOf(note.id, api.followUps)} now={now} isNew={unseen.has(note.id)} />
                </RowOpen>
                {canAskFollowUp(note) && <AskFollowUp note={note} onAsk={(question) => api.ask(note.id, question)} />}
                <footer className="note-foot">
                  <span className="note-meta">
                    {note.source && <SparkIcon size={13} />}
                    {noteMeta(note, now)}
                  </span>
                  <button
                    type="button"
                    className="note-task-btn"
                    aria-label={`Make “${noteLabel(note)}” a task`}
                    onClick={() => makeTask(note)}
                  >
                    <CheckSquareIcon size={16} />
                    Make it a task
                  </button>
                </footer>
              </article>
            ))}
          </div>
        ) : filter !== 'all' ? (
          <div className="empty note-filter-empty">
            No {filterLabel} notes.{' '}
            <button type="button" className="link" onClick={() => setFilter('all')}>
              Show all
            </button>
          </div>
        ) : (
          api.ready && (
            <div className="empty">
              No notes yet. Jot one above, or tap + for a longer one; agents can add them too.
            </div>
          )
        )}
      </div>

      {editing && (editing.id === null || editNote) && (
        <NoteSheet
          key={editing.id ?? 'new'}
          note={editNote}
          onSave={(fields) => (editNote ? api.update(editNote.id, fields) : api.add(fields))}
          onClose={() => setEditing(null)}
          followUps={editNote ? followUpsOf(editNote.id, api.followUps) : undefined}
          onAsk={editNote ? (question) => api.ask(editNote.id, question) : undefined}
          onMakeTask={
            editNote
              ? (edit) => {
                  // Keep any edits made in the sheet before it leaves the screen.
                  const changed =
                    edit.title !== editNote.title ||
                    edit.text !== editNote.text ||
                    edit.research !== (editNote.research ?? false) ||
                    edit.removeFindings
                  if (changed) api.update(editNote.id, edit)
                  const { removeFindings, ...fields } = edit
                  makeTask({ ...editNote, ...fields, ...(removeFindings ? { findings: undefined } : {}) }, removeFindings)
                }
              : undefined
          }
          onDelete={
            editNote
              ? () => {
                  setEditing(null)
                  setDeleteId(editNote.id)
                }
              : undefined
          }
        />
      )}
      {making && (
        <AddTaskSheet
          start={taskFromNote(making.note, toISODate(now), making.followUps)}
          dateFirst={!desktop}
          categories={categories}
          onAdd={addTask}
          onClose={() => setMaking(null)}
        />
      )}
      {deleteNote && (
        <ConfirmDeleteSheet
          title="Delete this note?"
          message={`“${noteLabel(deleteNote)}” will be removed from every device. This can't be undone.`}
          onConfirm={() => {
            api.remove(deleteNote.id)
            setDeleteId(null)
          }}
          onClose={() => setDeleteId(null)}
        />
      )}
    </>
  )
}

/**
 * Under a note's text: "Research requested" while an agent hasn't answered, then its findings (first lines) and the
 * latest follow-up question (all of them are in the sheet).
 */
function NoteResearch({ note, followUps, now, isNew }: { note: Note; followUps: NoteFollowUp[]; now: Date; isNew: boolean }) {
  const state = researchState(note)
  if (state === 'none') return null
  if (state === 'requested') {
    return (
      <span className="note-research-tag">
        <SearchIcon size={13} />
        Research requested
      </span>
    )
  }
  const earlier = followUps.length - 1
  return (
    <>
      <div className="note-findings">
        <span className="note-findings-who">
          <SearchIcon size={13} />
          {findingsMeta(note, now)}
          {isNew && <span className="note-new">New</span>}
        </span>
        <p className="note-findings-text clamped">
          <Linkify text={note.findings!} />
        </p>
      </div>
      {earlier > 0 && (
        <span className="note-follow-ups-more">
          {earlier} earlier {earlier === 1 ? 'question' : 'questions'}
        </span>
      )}
      <FollowUpThread followUps={followUps.slice(-1)} now={now} clamped />
    </>
  )
}
