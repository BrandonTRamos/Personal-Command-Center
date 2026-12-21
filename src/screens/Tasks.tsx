import { useTabMotion } from '../lib/useTabMotion'
import { useMemo, useState } from 'react'
import { CategoryTag } from '../components/CategoryField'
import { Linkify, RowOpen } from '../components/Linkify'
import { ChevronRightIcon, NotesIcon, PlusIcon } from '../components/Icons'
import type { Task, Waiting } from '../data/types'
import { useNow } from '../lib/now'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { NavTitle } from '../components/NavTitle'
import { ReorderList } from '../components/ReorderList'
import { SwipeRow } from '../components/SwipeRow'
import { TaskCounts } from '../components/TaskCounts'
import { TaskDueTag } from '../components/TaskDueTag'
import { FollowUpTag } from '../components/WaitingTag'
import { toISODate } from '../lib/dates'
import { useInView } from '../lib/useInView'
import { useUndoWindow } from '../lib/useJustDone'
import { RECENT_DONE_DAYS } from '../lib/taskFeed'
import {
  taskList,
  type TaskTab,
  isOverdue,
  matchesTaskFilter,
  movableOverdueTasks,
  oneDayLater,
  restorableRescued,
  sameTaskFilter,
  taskFilterChips,
  taskMeta,
  taskNotes,
  type TaskQuickFilter,
} from '../lib/tasks'
import { isWaiting } from '../lib/waiting'
import { SearchButton } from '../components/SearchButton'
import './tasks.css'

type Rescued = { to: string; items: { id: string; title: string; due: string }[] }
/** A late task always shows how late it is. Otherwise an agent's note takes the date's place. */
const dueChip = (t: Task, now: Date) => !t.done && !isWaiting(t) && !!t.due && (!t.note || isOverdue(t, now))

