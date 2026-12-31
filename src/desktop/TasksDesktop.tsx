import { TaskRowDetails } from '../components/TaskRowDetails'
import { ViewSwitch } from '../components/ViewSwitch'
import { useTabMotion } from '../lib/useTabMotion'
import { useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { MovedToTodayUndo } from '../components/MovedToTodayUndo'
import { LaterButton } from '../components/LaterButton'
import { RowActions } from '../components/RowActions'
import { LateText } from '../components/TaskDueTag'
import { FollowUpDot, TaskCounts } from '../components/TaskCounts'
import { TaskSearch } from '../components/TaskSearch'
import { WaitingButton, WaitingSheet } from '../components/WaitingSheet'
import type { NewTask, Task, Waiting } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import { ruleLabel } from '../lib/repeat'
import {
  taskList,
  type TaskTab,
  doneLabel,
  dueLabel,
  isOverdue,
  matchesSearch,
  oneDayLater,
  rowNote,
  taskCategories,
} from '../lib/tasks'
import { emptyTasksText } from '../lib/taskEmpty'
import { followUpOn, isWaiting } from '../lib/waiting'
import { RECENT_DONE_DAYS } from '../lib/taskFeed'
import { useMoveToToday } from '../lib/useMoveToToday'
import '../screens/tasks.css'
import { AddedByMenu } from './AddedByMenu'
import { AddLine } from './AddLine'

type Props = {
  tasks: Task[]
  onToggle: (id: string) => void
  onAdd: (task: NewTask) => void
  addLineRef: RefObject<HTMLInputElement | null>
  onOpen: (id: string | null) => void
  /** The open task's details, beside the list when they fit and over the page when they don't. */
  details: ReactNode
  /** The task whose details are beside the list. */
  besideId: string | undefined
  onDelete: (id: string) => void
  onClearCompleted: () => void
  onReschedule: (id: string, due: string) => void
  onSetWaiting: (id: string, waiting: Waiting | null) => void
  allCompleted: boolean
  onLoadCompleted: () => void
}

const sourceOf = (t: Task) => t.source ?? 'You'
const DATE_HEADING: Record<TaskTab, string> = { upcoming: 'Due', waiting: 'Follow up', done: 'Completed' }

export function TasksDesktop({
  tasks,
  onToggle,
  onAdd,
  addLineRef,
  onOpen,
  details,
  besideId,
  onDelete,
  onClearCompleted,
  onReschedule,
  onSetWaiting,
  allCompleted,
  onLoadCompleted,
}: Props) {
  const now = useNow()
  const [filter, setFilter] = useState<TaskTab>('upcoming')
  const { content: motionRef, onClickCapture } = useTabMotion(filter)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [query, setQuery] = useState('')
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  const waitingTask = tasks.find((t) => t.id === waitingFor)
  const today = toISODate(now)
  const showDone = filter === 'done'
  const showWaiting = filter === 'waiting'

  const { open, waiting, completed, pool, late, followUps, groups } = useMemo(
    () => taskList(tasks, now, filter, (t) => !hidden.has(sourceOf(t)) && matchesSearch(t, query, now)),
    [tasks, now, filter, hidden, query],
  )
  const sources = useMemo(
    () => [...new Set(tasks.map(sourceOf))].sort((a, b) => (a === 'You' ? -1 : b === 'You' ? 1 : a.localeCompare(b))),
    [tasks],
  )
  const categories = useMemo(() => taskCategories(tasks), [tasks])

  const lateGroup = filter === 'upcoming' ? groups.find((g) => g.name === 'Late') : undefined
  const rescue = useMoveToToday(tasks, lateGroup?.items ?? [], today, onReschedule)

  // Leaving Tasks closes the details before the next page paints, or they'd open over it.
  useLayoutEffect(() => () => onOpen(null), [onOpen])

  const dateColumn = (t: Task) => {
    if (t.done) return doneLabel(t, now)
    if (!showWaiting) return dueLabel(t, now)
    if (!t.followUp) return '—'
    if (t.followUp === today) return 'Today'
    const day = fromISODate(t.followUp)
    return `${weekdayShort(day)}, ${monthDay(day)}`
  }

  const quietDate = (t: Task) => (showWaiting ? !followUpOn(t, today, true) : t.done || !t.due)

  const toggleSource = (source: string) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (!next.delete(source)) next.add(source)
      return next
    })

  const row = (t: Task) => {
    const overdue = isOverdue(t, now)
    return (
      <div key={t.id} className="tb-row" data-beside={t.id === besideId} data-late={overdue}>
        <label className="check">
          <input type="checkbox" aria-label={`Complete ${t.title}`} checked={t.done} onChange={() => onToggle(t.id)} />
        </label>
        <RowOpen id={`task-${t.id}`} current={t.id === besideId} onOpen={() => onOpen(t.id)}>
          <span className="tb-task">
            <span className={t.done ? 'tb-title done-text' : 'tb-title'}>
              <Linkify text={t.title} />
            </span>
            {/* Also holds what the columns show, for when the list is too narrow for them. */}
            <TaskRowDetails task={t} now={now} text={rowNote(t)} waiting="who" />
          </span>
          <span className="tb-due" data-overdue={overdue} data-quiet={quietDate(t)}>
            {!overdue && <span className="sr-only">{DATE_HEADING[filter]} </span>}
            {overdue ? <LateText task={t} now={now} /> : dateColumn(t)}
          </span>
          {t.repeat && (
            <span className="tb-repeat">
              <span className="sr-only">Repeats: </span>
              {ruleLabel(t.repeat, t.repeatFrom)}
            </span>
          )}
          {t.category && (
            <span className="tb-category">
              <span className="sr-only">Category: </span>
              {t.category}
            </span>
          )}
          {t.source && (
            <span className="tb-source">
              <span className="sr-only">from </span>
              {t.source}
            </span>
          )}
        </RowOpen>
        <RowActions
          title={t.title}
          before={
            <>
              {!t.done && !isWaiting(t) && (
                <LaterButton
                  title={t.title}
                  label={oneDayLater(t, now).label}
                  onLater={() => onReschedule(t.id, oneDayLater(t, now).due)}
                />
              )}
              <WaitingButton task={t} onOpen={() => setWaitingFor(t.id)} />
            </>
          }
          onDelete={() => onDelete(t.id)}
        />
      </div>
    )
  }

  return (
    <div className="dt-content dt-tasks">
      <header className="dt-head">
        <h1 className="title">Tasks</h1>
        <div className="eyebrow-date">
          <TaskCounts open={open.length} late={late} waiting={waiting.length} />
        </div>
        <div className="dt-task-tools">
          <TaskSearch value={query} onChange={setQuery} />
          <AddedByMenu
            sources={sources.map((name) => ({ name, open: open.filter((t) => sourceOf(t) === name).length }))}
            hidden={hidden}
            onToggle={toggleSource}
            onShowAll={() => setHidden(new Set())}
          />
          <ViewSwitch
            label="Filter"
            onClickCapture={onClickCapture}
            value={filter}
            onChange={(next) => {
              setFilter(next)
              if (next === 'done') onLoadCompleted()
            }}
            options={[
              { value: 'upcoming', label: 'Upcoming', count: open.length },
              {
                value: 'waiting',
                label: 'Waiting',
                count: waiting.length,
                extra: <FollowUpDot count={followUps} />,
              },
              { value: 'done', label: 'Completed', count: allCompleted && completed.length },
            ]}
          />
        </div>
      </header>

      <AddLine onAdd={onAdd} categories={categories} inputRef={addLineRef} />

      <div className="task-split" data-beside={besideId !== undefined}>
        <section className="tb task-groups" aria-label="Task list">
          <MovedToTodayUndo titles={rescue.titles} onUndo={rescue.undo} />
          <div ref={motionRef} className="task-groups">
            {/* Only once every completed task is loaded, so "all" means all. */}
            {showDone && allCompleted && completed.length > 0 && (
              <button type="button" className="pill danger" onClick={onClearCompleted}>
                Delete all completed
              </button>
            )}
            {groups.length > 0 && (
              <div className="card task-list">
                {/* For the eye only. Each row reads out its own labels. */}
                <div className="tb-head" aria-hidden="true">
                  <span className="tb-task">Task</span>
                  <span className="tb-due">{DATE_HEADING[filter]}</span>
                  <span className="tb-repeat">Repeats</span>
                  <span className="tb-category">Category</span>
                  <span className="tb-source">Added by</span>
                </div>
                {groups.map((g) => (
                  <div key={g.name} className="task-panel">
                    <div className="group-head-row">
                      <h2 aria-label={`${g.name} · ${g.items.length}`} data-late={g.name === 'Late'}>
                        {g.name} <span>{g.items.length}</span>
                      </h2>
                      {g.name === 'Late' && rescue.canMove && (
                        <button type="button" className="overdue-rescue" onClick={rescue.move}>
                          Move to today
                        </button>
                      )}
                    </div>
                    {g.items.map(row)}
                  </div>
                ))}
              </div>
            )}
            {groups.length === 0 && (allCompleted || !showDone) && (
              <div className="empty tb-empty">
                {/* Nothing is shown, so any task that matches the search is one Added by hides. */}
                {emptyTasksText(filter, query, pool.filter((t) => matchesSearch(t, query, now)).length)}
              </div>
            )}
            {showDone && !allCompleted && (
              <p className="muted-13 older-done">Loading tasks completed more than {RECENT_DONE_DAYS} days ago…</p>
            )}
          </div>
        </section>
        {details}
      </div>

      {waitingTask && (
        <WaitingSheet task={waitingTask} now={now} onSave={onSetWaiting} onClose={() => setWaitingFor(null)} />
      )}
    </div>
  )
}
