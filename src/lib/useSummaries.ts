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
import { liveList, localList } from './useLiveList'
import { useResponses } from './useDecisions'

export type Brief = {
  brief: (Summary | Decision)[]
  updates: Summary[]
  responses: ReturnType<typeof useResponses>['responses']
  doneCount: number
  cleared: Cleared | null
  complete: (id: string) => void
  makeTask: (id: string) => void
  snooze: (id: string, until: string) => void
  undo: () => void
}

export type BriefTasks = {
  add: (task: NewTask) => { id: string; saved: Promise<boolean> }
  remove: (id: string) => void
}

const useSummaryList = backendConfigured
  ? liveList(
      'brief',
      'Summary',
      (date) => client!.models.Summary.observeQuery(paged({ filter: briefDayFilter(date) })),
      (items: Schema['Summary']['type'][]) =>
        items.map((s): Summary => ({
          id: s.id,
          date: s.date,
          source: s.source,
          text: s.text,
          kind: s.kind ?? undefined,
          completedAt: s.completedAt ?? undefined,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          links: (s.links ?? []).flatMap((l) => (l ? [{ label: l.label, url: l.url }] : [])),
          snoozedUntil: s.snoozedUntil ?? undefined,
          taskId: s.taskId ?? undefined,
        })),
    )
  : localList(() => mockSummaries(new Date()))

export function useSummaries(now: Date, tasks: BriefTasks): Brief {
  const [demo] = useState(() => (backendConfigured ? undefined : mockDecisions(now)))
  const day = toISODate(now)
  const { questions, responses } = useResponses(day, demo)
  const { items, write } = useSummaryList(day)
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
    const wording = cleared.kind === 'snooze' ? `undo snoozing “${item.text}”` : `put “${item.text}” back`
    void write(item.id, undoneItem(cleared), wording, () =>
      client!.models.Summary.update({ id: item.id, ...undoFields(cleared) }),
    )
    if (cleared.kind === 'task') tasks.remove(cleared.taskId)
    forget()
  }, [cleared, forget, tasks, write])

  const next = useMemo(() => nextDecisionChange(questions ?? [], now), [questions, now])
  useTickAt(next, now)
  const view = useMemo(() => briefForToday(items, questions ?? [], now), [items, questions, now])
  return { ...view, responses, cleared, complete, makeTask, snooze, undo }
}
