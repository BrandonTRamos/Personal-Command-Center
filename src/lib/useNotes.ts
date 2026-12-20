import { useCallback, useMemo } from 'react'
import { toNote, toFollowUp } from './modelRows'
import { mockFollowUps, mockNotes } from '../data/mock'
import type { Note, NoteFollowUp } from '../data/types'
import { backendConfigured, client } from './backend'
import { noteLabel, shownNotes } from './notes'
import { paged } from './pageSize'
import { liveList, localList, mapRows } from './useLiveList'

export type NoteFields = { title?: string; text: string; research: boolean }
export type NoteEdit = NoteFields & { removeFindings?: boolean }

const NO_FINDINGS = { findings: undefined, researchSource: undefined, researchedAt: undefined }
const edited = (note: Note, edit: NoteEdit): Note => ({
  ...note,
  title: edit.title,
  text: edit.text,
  research: edit.research,
  updatedAt: new Date().toISOString(),
  ...(edit.removeFindings ? NO_FINDINGS : {}),
})

export type NotesApi = {
  notes: Note[]
  ready: boolean
  add: (fields: NoteFields) => void
  update: (id: string, edit: NoteEdit) => void
  remove: (id: string) => void
  moveToTask: (id: string, taskId: string, saved: Promise<boolean>) => void
  restore: (id: string) => void
  followUps: NoteFollowUp[]
  ask: (noteId: string, question: string) => void
  markSeen: (id: string, at: string) => void
}

const useNoteList = backendConfigured
  ? liveList('notes', 'Note', () => client!.models.Note.observeQuery(paged()), mapRows(toNote))
  : localList(() => mockNotes(new Date()))
const useFollowUpList = backendConfigured
  ? liveList('noteFollowUps', 'Follow-up', () => client!.models.NoteFollowUp.observeQuery(paged()), mapRows(toFollowUp))
  : localList(() => mockFollowUps(new Date()))

export function useNotes(): NotesApi {
  const { items, ready, write } = useNoteList()
  const { items: followUps, write: writeFollowUp } = useFollowUpList()
  const find = useCallback((id: string) => items.find((n) => n.id === id), [items])

  const dropFollowUps = useCallback(
    (noteId: string) => {
      for (const f of followUps.filter((candidate) => candidate.noteId === noteId)) {
        void writeFollowUp(f.id, null, 'remove a follow-up question', () =>
          client!.models.NoteFollowUp.delete({ id: f.id }),
        )
      }
    },
    [followUps, writeFollowUp],
  )

  const add = useCallback(
    (fields: NoteFields) => {
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const note: Note = { id, ...fields, createdAt: now, updatedAt: now }
      void write(
        id,
        note,
        `add “${noteLabel(note)}”`,
        () =>
          client!.models.Note.create({ id, title: fields.title ?? null, text: fields.text, research: fields.research }),
        { creates: true },
      )
    },
    [write],
  )

  const update = useCallback(
    (id: string, edit: NoteEdit) => {
      const note = find(id)
      if (!note) return
      const shown = edited(note, edit)
      // Findings are left alone unless removed, so ones an agent posts while the sheet is open aren't lost.
      const cleared = edit.removeFindings ? { findings: null, researchSource: null, researchedAt: null } : {}
      void write(id, shown, `save “${noteLabel(shown)}”`, () =>
        client!.models.Note.update({
          id,
          title: edit.title ?? null,
          text: edit.text,
          research: edit.research,
          ...cleared,
        }),
      ).then((ok) => ok && edit.removeFindings && dropFollowUps(id))
    },
    [find, write, dropFollowUps],
  )

  const remove = useCallback(
    (id: string) => {
      const note = find(id)
      if (!note) return
      void write(id, null, `delete “${noteLabel(note)}”`, () => client!.models.Note.delete({ id })).then(
        (ok) => ok && dropFollowUps(id),
      )
    },
    [find, write, dropFollowUps],
  )

  const moveToTask = useCallback(
    (id: string, taskId: string, saved: Promise<boolean>) => {
      const note = find(id)
      if (!note) return
      void write(
        id,
        { ...note, taskId, updatedAt: new Date().toISOString() },
        `move “${noteLabel(note)}” to Tasks`,
        async () => {
          if (!(await saved)) throw new Error('The task was not saved')
          return client!.models.Note.update({ id, taskId })
        },
      )
    },
    [find, write],
  )

  const restore = useCallback(
    (id: string) => {
      const note = find(id)
      if (!note) return
      void write(
        id,
        { ...note, taskId: undefined, updatedAt: new Date().toISOString() },
        `put “${noteLabel(note)}” back`,
        () => client!.models.Note.update({ id, taskId: null }),
      )
    },
    [find, write],
  )

  const ask = useCallback(
    (noteId: string, question: string) => {
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const followUp: NoteFollowUp = { id, noteId, question, createdAt: now, updatedAt: now }
      void writeFollowUp(
        id,
        followUp,
        'ask your follow-up question',
        () => client!.models.NoteFollowUp.create({ id, noteId, question }),
        { creates: true },
      )
    },
    [writeFollowUp],
  )

  const markSeen = useCallback(
    (id: string, at: string) => {
      const note = find(id)
      if (!note) return
      // Only this field is written, so it can't overwrite findings an agent posts at the same moment.
      void write(
        id,
        { ...note, researchSeenAt: at, updatedAt: new Date().toISOString() },
        `mark “${noteLabel(note)}” as read`,
        () => client!.models.Note.update({ id, researchSeenAt: at }),
      )
    },
    [find, write],
  )

  const notes = useMemo(() => shownNotes(items), [items])
  return { notes, ready, add, update, remove, moveToTask, restore, followUps, ask, markSeen }
}
