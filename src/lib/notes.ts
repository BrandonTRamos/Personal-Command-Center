import { groupBy } from './lists'
import { clockTime } from './dates'
import type { NewTask, Note, NoteFollowUp } from '../data/types'
import { dayLabel } from './briefings'
import { messageLabel } from './messageLabel'

export const NOTE_TITLE_MAX = 200
export const NOTE_TEXT_MAX = 5000
export const FINDINGS_MAX = 20000
export const QUESTION_MAX = 1000
const TASK_TITLE_MAX = 200

export function checkNote(input: {
  title?: string | null
  text?: string | null
}): { ok: true; title?: string; text: string } | { ok: false; error: string } {
  const title = (input.title ?? '').trim(),
    text = (input.text ?? '').trim()
  if (!text) return { ok: false, error: 'text is required' }
  if (title.length > NOTE_TITLE_MAX) return { ok: false, error: `title must be at most ${NOTE_TITLE_MAX} characters` }
  if (text.length > NOTE_TEXT_MAX) return { ok: false, error: `text must be at most ${NOTE_TEXT_MAX} characters` }
  return { ok: true, ...(title ? { title } : {}), text }
}

export const noteLabel = (note: Pick<Note, 'title' | 'text'>) =>
  messageLabel(note.title?.trim() || note.text.trim().split('\n')[0])
export const shownNotes = (notes: Note[]) =>
  notes.filter((n) => !n.taskId).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))

function whoWhen(who: string, iso: string | undefined, now: Date): string {
  if (!iso) return who
  const at = new Date(iso)
  return `${who} · ${dayLabel(at, now)}, ${clockTime(at)}`
}

export const noteMeta = (note: Note, now: Date) => whoWhen(note.source || 'You', note.createdAt, now)
export const findingsMeta = (note: Note, now: Date) => whoWhen(note.researchSource || 'Agent', note.researchedAt, now)
export const researchState = (note: Pick<Note, 'research' | 'findings'>): 'none' | 'requested' | 'done' =>
  note.findings ? 'done' : note.research ? 'requested' : 'none'

export const researchQueue = (notes: Note[]) =>
  notes
    .filter((n) => !n.taskId && researchState(n) === 'requested')
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))

export function researchRefusal(note: Pick<Note, 'research' | 'taskId'> | null): string | null {
  if (!note) return 'No note with that id'
  if (note.taskId) return 'That note was made into a task and is no longer on the Notes screen'
  return note.research ? null : "That note doesn't ask for research (the user turned Research off)"
}

export function checkFindings(value: unknown): { ok: true; findings: string } | { ok: false; error: string } {
  if (value !== undefined && value !== null && typeof value !== 'string')
    return { ok: false, error: 'findings must be a string' }
  const findings = (value ?? '').trim()
  if (!findings) return { ok: false, error: 'findings is required' }
  if (findings.length > FINDINGS_MAX) return { ok: false, error: `findings must be at most ${FINDINGS_MAX} characters` }
  return { ok: true, findings }
}

export function checkQuestion(value: string): { ok: true; question: string } | { ok: false; error: string } {
  const question = value.trim()
  if (!question) return { ok: false, error: 'Type a question first' }
  if (question.length > QUESTION_MAX) return { ok: false, error: `Questions can be at most ${QUESTION_MAX} characters` }
  return { ok: true, question }
}

export const canAskFollowUp = (note: Pick<Note, 'findings' | 'taskId'>) => Boolean(note.findings) && !note.taskId
const askedOrder = (a: NoteFollowUp, b: NoteFollowUp) =>
  (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id)
export const followUpsOf = (noteId: string, followUps: NoteFollowUp[]) =>
  followUps.filter((f) => f.noteId === noteId).sort(askedOrder)

export function followUpThreads(followUps: NoteFollowUp[]) {
  const threads = groupBy(followUps, (f) => f.noteId)
  for (const thread of threads.values()) thread.sort(askedOrder)
  return (noteId: string) => threads.get(noteId) ?? []
}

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

export function followUpRefusal(
  followUp: NoteFollowUp | null,
  note: Pick<Note, 'taskId'> | null,
  noteId: string,
): string | null {
  if (!followUp) return 'No follow-up question with that id'
  if (followUp.noteId !== noteId) return `That follow-up question is about another note (note_id ${followUp.noteId})`
  if (!note) return 'No note with that id'
  return note.taskId ? 'That note was made into a task and is no longer on the Notes screen' : null
}

export const askedMeta = (followUp: NoteFollowUp, now: Date) => whoWhen('You', followUp.createdAt, now)
export const answerMeta = (followUp: NoteFollowUp, now: Date) =>
  whoWhen(followUp.answeredBy || 'Agent', followUp.answeredAt, now)
export const askLabel = (note: Pick<Note, 'researchSource'>) => `Ask ${note.researchSource || 'the agent'} a follow-up`

