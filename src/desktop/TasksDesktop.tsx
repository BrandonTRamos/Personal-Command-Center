import { useTabMotion } from '../lib/useTabMotion'
import { useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { MovedToTodayUndo } from '../components/MovedToTodayUndo'
import { PriorityTag } from '../components/PriorityTag'
import { LaterButton } from '../components/LaterButton'
import { RowActions } from '../components/RowActions'
import { LateText } from '../components/TaskDueTag'
import { TaskCounts } from '../components/TaskCounts'
import { TaskSearch } from '../components/TaskSearch'
import { WaitingTag } from '../components/WaitingTag'
import { WaitingButton, WaitingSheet } from '../components/WaitingSheet'
import type { NewTask, Task, Waiting } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import {
  taskList,
  type TaskTab,
  doneLabel,
  dueLabel,
  isOverdue,
  matchesSearch,
  oneDayLater,
  priorityOf,
  rowNote,
  taskCategories,
} from '../lib/tasks'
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

/** The quiet second line: priority, who it's waiting on, category, one line of notes and the agent that added it. */
function TaskLine({ task: t, now }: { task: Task; now: Date }) {
  const note = rowNote(t)
  if (priorityOf(t) === 'normal' && !isWaiting(t) && !t.category && !note && !t.source) return null
  return (
    <span className="tb-line">
      <PriorityTag task={t} />
      <WaitingTag task={t} now={now} />
      {t.category && <span className="tb-part">{t.category}</span>}
      {note && (
        <span className="tb-part tb-note">
          <Linkify text={note} />
        </span>
      )}
      {t.source && <span className="tb-part">from {t.source}</span>}
    </span>
  )
}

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

  const { open, waiting, completed, late, followUps, groups } = useMemo(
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

  const toggleSource = (source: string) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (!next.delete(source)) next.add(source)
      return next
    })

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
          <div onClickCapture={onClickCapture} className="segmented three task-tabs" role="group" aria-label="Filter">
            <button type="button" aria-pressed={filter === 'upcoming'} onClick={() => setFilter('upcoming')}>
              Upcoming <span>{open.length}</span>
            </button>
            <button type="button" aria-pressed={showWaiting} onClick={() => setFilter('waiting')}>
              Waiting <span>{waiting.length}</span>
              {followUps > 0 && (
                <>
                  <span className="bf-tab-dot" aria-hidden="true" />
                  <span className="sr-only">, {followUps} to follow up</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-pressed={showDone}
              onClick={() => {
                setFilter('done')
                onLoadCompleted()
              }}
            >
              Completed {allCompleted && <span>{completed.length}</span>}
            </button>
          </div>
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
            {groups.map((g) => (
              <div key={g.name} className="card task-panel">
                <div className="group-head-row">
                  <h2 aria-label={`${g.name} · ${g.items.length}`}>
                    {g.name} <span>{g.items.length}</span>
                  </h2>
                  {g.name === 'Late' && rescue.canMove && (
                    <button type="button" className="overdue-rescue" onClick={rescue.move}>
                      Move to today
                    </button>
                  )}
                </div>
                {g.items.map((t) => (
                  <div key={t.id} className="tb-row" data-beside={t.id === besideId}>
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={`Complete ${t.title}`}
                        checked={t.done}
                        onChange={() => onToggle(t.id)}
                      />
                    </label>
                    <RowOpen id={`task-${t.id}`} current={t.id === besideId} onOpen={() => onOpen(t.id)}>
                      <span className={t.done ? 'done-text' : undefined}>
                        <Linkify text={t.title} />
                      </span>
                      <TaskLine task={t} now={now} />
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
                    <span
                      className="tb-due"
                      data-overdue={isOverdue(t, now)}
                      data-follow-up={showWaiting && followUpOn(t, today, true)}
                    >
                      {!isOverdue(t, now) && (
                        <span className="sr-only">{showDone ? 'Completed' : showWaiting ? 'Follow up' : 'Due'} </span>
                      )}
                      {isOverdue(t, now) ? <LateText task={t} now={now} /> : dateColumn(t)}
                    </span>
                  </div>
                ))}
              </div>
            ))}
            {groups.length === 0 && (allCompleted || !showDone) && (
              <div className="empty tb-empty">
                {query.trim()
                  ? `No ${showDone ? 'completed ' : showWaiting ? 'waiting ' : ''}tasks match “${query.trim()}”.`
                  : showDone
                    ? 'Nothing completed yet.'
                    : showWaiting
                      ? 'Nothing waiting on anyone. To move a task here, open it and set its status to Waiting.'
                      : 'All clear. Nothing coming up.'}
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
