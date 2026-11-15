import { useState, type SubmitEvent } from 'react'
import { CategoryField, CategoryTag } from '../components/CategoryField'
import { DueTimeFields } from '../components/DueTimeFields'
import { Linkify, RowOpen } from '../components/Linkify'
import { PriorityPicker } from '../components/PriorityPicker'
import { PriorityTag } from '../components/PriorityTag'
import { RepeatField } from '../components/RepeatField'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { LaterButton } from '../components/LaterButton'
import { RowActions } from '../components/RowActions'
import { NotesButton, NotesSheet } from '../components/TaskNotes'
import { TaskSearch } from '../components/TaskSearch'
import { FollowUpTag, WaitingTag } from '../components/WaitingTag'
import { WaitingButton, WaitingSheet } from '../components/WaitingSheet'
import type { NewTask, Priority, Task, Waiting } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import { chooseDue, initialDue, quickAddDue } from '../lib/quickAdd'
import { checkRepeat, stateFor } from '../lib/repeat'
import { reminderLabel, type Reminder } from '../lib/taskTime'
import {
  GROUP_ORDER,
  addedLabel,
  doneLabel,
  dueLabel,
  groupOf,
  isOverdue,
  matchesSearch,
  oneDayLater,
  priorityOf,
  sortCompleted,
  sortTasks,
  taskCategories,
  taskNotes,
} from '../lib/tasks'
import { followUpOn, isWaiting, waitingGroups } from '../lib/waiting'
import { RECENT_DONE_DAYS } from '../lib/taskFeed'

