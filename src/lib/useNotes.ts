import { useCallback, useEffect, useMemo, useState } from 'react'
import { mockFollowUps, mockNotes } from '../data/mock'
import type { Note, NoteFollowUp } from '../data/types'
import { backendConfigured, client } from './backend'
import { noteLabel, shownNotes } from './notes'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

export type NoteFields = { title?: string; text: string; research: boolean }
/**
 * An edit from the note sheet; `removeFindings` clears the agent's findings and the follow-up questions about them
 * (with Research on, it's researched again).
 */
export type NoteEdit = NoteFields & { removeFindings?: boolean }

const NO_FINDINGS = { findings: undefined, researchSource: undefined, researchedAt: undefined }

/** The note as shown after an edit. */
function edited(note: Note, edit: NoteEdit): Note {
  return { ...note, title: edit.title, text: edit.text, research: edit.research, ...(edit.removeFindings ? NO_FINDINGS : {}) }
}

export type NotesApi = {
  /** Notes on the Notes screen, newest first (not ones turned into tasks). */
  notes: Note[]
  /** False until the first list (saved or live) has arrived. */
  ready: boolean
  add: (fields: NoteFields) => void
  update: (id: string, edit: NoteEdit) => void
  remove: (id: string) => void
  /** Takes the note off the screen as task `taskId`, once `saved` (the task's save) resolves true. */
  moveToTask: (id: string, taskId: string, saved: Promise<boolean>) => void
  /** Puts a note turned into a task back (its Undo). */
  restore: (id: string) => void
  /** Every follow-up question about notes' findings (followUpsOf picks a note's). */
  followUps: NoteFollowUp[]
  /** Asks the agents a follow-up question about a note's findings; an agent answers it later. */
  ask: (noteId: string, question: string) => void
  /** Records that the user has seen a note's research up to `at` (latestResearchAt), so it leaves Today's pill. */
  markSeen: (id: string, at: string) => void
}

function useLocalNotes(): NotesApi {
  const [items, setItems] = useState<Note[]>(() => mockNotes(new Date()))
  const [followUps, setFollowUps] = useState<NoteFollowUp[]>(() => mockFollowUps(new Date()))
  const dropFollowUps = useCallback((noteId: string) => setFollowUps((prev) => prev.filter((f) => f.noteId !== noteId)), [])
  const patch = useCallback(
    (id: string, change: (note: Note) => Note) =>
      setItems((prev) => prev.map((n) => (n.id === id ? { ...change(n), updatedAt: new Date().toISOString() } : n))),
    [],
  )
  return {
    notes: useMemo(() => shownNotes(items), [items]),
    ready: true,
    add: useCallback((fields: NoteFields) => {
      const now = new Date().toISOString()
      setItems((prev) => [...prev, { id: crypto.randomUUID(), ...fields, createdAt: now, updatedAt: now }])
    }, []),
    update: useCallback(
      (id: string, edit: NoteEdit) => {
        patch(id, (n) => edited(n, edit))
        if (edit.removeFindings) dropFollowUps(id)
      },
      [patch, dropFollowUps],
    ),
    remove: useCallback(
      (id: string) => {
        setItems((prev) => prev.filter((n) => n.id !== id))
        dropFollowUps(id)
      },
      [dropFollowUps],
    ),
    moveToTask: useCallback((id: string, taskId: string) => patch(id, (n) => ({ ...n, taskId })), [patch]),
    restore: useCallback((id: string) => patch(id, (n) => ({ ...n, taskId: undefined })), [patch]),
    followUps,
    // Demo mode has no agents, so a question stays waiting for an answer.
    ask: useCallback((noteId: string, question: string) => {
      const now = new Date().toISOString()
      setFollowUps((prev) => [...prev, { id: crypto.randomUUID(), noteId, question, createdAt: now, updatedAt: now }])
    }, []),
    markSeen: useCallback((id: string, at: string) => patch(id, (n) => ({ ...n, researchSeenAt: at })), [patch]),
  }
}