function TaskRowDetails({ task: t, now }: { task: Task; now: Date }) {
  const meta = dueChip(t, now) ? t.note : taskMeta(t, now),
    hasNotes = !!taskNotes(t)
  const tags = !!(
    t.source ||
    t.category ||
    t.repeat ||
    t.remindBefore !== undefined ||
    t.remindAt ||
    t.priority === 'high' ||
    t.priority === 'low' ||
    (isWaiting(t) && t.followUp)
  )
  if (!meta && !tags && !hasNotes) return null
  return (
    <span className="task-row-details">
      <PriorityTag task={t} />
      {meta && (
        <span className="row-meta">
          <Linkify text={meta} />
        </span>
      )}
      <FollowUpTag task={t} now={now} />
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
  onSetWaiting: (id: string, waiting: Waiting | null) => void
  onReorder: (ids: string[]) => void
  allCompleted: boolean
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
  const [filter, setFilterState] = useState<TaskTab>('upcoming')
  const { content: motionRef, onClickCapture } = useTabMotion(filter)
  const [quickFilter, setQuickFilter] = useState<TaskQuickFilter>(null)
  const setFilter = (next: TaskTab) => {
    setFilterState(next)
    setQuickFilter(null)
  }
  const [addRef, addInView] = useInView<HTMLButtonElement>()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const now = useNow(),
    showDone = filter === 'done',
    today = toISODate(now)

  const {
    open,
    waiting,
    completed,
    pool,
    late,
    followUps,
    groups: visible,
  } = useMemo(
    () => taskList(tasks, now, filter, (t) => matchesTaskFilter(t, quickFilter)),
    [tasks, now, filter, quickFilter],
  )
  const chips = useMemo(() => taskFilterChips(pool, quickFilter), [pool, quickFilter])
  const pickChip = (next: TaskQuickFilter) => setQuickFilter(sameTaskFilter(next, quickFilter) ? null : next)

  const leftAction = (t: Task) => {
    if (t.done) return undefined
    if (isWaiting(t)) return { label: 'Open', onSwipe: () => onSetWaiting(t.id, null) }
    const later = oneDayLater(t, now)
    return { label: later.label, onSwipe: () => onReschedule(t.id, later.due) }
  }

  const lateGroup = filter === 'upcoming' ? visible.find((g) => g.name === 'Late') : undefined
  const movableOverdue = lateGroup ? movableOverdueTasks(lateGroup.items, today) : []
  const { value: rescued, remember: rememberRescued, forget: forgetRescued } = useUndoWindow<Rescued>()
  const rescueOverdue = (items: Task[]) => {
    const moved = items.map((t) => ({ id: t.id, title: t.title, due: t.due! }))
    moved.forEach((m) => onReschedule(m.id, today))
    rememberRescued({ to: today, items: moved })
  }
  const undoRescue = () => {
    if (rescued) restorableRescued(rescued.items, tasks, rescued.to).forEach((m) => onReschedule(m.id, m.due))
    forgetRescued()
  }

  return (
    <div className="screen tasks-screen">
      <NavTitle title="Tasks" shown={!titleInView} />
      <header className="screen-head">
        <div className="stack-6">
          <h1 ref={titleRef} className="title">
            Tasks
          </h1>
          <div className="muted-13">
            <TaskCounts open={open.length} late={late} waiting={waiting.length} />
          </div>
        </div>
        <div className="screen-top-actions">
          <SearchButton />
          <button ref={addRef} type="button" className="icon-btn solid" aria-label="Add task" onClick={onAdd}>
            <PlusIcon />
          </button>
        </div>
      </header>

      <div onClickCapture={onClickCapture} className="segmented three task-tabs" role="group" aria-label="Filter">
        <button type="button" aria-pressed={filter === 'upcoming'} onClick={() => setFilter('upcoming')}>
          Upcoming{open.length > 0 && <span className="seg-count">{open.length}</span>}
        </button>
        <button type="button" aria-pressed={filter === 'waiting'} onClick={() => setFilter('waiting')}>
          Waiting{waiting.length > 0 && <span className="seg-count">{waiting.length}</span>}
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
          Done{allCompleted && <span className="seg-count">{completed.length}</span>}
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

      {showDone && allCompleted && completed.length > 0 && (
        <button type="button" className="btn danger-outline clear-done" onClick={onClearCompleted}>
          Delete all completed
        </button>
      )}

      {rescued && (
        <div className="task-undo rescue-undo" role="status">
          {rescued.items.length === 1 ? (
            <span className="rescue-undo-text">
              Moved “<span className="rescue-undo-title">{rescued.items[0].title}</span>” to today
            </span>
          ) : (
            <span>Moved {rescued.items.length} late tasks to today</span>
          )}
          <button type="button" onClick={undoRescue}>
            Undo
          </button>
        </div>
      )}

      <div ref={motionRef} className="task-groups">
        {visible.map((g) => (
          <section key={g.name} className="card task-panel">
            <div className="group-head-row">
              <h2 aria-label={`${g.name} · ${g.items.length}`}>
                {g.name} <span>{g.items.length}</span>
              </h2>
              {g.name === 'Late' && movableOverdue.length > 0 && (
                <button type="button" className="overdue-rescue" onClick={() => rescueOverdue(movableOverdue)}>
                  Move to today
                </button>
              )}
            </div>
            <ReorderList
              items={g.items}
              className="task-list"
              enabled={filter === 'upcoming' && quickFilter === null}
              onReorder={onReorder}
              // oxlint-disable-next-line react/no-unstable-nested-components -- ReorderList calls row directly. SwipeRow is keyed by task ID across moves.
              row={(t, reorder) => (
                <SwipeRow
                  key={t.id}
                  className="row task-row"
                  right={{ label: t.done ? 'Undo' : 'Done', onSwipe: () => onToggle(t.id) }}
                  left={leftAction(t)}
                  reorder={reorder}
                >
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span className={t.done ? 'row-title done-text' : 'row-title'}>
                      <Linkify text={t.title} />
                    </span>
                    <TaskRowDetails task={t} now={now} />
                    <ChevronRightIcon className="task-arrow" size={14} />
                  </RowOpen>
                  {dueChip(t, now) && <TaskDueTag task={t} now={now} onOpen={() => onOpen(t.id)} />}
                </SwipeRow>
              )}
            />
          </section>
        ))}
        {!visible.length && quickFilter !== null && (allCompleted || !showDone) && (
          <div className="empty task-filter-empty">
            No {quickFilter.kind === 'priority' ? 'High-priority' : quickFilter.value} tasks here.{' '}
            <button type="button" className="link" onClick={() => setQuickFilter(null)}>
              Show all
            </button>
          </div>
        )}
        {!visible.length && quickFilter === null && (allCompleted || !showDone) && (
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
