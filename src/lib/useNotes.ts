import { useCallback, useEffect, useMemo, useState } from 'react'
import { mockNotes } from '../data/mock'
import type { Note } from '../data/types'
import { backendConfigured, client } from './backend'
import { noteLabel, shownNotes } from './notes'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

export type NoteFields = { title?: string; text: string }

export type NotesApi = {
  /** Notes on the Notes screen, newest first (not ones turned into tasks). */
  notes: Note[]
  /** False until the first list (saved or live) has arrived. */
  ready: boolean
  add: (fields: NoteFields) => void
  update: (id: string, fields: NoteFields) => void
  remove: (id: string) => void
  /** Takes the note off the screen as task `taskId`, once `saved` (the task's save) resolves true. */
  moveToTask: (id: string, taskId: string, saved: Promise<boolean>) => void
  /** Puts a note turned into a task back (its Undo). */
  restore: (id: string) => void
}

function useLocalNotes(): NotesApi {
  const [items, setItems] = useState<Note[]>(() => mockNotes(new Date()))
  const patch = useCallback(
    (id: string, change: Partial<Note>) =>
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, ...change, updatedAt: new Date().toISOString() } : n))),
    [],
  )
  return {
    notes: useMemo(() => shownNotes(items), [items]),
    ready: true,
    add: useCallback((fields: NoteFields) => {
      const now = new Date().toISOString()
      setItems((prev) => [...prev, { id: crypto.randomUUID(), ...fields, createdAt: now, updatedAt: now }])
    }, []),
    update: useCallback((id: string, fields: NoteFields) => patch(id, { title: fields.title, text: fields.text }), [patch]),
    remove: useCallback((id: string) => setItems((prev) => prev.filter((n) => n.id !== id)), []),
    moveToTask: useCallback((id: string, taskId: string) => patch(id, { taskId }), [patch]),
    restore: useCallback((id: string) => patch(id, { taskId: undefined }), [patch]),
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

  const find = useCallback((id: string) => items.find((n) => n.id === id), [items])

  const add = useCallback(
    (fields: NoteFields) => {
      // The id is made here so the card shown now is the same row the server sends back.
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const note: Note = { id, ...fields, createdAt: now, updatedAt: now }
      void write(id, note, `add “${noteLabel(note)}”`, () =>
        client!.models.Note.create({ id, title: fields.title ?? null, text: fields.text }),
      )
    },
    [write],
  )

  const update = useCallback(
    (id: string, fields: NoteFields) => {
      const note = find(id)
      if (!note) return
      const shown = { ...note, title: fields.title, text: fields.text }
      void write(id, shown, `save “${noteLabel(shown)}”`, () =>
        client!.models.Note.update({ id, title: fields.title ?? null, text: fields.text }),
      )
    },
    [find, write],
  )

  const remove = useCallback(
    (id: string) => {
      const note = find(id)
      if (!note) return
      void write(id, null, `delete “${noteLabel(note)}”`, () => client!.models.Note.delete({ id }))
    },
    [find, write],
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

  const notes = useMemo(() => shownNotes(items), [items])
  return { notes, ready, add, update, remove, moveToTask, restore }
}

/** The Notes screen's notes, and what can be done with them. */
export const useNotes = backendConfigured ? useBackendNotes : useLocalNotes
