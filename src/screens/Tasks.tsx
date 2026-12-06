import { useState } from 'react'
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
import { TaskSearch } from '../components/TaskSearch'
import { TaskDueTag } from '../components/TaskDueTag'
import { FollowUpTag } from '../components/WaitingTag'
import { toISODate } from '../lib/dates'
import { useInView } from '../lib/useInView'
import { RECENT_DONE_DAYS } from '../lib/taskFeed'
import { GROUP_ORDER, groupOf, isOverdue, matchesSearch, oneDayLater, sortCompleted, sortTasks, taskMeta, taskNotes } from '../lib/tasks'
import { followUpOn, isWaiting, waitingGroups } from '../lib/waiting'
import { SearchButton } from '../components/SearchButton'

type Filter = 'upcoming' | 'waiting' | 'done'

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
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [query, setQuery] = useState('')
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

  const found = (list: Task[]) => list.filter((t) => matchesSearch(t, query, now))
  const groups =
    filter === 'done'
      ? [{ name: 'Done', items: sortCompleted(found(tasks.filter((t) => t.done))) }]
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

      <TaskSearch value={query} onChange={setQuery} />

      <div className="segmented three" role="group" aria-label="Filter">
        <button type="button" aria-pressed={filter === 'upcoming'} onClick={() => setFilter('upcoming')}>
          Upcoming
        </button>
        <button type="button" aria-pressed={filter === 'waiting'} onClick={() => setFilter('waiting')}>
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

      {/* Only once every completed task is loaded, so "all" means all. */}
      {showDone && allCompleted && tasks.some((t) => t.done) && (
        <button type="button" className="btn danger-outline clear-done" onClick={onClearCompleted}>
          Delete all completed
        </button>
      )}

      <div className="stack-16">
        {visible.map((g) => (
          <section key={g.name} className="stack-6">
            <h2 className="group-head" data-overdue={g.name === 'Overdue'} data-follow-up={g.name === 'Follow up'}>
              {g.name}
            </h2>
            {/* Touch and hold a row to drag it within its group (Upcoming only, and not while searching, where the
                list is only part of the group). The order is shared with Today. */}
            <ReorderList
              items={g.items}
              className="card list"
              enabled={filter === 'upcoming' && !query.trim()}
              onReorder={onReorder}
              row={(t, reorder) => (
                <SwipeRow
                  key={t.id}
                  className="row task-row"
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
        {visible.length === 0 && (allCompleted || !showDone) && (
          <div className="empty">
            {query.trim()
              ? `No ${filter === 'upcoming' ? '' : `${filter === 'done' ? 'completed' : 'waiting'} `}tasks match “${query.trim()}”.`
              : filter === 'done'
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