// Changes show at once (useOptimisticList); a cold start shows the copy saved on this device until the live query
// answers (useSavedCopy).
function useBackendNotes(): NotesApi {
  const { saved, accept } = useSavedCopy<Note>('notes')
  const { items, receive, write } = useOptimisticList<Note>(() => saved ?? [])
  const [ready, setReady] = useState(saved !== null)
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Note.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = accept(
          () =>
            items.map((n): Note => ({
              id: n.id,
              title: n.title ?? undefined,
              text: n.text,
              source: n.source ?? undefined,
              taskId: n.taskId ?? undefined,
              research: n.research ?? undefined,
              findings: n.findings ?? undefined,
              researchSource: n.researchSource ?? undefined,
              researchedAt: n.researchedAt ?? undefined,
              researchSeenAt: n.researchSeenAt ?? undefined,
              createdAt: n.createdAt,
              updatedAt: n.updatedAt,
            })),
          isSynced,
        )
        if (!list) return
        receive(list)
        setReady(true)
      },
      error: (err) => {
        setReady(true)
        console.error('Note subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [accept, receive, resumed])

  const followUpCopy = useSavedCopy<NoteFollowUp>('noteFollowUps')
  const acceptFollowUps = followUpCopy.accept
  const followUpList = useOptimisticList<NoteFollowUp>(() => followUpCopy.saved ?? [])
  const { receive: receiveFollowUps, write: writeFollowUp } = followUpList

  useEffect(() => {
    const sub = client!.models.NoteFollowUp.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptFollowUps(
          () =>
            items.map((f): NoteFollowUp => ({
              id: f.id,
              noteId: f.noteId,
              question: f.question,
              answer: f.answer ?? undefined,
              answeredBy: f.answeredBy ?? undefined,
              answeredAt: f.answeredAt ?? undefined,
              createdAt: f.createdAt,
              updatedAt: f.updatedAt,
            })),
          isSynced,
        )
        if (list) receiveFollowUps(list)
      },
      error: (err) => console.error('Follow-up subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [acceptFollowUps, receiveFollowUps, resumed])

  const find = useCallback((id: string) => items.find((n) => n.id === id), [items])

  // A note's follow-ups go with it (or with its findings), once the note's own change has saved.
  const dropFollowUps = useCallback(
    (noteId: string) => {
      for (const f of followUpList.items.filter((f) => f.noteId === noteId)) {
        void writeFollowUp(f.id, null, 'remove a follow-up question', () => client!.models.NoteFollowUp.delete({ id: f.id }))
      }
    },
    [followUpList.items, writeFollowUp],
  )

  const add = useCallback(
    (fields: NoteFields) => {
      // The id is made here so the card shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const note: Note = { id, ...fields, createdAt: now, updatedAt: now }
      void write(id, note, `add “${noteLabel(note)}”`, () =>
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
        client!.models.Note.update({ id, title: edit.title ?? null, text: edit.text, research: edit.research, ...cleared }),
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
      // The note leaves now; it's marked on the server once the task is saved, and comes back if that fails.
      void write(id, { ...note, taskId }, `move “${noteLabel(note)}” to Tasks`, async () => {
        if (!(await saved)) throw new Error('The task was not saved')
        return client!.models.Note.update({ id, taskId })
      })
    },
    [find, write],
  )

  const restore = useCallback(
    (id: string) => {
      const note = find(id)
      if (!note) return
      // `null` clears the field; undefined would leave it untouched.
      void write(id, { ...note, taskId: undefined }, `put “${noteLabel(note)}” back`, () =>
        client!.models.Note.update({ id, taskId: null }),
      )
    },
    [find, write],
  )

  const ask = useCallback(
    (noteId: string, question: string) => {
      // The id is made here so the question shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const followUp: NoteFollowUp = { id, noteId, question, createdAt: now, updatedAt: now }
      void writeFollowUp(id, followUp, 'ask your follow-up question', () => client!.models.NoteFollowUp.create({ id, noteId, question }), {
        creates: true,
      })
    },
    [writeFollowUp],
  )

  const markSeen = useCallback(
    (id: string, at: string) => {
      const note = find(id)
      if (!note) return
      // Only this field is written, so it can't overwrite findings an agent posts at the same moment.
      void write(id, { ...note, researchSeenAt: at }, `mark “${noteLabel(note)}” as read`, () =>
        client!.models.Note.update({ id, researchSeenAt: at }),
      )
    },
    [find, write],
  )

  const notes = useMemo(() => shownNotes(items), [items])
  return { notes, ready, add, update, remove, moveToTask, restore, followUps: followUpList.items, ask, markSeen }
}

/** The Notes screen's notes, and what can be done with them. */
export const useNotes = backendConfigured ? useBackendNotes : useLocalNotes
