import { useCallback, useMemo, useState } from 'react'
import { useUndoWindow } from './useJustDone'
import { mockDecisions, mockSummaries } from '../data/mock'
import type { Schema } from '../../amplify/data/resource'
import type { Decision, NewTask, Summary } from '../data/types'
import { type Cleared, taskFromSummary, undoFields, undoneItem } from './briefActions'
import { backendConfigured, client } from './backend'
import { paged } from './pageSize'
import { briefDayFilter, briefForToday, nextDecisionChange } from './briefDay'
import { useTickAt } from './now'
import { toISODate } from './dates'
import { liveList } from './useLiveList'
import { useResponses } from './useDecisions'

export type Brief = {
  /** Visible ordinary items and pending questions, oldest first. */
  brief: (Summary | Decision)[]
  responses: ReturnType<typeof useResponses>['responses']
  /** Cleared ordinary items plus questions answered or dismissed on this local day. */
  doneCount: number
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

function useBriefView(items: Summary[], questions: Decision[] | null, now: Date) {
  const next = useMemo(() => nextDecisionChange(questions ?? [], now), [questions, now])
  useTickAt(next, now)
  return useMemo(() => briefForToday(items, questions ?? [], now), [items, questions, now])
}

function useLocalSummaries(now: Date, tasks: BriefTasks): Brief {
  const [demo] = useState(() => mockDecisions(now))
  const { questions, responses } = useResponses(toISODate(now), demo)
  const [items, setItems] = useState<Summary[]>(() => mockSummaries(now))
  const { value: cleared, remember, forget } = useUndoWindow<Cleared>()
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
    patch(cleared.item.id, undoneItem(cleared))
    if (cleared.kind === 'task') tasks.remove(cleared.taskId)
    forget()
  }, [cleared, forget, patch, tasks])

  const view = useBriefView(items, questions, now)
  return { ...view, responses, cleared, complete, makeTask, snooze, undo }
}

const useSummaryList = liveList(
  'brief', 'Summary',
  date => client!.models.Summary.observeQuery(paged({ filter: briefDayFilter(date) })),
  (items: Schema['Summary']['type'][]) => items.map((s): Summary => ({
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
)

function useBackendSummaries(now: Date, tasks: BriefTasks): Brief {
  const { questions, responses } = useResponses(toISODate(now))
  const { items, write } = useSummaryList(toISODate(now))
  const { value: cleared, remember, forget } = useUndoWindow<Cleared>()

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
    const { item } = cleared
    const id = item.id
    const wording = cleared.kind === 'snooze' ? `undo snoozing “${item.text}”` : `put “${item.text}” back`
    void write(id, undoneItem(cleared), wording, () => client!.models.Summary.update({ id, ...undoFields(cleared) }))
    if (cleared.kind === 'task') tasks.remove(cleared.taskId)
    forget()
  }, [cleared, forget, tasks, write])

  const view = useBriefView(items, questions, now)
  return { ...view, responses, cleared, complete, makeTask, snooze, undo }
}

/** Today's agent-written brief items, and what can be done with them. */
export const useSummaries = backendConfigured ? useBackendSummaries : useLocalSummaries
