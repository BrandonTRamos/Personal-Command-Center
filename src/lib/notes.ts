// Notes: rules shared by the app and the MCP add_note tool. No DOM or AWS imports.
import { groupBy } from './lists'
import { clockTime } from './dates'
import type { NewTask, Note, NoteFollowUp } from '../data/types'
import { dayLabel } from './briefings'
import { messageLabel } from './messageLabel'

export const NOTE_TITLE_MAX = 200
export const NOTE_TEXT_MAX = 5000
/** Research findings an agent posts (MCP post_research); well under AppSync's 240 KB message cap. */
export const FINDINGS_MAX = 20000
/** A follow-up question about a note's findings ("Ask a follow-up"). */
export const QUESTION_MAX = 1000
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
  return messageLabel(note.title?.trim() || note.text.trim().split('\n')[0])
}

/** Notes still on the Notes screen (not turned into a task), newest first. */
export function shownNotes(notes: Note[]): Note[] {
  return notes.filter((n) => !n.taskId).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}

function whoWhen(who: string, iso: string | undefined, now: Date): string {
  if (!iso) return who
  const at = new Date(iso)
  return `${who} · ${dayLabel(at, now)}, ${clockTime(at)}`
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

/** A follow-up question, trimmed, or why it can't be asked. */
export function checkQuestion(value: string): { ok: true; question: string } | { ok: false; error: string } {
  const question = value.trim()
  if (!question) return { ok: false, error: 'Type a question first' }
  if (question.length > QUESTION_MAX) return { ok: false, error: `Questions can be at most ${QUESTION_MAX} characters` }
  return { ok: true, question }
}

/** Follow-up questions can be asked once an agent has posted findings, while the note is on the Notes screen. */
export function canAskFollowUp(note: Pick<Note, 'findings' | 'taskId'>): boolean {
  return Boolean(note.findings) && !note.taskId
}

/** A note's follow-up questions, in the order they were asked. */
export function followUpsOf(noteId: string, followUps: NoteFollowUp[]): NoteFollowUp[] {
  return followUps.filter((f) => f.noteId === noteId).sort(askedOrder)
}

export function followUpThreads(followUps: NoteFollowUp[]) {
  const threads = groupBy(followUps, f => f.noteId)
  for (const thread of threads.values()) thread.sort(askedOrder)
  return (noteId: string) => threads.get(noteId) ?? []
}

const askedOrder = (a: NoteFollowUp, b: NoteFollowUp) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id)

/**
 * The questions agents should answer (MCP get_research_requests): unanswered, on notes still on the Notes screen with
 * findings, oldest first, each with its note.
 */
export function followUpQueue(notes: Note[], followUps: NoteFollowUp[]): { followUp: NoteFollowUp; note: Note }[] {
  const byId = new Map(notes.map((n) => [n.id, n]))
  return followUps
    .filter((f) => !f.answer)
    .sort(askedOrder)
    .flatMap((followUp) => {
      const note = byId.get(followUp.noteId)
      return note && canAskFollowUp(note) ? [{ followUp, note }] : []
    })
}

/** Why an agent can't answer this follow-up question on note `noteId` (null = it can). Answering again replaces the answer. */
export function followUpRefusal(followUp: NoteFollowUp | null, note: Pick<Note, 'taskId'> | null, noteId: string): string | null {
  if (!followUp) return 'No follow-up question with that id'
  if (followUp.noteId !== noteId) return `That follow-up question is about another note (note_id ${followUp.noteId})`
  if (!note) return 'No note with that id'
  if (note.taskId) return 'That note was made into a task and is no longer on the Notes screen'
  return null
}

/** "You · Today, 10:14 AM": when a follow-up was asked. */
export function askedMeta(followUp: NoteFollowUp, now: Date): string {
  return whoWhen('You', followUp.createdAt, now)
}

/** "Research agent · Today, 10:20 AM": who answered a follow-up and when. */
export function answerMeta(followUp: NoteFollowUp, now: Date): string {
  return whoWhen(followUp.answeredBy || 'Agent', followUp.answeredAt, now)
}

/** The ask box's label, naming the agent that researched it: "Ask Research agent a follow-up". */
export function askLabel(note: Pick<Note, 'researchSource'>): string {
  return `Ask ${note.researchSource || 'the agent'} a follow-up`
}

