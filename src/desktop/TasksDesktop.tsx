import { useMemo, useState } from 'react'
import { QuickAdd } from '../components/AddTaskSheet'
import { CategoryTag } from '../components/CategoryField'
import { Linkify, RowOpen } from '../components/Linkify'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { LaterButton } from '../components/LaterButton'
import { RowActions } from '../components/RowActions'
import { NotesButton, NotesSheet } from '../components/TaskNotes'
import { TaskSearch } from '../components/TaskSearch'
import { FollowUpTag, WaitingTag } from '../components/WaitingTag'
import { WaitingButton, WaitingSheet } from '../components/WaitingSheet'
import type { NewTask, Task, Waiting } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import {
  taskList,
  type TaskTab,
  addedLabel,
  doneLabel,
  dueLabel,
  isOverdue,
  matchesSearch,
  oneDayLater,
  priorityOf,
  taskCategories,
  taskNotes,
} from '../lib/tasks'
import { followUpOn, isWaiting } from '../lib/waiting'
import { RECENT_DONE_DAYS } from '../lib/taskFeed'
import '../screens/tasks.css'

type Props = {
  tasks: Task[]
  onToggle: (id: string) => void
  onAdd: (task: NewTask) => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onClearCompleted: () => void
  /** Moves a task to another day (`YYYY-MM-DD`). */
  onReschedule: (id: string, due: string) => void
  /** From the stopwatch button: into waiting (or update it), or back to open with null. */
  onSetWaiting: (id: string, waiting: Waiting | null) => void
  /** False while only recent completions are loaded (`tasks` keeps RECENT_DONE_DAYS of them). */
  allCompleted: boolean
  /** Loads every older completed task; called when the Completed tab opens. */
  onLoadCompleted: () => void
}

const sourceOf = (t: Task) => t.source ?? 'You'

export function TasksDesktop({
  tasks,
  onToggle,
  onAdd,
  onOpen,
  onDelete,
  onClearCompleted,
  onReschedule,
  onSetWaiting,
  allCompleted,
  onLoadCompleted,
}: Props) {
  const now = useNow()
  const [filter, setFilter] = useState<TaskTab>('upcoming')
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [query, setQuery] = useState('')
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = tasks.find((t) => t.id === notesFor)
  // The task whose waiting form (stopwatch button) is open.
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  const waitingTask = tasks.find((t) => t.id === waitingFor)
  const today = toISODate(now)
  const showDone = filter === 'done'
  const showWaiting = filter === 'waiting'

  const { open, waiting, completed, summary, followUps, groups } = useMemo(
    () => taskList(tasks, now, filter, t => !hidden.has(sourceOf(t)) && matchesSearch(t, query, now)),
    [tasks, now, filter, hidden, query],
  )
  const sources = useMemo(() => [...new Set(tasks.map(sourceOf))].sort((a, b) =>
    a === 'You' ? -1 : b === 'You' ? 1 : a.localeCompare(b),
  ), [tasks])
  const categories = useMemo(() => taskCategories(tasks), [tasks])
  // The date beside each row is the completion day, follow-up day while waiting, or due date.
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
        <div className="eyebrow-date">{summary}</div>
      </header>

      <div className="dt-split">
        <section className="tb task-groups" aria-label="Task list">
          <div className="segmented three task-tabs" role="group" aria-label="Filter">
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
          <div className="tb-search">
            <TaskSearch value={query} onChange={setQuery} />
          </div>
          {/* Only once every completed task is loaded, so "all" means all. */}
          {showDone && allCompleted && completed.length > 0 && (
            <button type="button" className="pill danger" onClick={onClearCompleted}>
              Delete all completed
            </button>
          )}
          {groups.map((g) => (
            <div key={g.name} className="card task-panel">
              <h2 aria-label={`${g.name} · ${g.items.length}`}>
                {g.name} <span>{g.items.length}</span>
              </h2>
              {g.items.map((t) => (
                <div key={t.id} className="tb-row">
                  <label className="check">
                    <input
                      type="checkbox"
                      aria-label={`Complete ${t.title}`}
                      checked={t.done}
                      onChange={() => onToggle(t.id)}
                    />
                  </label>
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span className={t.done ? 'done-text' : undefined}>
                      <Linkify text={t.title} />
                    </span>
                    <span className="tb-tagline">
                      <WaitingTag task={t} now={now} />
                      {!showWaiting && <FollowUpTag task={t} now={now} />}
                      <RepeatTag task={t} />
                      <ReminderTag task={t} />
                      <CategoryTag task={t} />
                      {priorityOf(t) === 'normal' ? 'Normal' : <PriorityTag task={t} />}
                      <span>{sourceOf(t)}</span>
                      {t.createdAt && <span>Added {addedLabel(t, now)}</span>}
                    </span>
                    {taskNotes(t) && (
                      <span className="row-sub">
                        <Linkify text={taskNotes(t)} />
                      </span>
                    )}
                  </RowOpen>
                  <span
                    className="tb-due"
                    data-overdue={isOverdue(t, now)}
                    data-follow-up={showWaiting && followUpOn(t, today, true)}
                  >
                    <span className="sr-only">{showDone ? 'Completed' : showWaiting ? 'Follow up' : 'Due'} </span>
                    {dateColumn(t)}
                  </span>
                  <RowActions
                    title={t.title}
                    before={
                      <>
                        {/* Like the phone's swipe left: a day later (tomorrow, or the day after a later date). */}
                        {!t.done && !isWaiting(t) && (
                          <LaterButton
                            title={t.title}
                            label={oneDayLater(t, now).label}
                            onLater={() => onReschedule(t.id, oneDayLater(t, now).due)}
                          />
                        )}
                        <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                        <WaitingButton task={t} onOpen={() => setWaitingFor(t.id)} />
                      </>
                    }
                    onEdit={() => onOpen(t.id)}
                    onDelete={() => onDelete(t.id)}
                  />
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
        </section>

        <aside className="stack-16">
          <QuickAdd onAdd={onAdd} categories={categories} />

          <section className="card side-card" aria-label="Added by">
            <div className="side-label">Added by</div>
            {sources.map((source) => {
              const count = open.filter((t) => sourceOf(t) === source).length
              return (
                <label key={source} className="check-row">
                  <input type="checkbox" checked={!hidden.has(source)} onChange={() => toggleSource(source)} />
                  {source}
                  <span className="count">{count} open</span>
                </label>
              )
            })}
          </section>
        </aside>
      </div>
      {waitingTask && (
        <WaitingSheet task={waitingTask} now={now} onSave={onSetWaiting} onClose={() => setWaitingFor(null)} />
      )}
      {withNotes && (
        <NotesSheet
          task={withNotes}
          onClose={() => setNotesFor(null)}
          onEdit={() => {
            setNotesFor(null)
            onOpen(withNotes.id)
          }}
        />
      )}
    </div>
  )
}
