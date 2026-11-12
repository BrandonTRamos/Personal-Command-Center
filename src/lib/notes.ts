// Notes (More > Notes): rules shared by the app and the MCP add_note tool. No DOM or AWS imports.
import type { NewTask, Note } from '../data/types'
import { dayLabel } from './briefings'

export const NOTE_TITLE_MAX = 200
export const NOTE_TEXT_MAX = 5000
/** Research findings an agent posts (MCP post_research); well under AppSync's 240 KB message cap. */
export const FINDINGS_MAX = 20000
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

function whoWhen(who: string, iso: string | undefined, now: Date): string {
  if (!iso) return who
  const at = new Date(iso)
  return `${who} · ${dayLabel(at, now)}, ${fTime.format(at)}`
}

/** "Inbox agent · Today, 9:14 AM", "You · Yesterday, 6:02 PM", "You · Mon, Oct 19, 8:00 AM". */
export function noteMeta(note: Note, now: Date): string {
  return whoWhen(note.source || 'You', note.createdAt, now)
}

/** Who posted a note's research findings and when: "Research agent · Today, 10:02 AM". */
export function findingsMeta(note: Note, now: Date): string {
  return whoWhen(note.researchSource || 'Agent', note.researchedAt, now)
}

/**
 * Research (the note's Research switch): `requested` while it's on and no findings have come back, `done` once an
 * agent has posted findings (MCP post_research), else `none`.
 */
export function researchState(note: Pick<Note, 'research' | 'findings'>): 'none' | 'requested' | 'done' {
  if (note.findings) return 'done'
  return note.research ? 'requested' : 'none'
}

/** The notes agents should research (MCP get_research_requests): still on the Notes screen, oldest first. */
export function researchQueue(notes: Note[]): Note[] {
  return notes
    .filter((n) => !n.taskId && researchState(n) === 'requested')
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
}

/** Why an agent can't post findings on this note (null = it can). Posting again replaces earlier findings. */
export function researchRefusal(note: Pick<Note, 'research' | 'taskId'> | null): string | null {
  if (!note) return 'No note with that id'
  if (note.taskId) return 'That note was made into a task and is no longer on the Notes screen'
  if (!note.research) return "That note doesn't ask for research (the user turned Research off)"
  return null
}

/** Findings, trimmed, or why they can't be posted. Line breaks are kept. */
export function checkFindings(value: unknown): { ok: true; findings: string } | { ok: false; error: string } {
  if (value !== undefined && value !== null && typeof value !== 'string') return { ok: false, error: 'findings must be a string' }
  const findings = (value ?? '').trim()
  if (!findings) return { ok: false, error: 'findings is required' }
  if (findings.length > FINDINGS_MAX) return { ok: false, error: `findings must be at most ${FINDINGS_MAX} characters` }
  return { ok: true, findings }
}

/**
 * The task a note becomes ("Make it a task"), as the add-task sheet's starting values: the title (else the text's
 * first line) as the task's title, and the whole text as its notes unless the title already says it all, followed by
 * any research findings (the note leaves the screen, so they'd be lost otherwise). Due today; an agent's note keeps
 * the agent as the task's source.
 */
export function taskFromNote(note: Note, today: string): NewTask {
  const firstLine = note.text.split('\n').find((line) => line.trim())?.trim() ?? ''
  const heading = note.title?.trim() || firstLine
  const title = heading.length > TASK_TITLE_MAX ? `${heading.slice(0, TASK_TITLE_MAX - 1)}…` : heading
  const sameAsTitle = !note.title?.trim() && note.text.trim() === title
  const findings = note.findings?.trim() ? `Research (${note.researchSource || 'agent'}):\n${note.findings.trim()}` : ''
  const description = [sameAsTitle ? '' : note.text.trim(), findings].filter(Boolean).join('\n\n')
  return {
    title,
    due: today,
    description: description || undefined,
    priority: 'normal',
    ...(note.source ? { source: note.source } : {}),
  }
}
