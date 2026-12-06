import { useEffect, useRef, useState } from 'react'
import { CategoryTag } from '../components/CategoryField'
import { Linkify, RowOpen } from '../components/Linkify'
import { NotesIcon, PlusIcon } from '../components/Icons'
import type { Task, Waiting } from '../data/types'
import { useNow } from '../lib/now'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { NavTitle } from '../components/NavTitle'
import { ReorderList } from '../components/ReorderList'
import { SwipeRow } from '../components/SwipeRow'
import { TaskDueTag } from '../components/TaskDueTag'
import { FollowUpTag } from '../components/WaitingTag'
import { toISODate } from '../lib/dates'
import { useInView } from '../lib/useInView'
import { RECENT_DONE_DAYS } from '../lib/taskFeed'
import {
  GROUP_ORDER,
  groupOf,
  isOverdue,
  matchesTaskFilter,
  movableOverdueTasks,
  oneDayLater,
  priorityOf,
  sameTaskFilter,
  sortCompleted,
  sortTasks,
  taskFilterChips,
  taskMeta,
  taskNotes,
  type TaskQuickFilter,
} from '../lib/tasks'
import { followUpOn, isWaiting, waitingGroups } from '../lib/waiting'
import { SearchButton } from '../components/SearchButton'

type Filter = 'upcoming' | 'waiting' | 'done'

/** How long Move to Today's Undo stays up, like the other Undo messages. */
const RESCUE_UNDO_MS = 8000

/** What Move to Today moved: each task's date before, and the day it went to, so Undo can put it back. */
type Rescued = { to: string; items: { id: string; title: string; due: string }[] }

/** An open task's due date sits in a chip at the right of its row. An agent's note ("3 emails") takes the date's
    place in the details instead, as do done and waiting tasks' status lines. */
const dueChip = (t: Task) => !t.done && !isWaiting(t) && !t.note && !!t.due

/** The quiet line under a task's title: its note or status, tags, and a mark when it has notes. Empty = not shown. */
function TaskRowDetails({ task: t, now }: { task: Task; now: Date }) {
  const meta = !dueChip(t)
  const hasNotes = !!taskNotes(t)
  const tags = !!(t.source || t.category || t.repeat || t.remindBefore !== undefined || t.remindAt || t.priority === 'high' || t.priority === 'low' || (isWaiting(t) && t.followUp))
  if (!meta && !tags && !hasNotes) return null
  return (
    <span className="task-row-details">
      {meta && (
        <span className="row-meta" data-overdue={isOverdue(t, now)}>
          <Linkify text={taskMeta(t, now)} />
        </span>
      )}
      <FollowUpTag task={t} now={now} />
      <PriorityTag task={t} />
      <RepeatTag task={t} />
      <ReminderTag task={t} />
      <CategoryTag task={t} />
      {t.source && <span className="tag">{t.source}</span>}
      {hasNotes && (
        <span className="task-row-notes" title="Has notes">
          <NotesIcon size={13} />
          <span className="sr-only">Has notes</span>
        </span>
      )}
    </span>
  )
}

type Props = {
  tasks: Task[]
  onToggle: (id: string) => void
  onAdd: () => void
  onOpen: (id: string) => void
  onClearCompleted: () => void
  onReschedule: (id: string, due: string) => void
  /** Back to open (null), or a new follow-up day, for a waiting task. */
  onSetWaiting: (id: string, waiting: Waiting | null) => void
  /** A group dragged into a new order (task ids, top to bottom). */
  onReorder: (ids: string[]) => void
  /** False while only recent completions are loaded (`tasks` keeps RECENT_DONE_DAYS of them). */
  allCompleted: boolean
  /** Loads every older completed task; called when the Completed tab opens. */
  onLoadCompleted: () => void
}

