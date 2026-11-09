import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mockSummaries } from '../data/mock'
import type { NewTask, Summary } from '../data/types'
import { taskFromSummary } from './briefActions'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { briefDayFilter, onBriefDay, showingNow } from './briefDay'
import { toISODate } from './dates'
import { useOptimisticList } from './useOptimistic'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import { useSavedCopy } from './useSavedCopy'

/** What was just taken off the brief, kept for a few seconds so it can be undone. */
export type Cleared =
  | { kind: 'done'; item: Summary }
  | { kind: 'task'; item: Summary; taskId: string }
  | { kind: 'snooze'; item: Summary; until: string }

export type Brief = {
  /** Items showing now: today's and any snoozed into today, not checked off or still snoozed. Oldest first. */
  brief: Summary[]
  /** The item taken off most recently, kept for a few seconds so it can be undone. */
  cleared: Cleared | null
  complete: (id: string) => void
  /** Turns the item into a task due today (keeping the agent as its source) and takes it off the brief. */
  makeTask: (id: string) => void
  /** Hides the item until `until` (ISO); it then shows on that day's brief. */
  snooze: (id: string, until: string) => void
  undo: () => void
}

/** How the brief makes and removes tasks ("Make it a task" and its Undo). */
export type BriefTasks = {
  add: (task: NewTask) => { id: string; saved: Promise<boolean> }
  remove: (id: string) => void
}

const UNDO_MS = 8000

/** Remembers the last cleared item briefly so the UI can offer Undo. */
function useUndoWindow() {
  const [cleared, setCleared] = useState<Cleared | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const remember = useCallback((entry: Cleared) => {
    window.clearTimeout(timer.current)
    setCleared(entry)
    timer.current = window.setTimeout(() => setCleared(null), UNDO_MS)
  }, [])

  const forget = useCallback(() => {
    window.clearTimeout(timer.current)
    setCleared(null)
  }, [])

  return { cleared, remember, forget }
}

const oldestFirst = (a: Summary, b: Summary) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
const localDate = (iso: string) => toISODate(new Date(iso))

/** Today's brief from a list of items. */
function visible(items: Summary[], now: Date): Summary[] {
  const day = toISODate(now)
  const at = now.toISOString()
  return items.filter((s) => onBriefDay(s, day, localDate) && showingNow(s, at)).sort(oldestFirst)
}

function useLocalSummaries(now: Date, tasks: BriefTasks): Brief {
  const [items, setItems] = useState<Summary[]>(() => mockSummaries(now))
  const { cleared, remember, forget } = useUndoWindow()
  const patch = useCallback(
    (id: string, change: Partial<Summary>) =>
      setItems((prev) => prev.map((s) => (s.id === id ? { ...s, ...change } : s))),
    [],
  )
  const find = useCallback((id: string) => items.find((s) => s.id === id), [items])

  const complete = useCallback(
    (id: string) => {
      const item = find(id)
      if (!item) return
      patch(id, { completedAt: new Date().toISOString() })
      remember({ kind: 'done', item })
    },
    [find, patch, remember],
  )

  const makeTask = useCallback(
    (id: string) => {
      const item = find(id)
      if (!item) return
      const { id: taskId } = tasks.add(taskFromSummary(item, toISODate(new Date())))
      patch(id, { completedAt: new Date().toISOString(), taskId })
      remember({ kind: 'task', item, taskId })
    },
    [find, patch, remember, tasks],
  )

  const snooze = useCallback(
    (id: string, until: string) => {
      const item = find(id)
      if (!item) return
      patch(id, { snoozedUntil: until })
      remember({ kind: 'snooze', item, until })
    },
    [find, patch, remember],
  )

  const undo = useCallback(() => {
    if (!cleared) return
    if (cleared.kind === 'snooze') patch(cleared.item.id, { snoozedUntil: undefined })
    else patch(cleared.item.id, { completedAt: undefined, taskId: undefined })
    if (cleared.kind === 'task') tasks.remove(cleared.taskId)
    forget()
  }, [cleared, forget, patch, tasks])

  const brief = useMemo(() => visible(items, now), [items, now])
  return { brief, cleared, complete, makeTask, snooze, undo }
}