type Filter = 'upcoming' | 'waiting' | 'done'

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
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<Priority>('normal')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = tasks.find((t) => t.id === notesFor)
  // The task whose waiting form (stopwatch button) is open.
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  const waitingTask = tasks.find((t) => t.id === waitingFor)
  const today = toISODate(now)
  // Follows today (so a tab left open overnight moves on) until a date is picked. `YYYY-MM-DD`, or '' for no date.
  const [dueChoice, setDueChoice] = useState(initialDue)
  const due = quickAddDue(dueChoice, today)
  const setDue = (value: string) => setDueChoice(chooseDue(value))
  const [time, setTime] = useState('')
  const [reminder, setReminder] = useState<Reminder>({ kind: 'none' })
  const [repeat, setRepeat] = useState(() => stateFor(null, null, today))
  const repeatCheck = checkRepeat(repeat, due || today)
  const showDone = filter === 'done'
  const showWaiting = filter === 'waiting'

  // Waiting tasks have their own tab; Upcoming is what you can act on.
  const open = tasks.filter((t) => !t.done && !isWaiting(t))
  const waiting = tasks.filter(isWaiting)
  const overdueCount = open.filter((t) => isOverdue(t, now)).length
  const summary = [
    `${open.length} open`,
    overdueCount && `${overdueCount} overdue`,
    waiting.length && `${waiting.length} waiting`,
  ]
    .filter(Boolean)
    .join(' · ')
  const followUps = waiting.filter((t) => followUpOn(t, today, true)).length

  const sources = [...new Set(tasks.map(sourceOf))].sort((a, b) =>
    a === 'You' ? -1 : b === 'You' ? 1 : a.localeCompare(b),
  )
  const pool = (showDone ? tasks.filter((t) => t.done) : showWaiting ? waiting : open).filter(
    (t) => !hidden.has(sourceOf(t)) && matchesSearch(t, query, now),
  )
  const groups = (
    showDone
      ? [{ name: 'Done', items: sortCompleted(pool) }]
      : showWaiting
        ? waitingGroups(pool, today)
        : GROUP_ORDER.map((name) => ({ name, items: sortTasks(pool.filter((t) => groupOf(t, now) === name)) }))
  ).filter((g) => g.items.length > 0)
  // The last column: completed day, follow-up day while waiting, else due.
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

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || !repeatCheck.ok) return
    onAdd({
      title: trimmed,
      due: due || null,
      dueTime: time || undefined,
      remindBefore: reminder.kind === 'before' ? reminder.minutes : undefined,
      remindAt: reminder.kind === 'at' ? reminder.time : undefined,
      description: description.trim() || undefined,
      priority,
      category: category.trim() || undefined,
      repeat: repeatCheck.value?.rule,
      repeatFrom: repeatCheck.value?.from,
    })
    setTitle('')
    setDescription('')
    setPriority('normal')
    setCategory('')
    setTime('')
    setReminder({ kind: 'none' })
    setRepeat(stateFor(null, null, today))
  }

  return (
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">{summary}</div>
          <h1 className="title">Tasks</h1>
        </div>
        <div className="dt-actions">
          {/* Only once every completed task is loaded, so "all" means all. */}
          {showDone && allCompleted && tasks.some((t) => t.done) && (
            <button type="button" className="pill danger" onClick={onClearCompleted}>
              Delete all completed
            </button>
          )}
          <div className="segmented three dt-segmented" role="group" aria-label="Filter">
            <button type="button" aria-pressed={filter === 'upcoming'} onClick={() => setFilter('upcoming')}>
              Upcoming
            </button>
            <button type="button" aria-pressed={showWaiting} onClick={() => setFilter('waiting')}>
              Waiting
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
              Completed
            </button>
          </div>
        </div>
      </header>

      <div className="dt-split">
        <section className="card tb" aria-label="Task list">
          <div className="tb-search">
            <TaskSearch value={query} onChange={setQuery} />
          </div>
          <div className="tb-row tb-head">
            <span />
            <span>Task</span>
            <span className="c-priority">Priority</span>
            <span className="c-source">Source</span>
            <span className="c-added">Added</span>
            <span className="tb-due">{showDone ? 'Completed' : showWaiting ? 'Follow up' : 'Due'}</span>
            <span />
          </div>
          {groups.map((g) => (
            <div key={g.name}>
              <h3 className="tb-group" data-overdue={g.name === 'Overdue'} data-follow-up={g.name === 'Follow up'}>
                {g.name} · {g.items.length}
              </h3>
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
                    {(t.repeat || t.category || reminderLabel(t) || isWaiting(t)) && (
                      <span className="tb-tagline">
                        <WaitingTag task={t} now={now} />
                        {!showWaiting && <FollowUpTag task={t} now={now} />}
                        <RepeatTag task={t} />
                        <ReminderTag task={t} />
                        <CategoryTag task={t} />
                      </span>
                    )}
                    {taskNotes(t) && (
                      <span className="row-sub">
                        <Linkify text={taskNotes(t)} />
                      </span>
                    )}
                  </RowOpen>
                  <span className="tb-src c-priority">
                    {priorityOf(t) === 'normal' ? <span className="tb-you">Normal</span> : <PriorityTag task={t} />}
                  </span>
                  <span className="tb-src c-source">
                    {t.source ? <span className="tag">{t.source}</span> : <span className="tb-you">You</span>}
                  </span>
                  <span className="tb-added c-added">{addedLabel(t, now)}</span>
                  <span
                    className="tb-due"
                    data-overdue={isOverdue(t, now)}
                    data-follow-up={showWaiting && followUpOn(t, today, true)}
                  >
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
          <form className="card side-card" onSubmit={submit} aria-label="Quick add">
            <div className="side-label">Quick add</div>
            <label className="qa-label">
              Task
              <input
                className="field"
                type="text"
                placeholder="What needs doing?"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="qa-label">
              Notes
              <textarea
                className="field"
                rows={3}
                placeholder="Optional"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <div className="qa-label">
              Priority
              <PriorityPicker value={priority} onChange={setPriority} />
            </div>
            <div className="qa-label">
              <label htmlFor="quick-add-due">Due</label>
              <div className="qa-due">
                <input
                  id="quick-add-due"
                  className="field"
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                />
                <button type="button" className="btn qa-nodate" aria-pressed={due === ''} onClick={() => setDue('')}>
                  No date
                </button>
              </div>
            </div>
            <DueTimeFields
              id="quick-add"
              due={due}
              time={time}
              onTime={setTime}
              reminder={reminder}
              onReminder={setReminder}
              labelClassName="qa-label"
            />
            <RepeatField id="quick-add" state={repeat} onChange={setRepeat} due={due} labelClassName="qa-label" />
            <CategoryField
              id="quick-add"
              value={category}
              onChange={setCategory}
              suggestions={taskCategories(tasks)}
              labelClassName="qa-label"
            />
            <button type="submit" className="btn primary" disabled={!title.trim() || !repeatCheck.ok}>
              Add task
            </button>
          </form>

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