export function Tasks({
  tasks,
  onToggle,
  onAdd,
  onOpen,
  onClearCompleted,
  onReschedule,
  onSetWaiting,
  onReorder,
  allCompleted,
  onLoadCompleted,
}: Props) {
  const [filter, setFilterState] = useState<Filter>('upcoming')
  // One quick filter chip (High or a category) at a time; null = All. Each tab starts on All.
  const [quickFilter, setQuickFilter] = useState<TaskQuickFilter>(null)
  const setFilter = (next: Filter) => {
    setFilterState(next)
    setQuickFilter(null)
  }
  // Once the header's + scrolls away, a floating one takes over at the bottom.
  const [addRef, addInView] = useInView<HTMLButtonElement>()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const now = useNow()
  const showDone = filter === 'done'
  const today = toISODate(now)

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

  const completed = tasks.filter((t) => t.done)
  const chips = taskFilterChips(filter === 'done' ? completed : filter === 'waiting' ? waiting : open)
  // Tapping the active chip (or All) goes back to All.
  const pickChip = (next: TaskQuickFilter) => setQuickFilter(sameTaskFilter(next, quickFilter) ? null : next)

  const found = (list: Task[]) => list.filter((t) => matchesTaskFilter(t, quickFilter))
  const groups =
    filter === 'done'
      ? [{ name: 'Done', items: sortCompleted(found(completed)) }]
      : filter === 'waiting'
        ? waitingGroups(found(waiting), today)
        : GROUP_ORDER.map((name) => ({
            name,
            items: sortTasks(found(open.filter((t) => groupOf(t, now) === name))),
          }))
  const visible = groups.filter((g) => g.items.length > 0)
  const followUps = waiting.filter((t) => followUpOn(t, today, true)).length

  // Swiping left: a day later for an open task (tomorrow, or the day after its date if it's due later); back to open
  // for a waiting one.
  const leftAction = (t: Task) => {
    if (t.done) return undefined
    if (isWaiting(t)) return { label: 'Open', onSwipe: () => onSetWaiting(t.id, null) }
    const later = oneDayLater(t, now)
    return { label: later.label, onSwipe: () => onReschedule(t.id, later.due) }
  }

  // Move to Today on the Overdue heading: every overdue task showing under the chip, except Booked House jobs
  // (moving one clears its appointment, which asks first), then an Undo for 8 seconds that puts the dates back.
  const overdueGroup = filter === 'upcoming' ? visible.find((g) => g.name === 'Overdue') : undefined
  const movableOverdue = overdueGroup ? movableOverdueTasks(overdueGroup.items) : []
  const [rescued, setRescued] = useState<Rescued | null>(null)
  const rescueTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(rescueTimer.current), [])
  const rescueOverdue = (items: Task[]) => {
    const moved = items.map((t) => ({ id: t.id, title: t.title, due: t.due! }))
    moved.forEach((m) => onReschedule(m.id, today))
    window.clearTimeout(rescueTimer.current)
    setRescued({ to: today, items: moved })
    rescueTimer.current = window.setTimeout(() => setRescued(null), RESCUE_UNDO_MS)
  }
  const undoRescue = () => {
    window.clearTimeout(rescueTimer.current)
    // Only tasks still open on the day they were moved to: one completed or moved again since keeps that change.
    rescued?.items.forEach((m) => {
      const t = tasks.find((x) => x.id === m.id)
      if (t && !t.done && t.due === rescued.to) onReschedule(m.id, m.due)
    })
    setRescued(null)
  }

  return (
    <div className="screen stack-18">
      <NavTitle title="Tasks" shown={!titleInView} />
      <header className="screen-head">
        <div className="stack-6">
          <h1 ref={titleRef} className="title">
            Tasks
          </h1>
          <div className="muted-13">{summary}</div>
        </div>
        <div className="screen-top-actions">
          <button ref={addRef} type="button" className="icon-btn solid" aria-label="Add task" onClick={onAdd}>
            <PlusIcon />
          </button>
          <SearchButton />
        </div>
      </header>

      {/* No search box here: the round search button above searches tasks with everything else. */}
      <div className="segmented three task-tabs" role="group" aria-label="Filter">
        <button type="button" aria-pressed={filter === 'upcoming'} onClick={() => setFilter('upcoming')}>
          Upcoming
          {open.length > 0 && <span className="seg-count">{open.length}</span>}
        </button>
        <button type="button" aria-pressed={filter === 'waiting'} onClick={() => setFilter('waiting')}>
          Waiting
          {waiting.length > 0 && <span className="seg-count">{waiting.length}</span>}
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
          Done
        </button>
      </div>

      {chips.length > 0 && (
        <div className="task-filters" role="group" aria-label="Filter tasks">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              className="task-filter"
              data-tone={c.tone}
              aria-pressed={sameTaskFilter(c.filter, quickFilter)}
              onClick={() => pickChip(c.filter)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {/* Only once every completed task is loaded, so "all" means all. */}
      {showDone && allCompleted && tasks.some((t) => t.done) && (
        <button type="button" className="btn danger-outline clear-done" onClick={onClearCompleted}>
          Delete all completed
        </button>
      )}

      {rescued && (
        <div className="task-undo rescue-undo" role="status">
          {/* A long title is cut short, never "to Today". */}
          {rescued.items.length === 1 ? (
            <span className="rescue-undo-text">
              Moved “<span className="rescue-undo-title">{rescued.items[0].title}</span>” to Today
            </span>
          ) : (
            <span>Moved {rescued.items.length} overdue tasks to Today</span>
          )}
          <button type="button" onClick={undoRescue}>
            Undo
          </button>
        </div>
      )}

      <div className="stack-16">
        {visible.map((g) => (
          <section key={g.name} className="stack-6">
            <div className="group-head-row">
              <h2 className="group-head" data-overdue={g.name === 'Overdue'} data-follow-up={g.name === 'Follow up'}>
                {g.name} · {g.items.length}
              </h2>
              {g.name === 'Overdue' && movableOverdue.length > 0 && (
                <button type="button" className="overdue-rescue" onClick={() => rescueOverdue(movableOverdue)}>
                  Move to Today
                </button>
              )}
            </div>
            {/* Touch and hold a row to drag it within its group (Upcoming only, and not while a filter chip is on,
                where the list is only part of the group). The order is shared with Today. */}
            <ReorderList
              items={g.items}
              className="card list"
              enabled={filter === 'upcoming' && quickFilter === null}
              onReorder={onReorder}
              row={(t, reorder) => (
                <SwipeRow
                  key={t.id}
                  className={!t.done && priorityOf(t) === 'high' ? 'row task-row task-row-high' : 'row task-row'}
                  right={{ label: t.done ? 'Undo' : 'Done', onSwipe: () => onToggle(t.id) }}
                  left={leftAction(t)}
                  reorder={reorder}
                >
                  {/* No checkbox: swipe right to complete, or Mark done in the task sheet. Notes, waiting, edit and
                      delete are in the task sheet too, so the row is just the title, its details and the due date. */}
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span className={t.done ? 'row-title done-text' : 'row-title'}>
                      <Linkify text={t.title} />
                    </span>
                    <TaskRowDetails task={t} now={now} />
                  </RowOpen>
                  {dueChip(t) && (
                    <TaskDueTag task={t} now={now} onOpen={() => onOpen(t.id)} />
                  )}
                </SwipeRow>
              )}
            />
          </section>
        ))}
        {visible.length === 0 && quickFilter !== null && (
          <div className="empty task-filter-empty">
            No {quickFilter.kind === 'priority' ? 'High-priority' : quickFilter.value} tasks here.{' '}
            <button type="button" className="link" onClick={() => setQuickFilter(null)}>
              Show all
            </button>
          </div>
        )}
        {visible.length === 0 && quickFilter === null && (allCompleted || !showDone) && (
          <div className="empty">
            {filter === 'done'
                ? 'Nothing completed yet.'
                : filter === 'waiting'
                  ? 'Nothing waiting on anyone. To move a task here, open it and set its status to Waiting.'
                  : 'All clear. Nothing coming up.'}
          </div>
        )}
        {showDone && !allCompleted && (
          <p className="muted-13 older-done">Loading tasks completed more than {RECENT_DONE_DAYS} days ago…</p>
        )}
      </div>
      <button
        type="button"
        className="icon-btn solid fab"
        data-shown={!addInView}
        aria-label="Add task"
        aria-hidden={addInView}
        tabIndex={addInView ? -1 : 0}
        onClick={onAdd}
      >
        <PlusIcon />
      </button>
    </div>
  )
}
