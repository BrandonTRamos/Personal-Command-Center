import { useState, type SubmitEvent } from 'react'
import { CategoryField, CategoryTag } from '../components/CategoryField'
import { DueTimeFields } from '../components/DueTimeFields'
import { Linkify, RowOpen } from '../components/Linkify'
import { PriorityPicker } from '../components/PriorityPicker'
import { PriorityTag } from '../components/PriorityTag'
import { RepeatField } from '../components/RepeatField'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { RowActions } from '../components/RowActions'
import { DescriptionButton, DescriptionSheet } from '../components/TaskDescription'
import { TaskSearch } from '../components/TaskSearch'
import type { NewTask, Priority, Task } from '../data/types'
import { toISODate } from '../lib/dates'
import { useNow } from '../lib/now'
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
  priorityOf,
  sortTasks,
  taskCategories,
} from '../lib/tasks'

type Filter = 'upcoming' | 'done'

type Props = {
  tasks: Task[]
  onToggle: (id: string) => void
  onAdd: (task: NewTask) => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onClearCompleted: () => void
}

const sourceOf = (t: Task) => t.source ?? 'You'

export function TasksDesktop({ tasks, onToggle, onAdd, onOpen, onDelete, onClearCompleted }: Props) {
  const now = useNow()
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<Priority>('normal')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [describing, setDescribing] = useState<string | null>(null)
  const described = tasks.find((t) => t.id === describing)
  // `YYYY-MM-DD`, or '' for no date.
  const [due, setDue] = useState(() => toISODate(now))
  const [time, setTime] = useState('')
  const [reminder, setReminder] = useState<Reminder>({ kind: 'none' })
  const [repeat, setRepeat] = useState(() => stateFor(null, null, toISODate(now)))
  const repeatCheck = checkRepeat(repeat, due || toISODate(now))
  const showDone = filter === 'done'

  const open = tasks.filter((t) => !t.done)
  const overdueCount = open.filter((t) => isOverdue(t, now)).length
  const summary = `${open.length} open${overdueCount ? ` · ${overdueCount} overdue` : ''}`

  const sources = [...new Set(tasks.map(sourceOf))].sort((a, b) =>
    a === 'You' ? -1 : b === 'You' ? 1 : a.localeCompare(b),
  )
  const pool = (showDone ? tasks.filter((t) => t.done) : open).filter(
    (t) => !hidden.has(sourceOf(t)) && matchesSearch(t, query, now),
  )
  const groups = (
    showDone
      ? [{ name: 'Done', items: pool }]
      : GROUP_ORDER.map((name) => ({ name, items: sortTasks(pool.filter((t) => groupOf(t, now) === name)) }))
  ).filter((g) => g.items.length > 0)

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
    setRepeat(stateFor(null, null, toISODate(now)))
  }

  return (
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">{summary}</div>
          <h1 className="title">Tasks</h1>
        </div>
        <div className="dt-actions">
          {showDone && tasks.some((t) => t.done) && (
            <button type="button" className="pill danger" onClick={onClearCompleted}>
              Delete all completed
            </button>
          )}
          <div className="segmented dt-segmented" role="group" aria-label="Filter">
            <button type="button" aria-pressed={!showDone} onClick={() => setFilter('upcoming')}>
              Upcoming
            </button>
            <button type="button" aria-pressed={showDone} onClick={() => setFilter('done')}>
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
            <span className="tb-due">{showDone ? 'Completed' : 'Due'}</span>
            <span />
          </div>
          {groups.map((g) => (
            <div key={g.name}>
              <h3 className="tb-group" data-overdue={g.name === 'Overdue'}>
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
                    {(t.repeat || t.category || reminderLabel(t)) && (
                      <span className="tb-tagline">
                        <RepeatTag task={t} />
                        <ReminderTag task={t} />
                        <CategoryTag task={t} />
                      </span>
                    )}
                    {t.description && (
                      <span className="row-sub">
                        <Linkify text={t.description} />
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
                  <span className="tb-due" data-overdue={isOverdue(t, now)}>
                    {t.done ? doneLabel(t, now) : dueLabel(t, now)}
                  </span>
                  <RowActions
                    title={t.title}
                    before={<DescriptionButton task={t} onOpen={() => setDescribing(t.id)} />}
                    onEdit={() => onOpen(t.id)}
                    onDelete={() => onDelete(t.id)}
                  />
                </div>
              ))}
            </div>
          ))}
          {groups.length === 0 && (
            <div className="empty tb-empty">
              {query.trim()
                ? `No ${showDone ? 'completed ' : ''}tasks match “${query.trim()}”.`
                : showDone
                  ? 'Nothing completed yet.'
                  : 'All clear. Nothing coming up.'}
            </div>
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
              Description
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
      {described && (
        <DescriptionSheet
          task={described}
          onClose={() => setDescribing(null)}
          onEdit={() => {
            setDescribing(null)
            onOpen(described.id)
          }}
        />
      )}
    </div>
  )
}