// Changes show at once (useOptimisticList) rather than when the live query echoes them a few seconds later.
// A cold start shows the brief saved on this device for today until the live query answers (useSavedCopy).
function useBackendSummaries(now: Date, tasks: BriefTasks): Brief {
  const date = toISODate(now)
  const { saved, accept } = useSavedCopy<Summary>('brief', date)
  const { items, receive, write } = useOptimisticList<Summary>(() => saved ?? [])
  const { cleared, remember, forget } = useUndoWindow()
  const resumed = useResumeCount()

  useEffect(() => {
    const sub = client!.models.Summary.observeQuery(paged({ filter: briefDayFilter(date) })).subscribe({
      next: ({ items, isSynced }) => {
        splashLoaded('brief')
        const list = accept(
          () =>
            items.map((s): Summary => ({
            id: s.id,
            date: s.date,
            source: s.source,
            text: s.text,
            completedAt: s.completedAt ?? undefined,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
            links: (s.links ?? []).flatMap((l) => (l ? [{ label: l.label, url: l.url }] : [])),
            snoozedUntil: s.snoozedUntil ?? undefined,
            taskId: s.taskId ?? undefined,
          })),
          isSynced,
          date,
        )
        if (list) receive(list)
      },
      error: (err) => {
        splashLoaded('brief')
        console.error('Summary subscription failed', err)
      },
    })
    return () => sub.unsubscribe()
  }, [accept, date, receive, resumed])

  const find = useCallback((id: string) => items.find((s) => s.id === id), [items])

  const complete = useCallback(
    (id: string) => {
      const item = find(id)
      if (!item) return
      const completedAt = new Date().toISOString()
      void write(id, { ...item, completedAt }, `clear “${item.text}”`, () =>
        client!.models.Summary.update({ id, completedAt }),
      )
      remember({ kind: 'done', item })
    },
    [find, remember, write],
  )

  const makeTask = useCallback(
    (id: string) => {
      const item = find(id)
      if (!item) return
      const { id: taskId, saved } = tasks.add(taskFromSummary(item, toISODate(new Date())))
      const completedAt = new Date().toISOString()
      // The item leaves the brief now; it's marked on the server once the task is saved, and comes back if that fails.
      void write(id, { ...item, completedAt, taskId }, `move “${item.text}” to Tasks`, async () => {
        if (!(await saved)) throw new Error('The task was not saved')
        return client!.models.Summary.update({ id, completedAt, taskId })
      })
      remember({ kind: 'task', item, taskId })
    },
    [find, remember, tasks, write],
  )

  const snooze = useCallback(
    (id: string, until: string) => {
      const item = find(id)
      if (!item) return
      void write(id, { ...item, snoozedUntil: until }, `snooze “${item.text}”`, () =>
        client!.models.Summary.update({ id, snoozedUntil: until }),
      )
      remember({ kind: 'snooze', item, until })
    },
    [find, remember, write],
  )

  const undo = useCallback(() => {
    if (!cleared) return
    // `null` clears a field; undefined would leave it untouched.
    const { item } = cleared
    const id = item.id
    if (cleared.kind === 'snooze')
      void write(id, { ...item, snoozedUntil: undefined }, `undo snoozing “${item.text}”`, () =>
        client!.models.Summary.update({ id, snoozedUntil: null }),
      )
    else
      void write(id, { ...item, completedAt: undefined, taskId: undefined }, `put “${item.text}” back`, () =>
        client!.models.Summary.update({ id, completedAt: null, taskId: null }),
      )
    if (cleared.kind === 'task') tasks.remove(cleared.taskId)
    forget()
  }, [cleared, forget, tasks, write])

  const brief = useMemo(() => visible(items, now), [items, now])
  return { brief, cleared, complete, makeTask, snooze, undo }
}

/** Today's agent-written brief items, and what can be done with them. */
export const useSummaries = backendConfigured ? useBackendSummaries : useLocalSummaries