/** Follow-ups as text for a task's notes: "Q: …" then "A (agent): …", or "(no answer yet)". */
function followUpText(followUps: NoteFollowUp[]): string {
  if (!followUps.length) return ''
  const items = followUps.map((f) =>
    f.answer ? `Q: ${f.question}\nA (${f.answeredBy || 'agent'}): ${f.answer}` : `Q: ${f.question}\n(no answer yet)`,
  )
  return `Follow-ups:\n${items.join('\n\n')}`
}

/**
 * The task a note becomes ("Make it a task"), as the add-task sheet's starting values: the title (else the text's
 * first line) as the task's title, and the whole text as its notes unless the title already says it all, followed by
 * any research findings (the note leaves the screen, so they'd be lost otherwise). Due today; an agent's note keeps
 * the agent as the task's source. Follow-up questions and answers (`followUps`, the note's own) come after the findings.
 */
export function taskFromNote(note: Note, today: string, followUps: NoteFollowUp[] = []): NewTask {
  const firstLine = note.text.split('\n').find((line) => line.trim())?.trim() ?? ''
  const heading = note.title?.trim() || firstLine
  const title = heading.length > TASK_TITLE_MAX ? `${heading.slice(0, TASK_TITLE_MAX - 1)}…` : heading
  const sameAsTitle = !note.title?.trim() && note.text.trim() === title
  const findings = note.findings?.trim() ? `Research (${note.researchSource || 'agent'}):\n${note.findings.trim()}` : ''
  const description = [sameAsTitle ? '' : note.text.trim(), findings, findings ? followUpText(followUps) : '']
    .filter(Boolean)
    .join('\n\n')
  return {
    title,
    due: today,
    description: description || undefined,
    priority: 'normal',
    ...(note.source ? { source: note.source } : {}),
  }
}

/** The newest research on a note: the later of its findings and its follow-ups' answers (ISO), or undefined. */
export function latestResearchAt(note: Pick<Note, 'researchedAt'>, followUps: NoteFollowUp[]): string | undefined {
  let latest = note.researchedAt
  for (const f of followUps) if (f.answer && f.answeredAt && (!latest || f.answeredAt > latest)) latest = f.answeredAt
  return latest
}

/** Research the user hasn't opened yet: new findings, or an answer to a follow-up question. */
export type NewResearch = { note: Note; kind: 'findings' | 'answer'; at: string }

/**
 * Notes on the Notes screen with findings or answers newer than the user last opened them (`researchSeenAt`), newest
 * first. `answer` when the newest unseen thing is a follow-up answer, else `findings`. Shown as a pill on Today.
 */