function followUpText(followUps: NoteFollowUp[]): string {
  if (!followUps.length) return ''
  const items = followUps.map((f) =>
    f.answer ? `Q: ${f.question}\nA (${f.answeredBy || 'agent'}): ${f.answer}` : `Q: ${f.question}\n(no answer yet)`,
  )
  return `Follow-ups:\n${items.join('\n\n')}`
}

export function taskFromNote(note: Note, today: string, followUps: NoteFollowUp[] = []): NewTask {
  const firstLine =
    note.text
      .split('\n')
      .find((line) => line.trim())
      ?.trim() ?? ''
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

export function latestResearchAt(note: Pick<Note, 'researchedAt'>, followUps: NoteFollowUp[]): string | undefined {
  let latest = note.researchedAt
  for (const f of followUps) if (f.answer && f.answeredAt && (!latest || f.answeredAt > latest)) latest = f.answeredAt
  return latest
}

export type NewResearch = { note: Note; kind: 'findings' | 'answer'; at: string }

export function newResearch(notes: Note[], followUps: NoteFollowUp[]): NewResearch[] {
  const byNote = groupBy(followUps, (f) => f.noteId)
  return notes
    .flatMap((note): NewResearch[] => {
      if (!canAskFollowUp(note)) return []
      const at = latestResearchAt(note, byNote.get(note.id) ?? [])
      if (!at || (note.researchSeenAt && note.researchSeenAt >= at)) return []
      return [{ note, kind: at === note.researchedAt ? 'findings' : 'answer', at }]
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

export const newResearchLabel = (items: NewResearch[]) =>
  items.length === 1
    ? items[0].kind === 'answer'
      ? 'Answer ready'
      : 'Research ready'
    : `${items.length} research updates`

export function notesSummary(notes: Note[], followUps: NoteFollowUp[]): string {
  const base = `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`
  const fresh = newResearch(notes, followUps)
  if (fresh.length === 1 && fresh[0].kind === 'answer') return `${base} · 1 answer ready`
  if (fresh.length > 0) return `${base} · ${fresh.length} research ready`
  const pending = notes.filter((n) => researchState(n) === 'requested').length
  return pending > 0 ? `${base} · ${pending} researching` : base
}

const DOSSIER_TEXT = 220
const DOSSIER_LINE_BREAKS = 4

export const isDossierNote = (note: Pick<Note, 'findings' | 'text'>) =>
  Boolean(note.findings) ||
  note.text.trim().length > DOSSIER_TEXT ||
  (note.text.match(/\n/g)?.length ?? 0) >= DOSSIER_LINE_BREAKS

export type NoteLayoutItem = { kind: 'dossier'; note: Note } | { kind: 'compact-row'; notes: Note[] }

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

export const shortNoteDay = (iso: string | undefined, now: Date) => (iso ? dayLabel(new Date(iso), now) : '')
export const followUpCount = (count: number) =>
  count <= 0 ? '' : `${count} ${count === 1 ? 'follow-up' : 'follow-ups'}`

export type NoteFilter = 'all' | 'ready' | 'pending' | 'scratch'
export type NoteFilterChip = { id: NoteFilter; label: string; count: number; highlight?: boolean }
const BUCKETS: { id: Exclude<NoteFilter, 'all'>; label: string }[] = [
  { id: 'ready', label: 'Ready' },
  { id: 'pending', label: 'Pending' },
  { id: 'scratch', label: 'Scratch' },
]

export function noteBucket(note: Pick<Note, 'research' | 'findings'>): Exclude<NoteFilter, 'all'> {
  const state = researchState(note)
  return state === 'done' ? 'ready' : state === 'requested' ? 'pending' : 'scratch'
}

export const matchesNoteFilter = (note: Pick<Note, 'research' | 'findings'>, filter: NoteFilter) =>
  filter === 'all' || noteBucket(note) === filter
export const filterForNewNote = (filter: NoteFilter, note: Pick<Note, 'research'>): NoteFilter =>
  matchesNoteFilter(note, filter) ? filter : 'all'

export function noteFilterChips(
  notes: Note[],
  followUps: NoteFollowUp[],
  active: NoteFilter = 'all',
): NoteFilterChip[] {
  const counts = { ready: 0, pending: 0, scratch: 0 }
  for (const n of notes) counts[noteBucket(n)]++
  if (BUCKETS.filter((b) => counts[b.id] > 0).length <= 1 && active === 'all') return []
  const highlight = newResearch(notes, followUps).length > 0
  return [
    { id: 'all', label: 'All', count: notes.length },
    ...BUCKETS.filter((b) => counts[b.id] > 0 || b.id === active).map((b): NoteFilterChip => ({
      ...b,
      count: counts[b.id],
      ...(b.id === 'ready' && highlight ? { highlight } : {}),
    })),
  ]
}
