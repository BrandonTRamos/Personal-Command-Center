// Notes (More > Notes): rules shared by the app and the MCP add_note tool. No DOM or AWS imports.
import type { NewTask, Note } from '../data/types'
import { dayLabel } from './briefings'

export const NOTE_TITLE_MAX = 200
export const NOTE_TEXT_MAX = 5000
/** Task titles are capped at 200 characters (add_task); a longer first line is cut with an ellipsis. */
const TASK_TITLE_MAX = 200

/** Trimmed title and text, or why they can't be saved. An empty title is no title. */
export function checkNote(input: { title?: string | null; text?: string | null }):
  | { ok: true; title?: string; text: string }
  | { ok: false; error: string } {
  const title = (input.title ?? '').trim()
  const text = (input.text ?? '').trim()
  if (!text) return { ok: false, error: 'text is required' }
  if (title.length > NOTE_TITLE_MAX) return { ok: false, error: `title must be at most ${NOTE_TITLE_MAX} characters` }
  if (text.length > NOTE_TEXT_MAX) return { ok: false, error: `text must be at most ${NOTE_TEXT_MAX} characters` }
  return { ok: true, ...(title ? { title } : {}), text }
}

/** How a note is named in messages ("Couldn't delete “…”"): its title, else the start of its text. */
export function noteLabel(note: Pick<Note, 'title' | 'text'>): string {
  const name = note.title?.trim() || note.text.trim().split('\n')[0]
  return name.length > 40 ? `${name.slice(0, 39)}…` : name
}

/** Notes still on the Notes screen (not turned into a task), newest first. */
export function shownNotes(notes: Note[]): Note[] {
  return notes.filter((n) => !n.taskId).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}

const fTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

/** "Inbox agent · Today, 9:14 AM", "You · Yesterday, 6:02 PM", "You · Mon, Oct 19, 8:00 AM". */
export function noteMeta(note: Note, now: Date): string {
  const who = note.source || 'You'
  if (!note.createdAt) return who
  const at = new Date(note.createdAt)
  return `${who} · ${dayLabel(at, now)}, ${fTime.format(at)}`
}

/**
 * The task a note becomes ("Make it a task"), as the add-task sheet's starting values: the title (else the text's
 * first line) as the task's title, and the whole text as its notes unless the title already says it all. Due today;
 * an agent's note keeps the agent as the task's source.
 */
export function taskFromNote(note: Note, today: string): NewTask {
  const firstLine = note.text.split('\n').find((line) => line.trim())?.trim() ?? ''
  const heading = note.title?.trim() || firstLine
  const title = heading.length > TASK_TITLE_MAX ? `${heading.slice(0, TASK_TITLE_MAX - 1)}…` : heading
  const sameAsTitle = !note.title?.trim() && note.text.trim() === title
  return {
    title,
    due: today,
    description: sameAsTitle ? undefined : note.text.trim(),
    priority: 'normal',
    ...(note.source ? { source: note.source } : {}),
  }
}