export function newResearch(notes: Note[], followUps: NoteFollowUp[]): NewResearch[] {
  const byNote = groupBy(followUps, f => f.noteId)
  return notes
    .flatMap((note): NewResearch[] => {
      if (!canAskFollowUp(note)) return []
      const at = latestResearchAt(note, byNote.get(note.id) ?? [])
      if (!at || (note.researchSeenAt && note.researchSeenAt >= at)) return []
      return [{ note, kind: at === note.researchedAt ? 'findings' : 'answer', at }]
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

/** Today's pill: "Research ready", "Answer ready", or "3 research updates". */
export function newResearchLabel(items: NewResearch[]): string {
  if (items.length === 1) return items[0].kind === 'answer' ? 'Answer ready' : 'Research ready'
  return `${items.length} research updates`
}

/**
 * The Notes header: "5 notes", then what needs a look: "· 2 research ready" ("· 1 answer ready" when the one new thing
 * is a follow-up answer), else "· 1 researching" while research is still being worked on.
 */
export function notesSummary(notes: Note[], followUps: NoteFollowUp[]): string {
  const base = `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`
  const fresh = newResearch(notes, followUps)
  if (fresh.length === 1 && fresh[0].kind === 'answer') return `${base} · 1 answer ready`
  if (fresh.length > 0) return `${base} · ${fresh.length} research ready`
  const pending = notes.filter((n) => researchState(n) === 'requested').length
  return pending > 0 ? `${base} · ${pending} researching` : base
}

// Layout: Research Dossiers and the compact grid (notes redesign 03).

/** Text longer than this (trimmed) makes a note a full-width Dossier card. */
const DOSSIER_TEXT = 220
/** As many line breaks as this make a note a Dossier too. */
const DOSSIER_LINE_BREAKS = 4

/**
 * Whether a note gets a full-width Dossier card: it has findings, or its text is long (over 220 characters, or 4 or
 * more line breaks). Other notes go in the compact grid.
 */
export function isDossierNote(note: Pick<Note, 'findings' | 'text'>): boolean {
  if (note.findings) return true
  if (note.text.trim().length > DOSSIER_TEXT) return true
  return (note.text.match(/\n/g)?.length ?? 0) >= DOSSIER_LINE_BREAKS
}

/** What the Notes list renders: a full-width Dossier card, or a run of short notes packed into the compact grid. */
export type NoteLayoutItem = { kind: 'dossier'; note: Note } | { kind: 'compact-row'; notes: Note[] }

/**
 * The notes (newest first) as Dossier cards and compact rows: each Dossier note on its own, each run of short notes
 * between them as one compact row, so the order stays exactly as given.
 */
export function layoutNotes(notes: Note[]): NoteLayoutItem[] {
  const items: NoteLayoutItem[] = []
  for (const note of notes) {
    const last = items[items.length - 1]
    if (isDossierNote(note)) items.push({ kind: 'dossier', note })
    else if (last?.kind === 'compact-row') last.notes.push(note)
    else items.push({ kind: 'compact-row', notes: [note] })
  }
  return items
}

/** A compact card's day for a note of Brandon's: "Today", "Yesterday", "Mon, Oct 19", or '' with no date. */
export function shortNoteDay(iso: string | undefined, now: Date): string {
  return iso ? dayLabel(new Date(iso), now) : ''
}

/** The Dossier's findings line adds "1 follow-up" / "3 follow-ups" ('' with none). */
export function followUpCount(count: number): string {
  if (count <= 0) return ''
  return `${count} ${count === 1 ? 'follow-up' : 'follow-ups'}`
}

/** The Notes screen's status chips: every note, or one bucket. */
export type NoteFilter = 'all' | 'ready' | 'pending' | 'scratch'

export type NoteFilterChip = {
  id: NoteFilter
  label: string
  count: number
  /** True on Ready while a note has findings or a follow-up answer not yet opened. */
  highlight?: boolean
}

const BUCKETS: { id: Exclude<NoteFilter, 'all'>; label: string }[] = [
  { id: 'ready', label: 'Ready' },
  { id: 'pending', label: 'Pending' },
  { id: 'scratch', label: 'Scratch' },
]

/** Which chip a note sits under: research findings (ready), research asked for (pending), or neither (scratch). */
export function noteBucket(note: Pick<Note, 'research' | 'findings'>): Exclude<NoteFilter, 'all'> {
  const state = researchState(note)
  return state === 'done' ? 'ready' : state === 'requested' ? 'pending' : 'scratch'
}

/** Whether a note shows under a chip. */
export function matchesNoteFilter(note: Pick<Note, 'research' | 'findings'>, filter: NoteFilter): boolean {
  return filter === 'all' || noteBucket(note) === filter
}

/**
 * The chip to show after adding a note (quick capture or the + sheet): the one that's on while it shows the new note,
 * else All, so the note just added is never hidden. A new note has no findings, so only Research decides its bucket.
 */
export function filterForNewNote(filter: NoteFilter, note: Pick<Note, 'research'>): NoteFilter {
  return matchesNoteFilter(note, filter) ? filter : 'all'
}

/**
 * The chip strip: All, then each bucket that has notes, with counts. None while every note sits in one bucket (the
 * chips would add nothing), unless a bucket's chip is on: then it stays, even emptied, so it can be seen and cleared.
 */
export function noteFilterChips(notes: Note[], followUps: NoteFollowUp[], active: NoteFilter = 'all'): NoteFilterChip[] {
  const counts = { ready: 0, pending: 0, scratch: 0 }
  for (const n of notes) counts[noteBucket(n)]++
  const used = BUCKETS.filter((b) => counts[b.id] > 0).length
  if (used <= 1 && active === 'all') return []
  const highlight = newResearch(notes, followUps).length > 0
  return [
    { id: 'all', label: 'All', count: notes.length },
    ...BUCKETS.filter((b) => counts[b.id] > 0 || b.id === active).map(
      (b): NoteFilterChip => ({ ...b, count: counts[b.id], ...(b.id === 'ready' && highlight ? { highlight } : {}) }),
    ),
  ]
}
