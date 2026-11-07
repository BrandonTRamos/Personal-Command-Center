import { useState } from 'react'
import { CategoryTag } from '../components/CategoryField'
import { Linkify, RowOpen } from '../components/Linkify'
import { PlusIcon } from '../components/Icons'
import type { Task, Waiting } from '../data/types'
import { useNow } from '../lib/now'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { RowActions } from '../components/RowActions'
import { NavTitle } from '../components/NavTitle'
import { NotesButton, NotesSheet } from '../components/TaskNotes'
import { SwipeRow } from '../components/SwipeRow'
import { TaskSearch } from '../components/TaskSearch'
import { FollowUpTag } from '../components/WaitingTag'
import { WaitingButton, WaitingSheet } from '../components/WaitingSheet'
import { toISODate } from '../lib/dates'
import { useInView } from '../lib/useInView'
import { GROUP_ORDER, addedLabel, groupOf, isOverdue, matchesSearch, oneDayLater, sortTasks, taskMeta } from '../lib/tasks'
import { followUpOn, isWaiting, waitingGroups } from '../lib/waiting'

type Filter = 'upcoming' | 'waiting' | 'done'

type Props = {
  tasks: Task[]
  onToggle: (id: string) => void
  onAdd: () => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onClearCompleted: () => void
  onReschedule: (id: string, due: string) => void
  /** Back to open (null), or a new follow-up day, for a waiting task. */
  onSetWaiting: (id: string, waiting: Waiting | null) => void
}

export function Tasks({
  tasks,
  onToggle,
  onAdd,
  onOpen,
  onDelete,
  onClearCompleted,
  onReschedule,
  onSetWaiting,
}: Props) {
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [query, setQuery] = useState('')
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = tasks.find((t) => t.id === notesFor)
  // The task whose waiting form (stopwatch button) is open.
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  const waitingTask = tasks.find((t) => t.id === waitingFor)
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
      ? [{ name: 'Done', items: found(tasks.filter((t) => t.done)) }]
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
        <button ref={addRef} type="button" className="icon-btn solid" aria-label="Add task" onClick={onAdd}>
          <PlusIcon />
        </button>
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
        <button type="button" aria-pressed={showDone} onClick={() => setFilter('done')}>
          Completed
        </button>
      </div>

      {showDone && tasks.some((t) => t.done) && (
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
            <div className="card list">
              {g.items.map((t) => (
                <SwipeRow
                  key={t.id}
                  className="row row-tall row-split"
                  right={{ label: t.done ? 'Undo' : 'Done', onSwipe: () => onToggle(t.id) }}
                  left={leftAction(t)}
                >
                  {/* No checkbox: swipe right to complete, or Mark done in the task sheet. */}
                  {/* The title gets the full width; the details sit beside the buttons below it. */}
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span className={t.done ? 'row-title done-text' : 'row-title'}>
                      <Linkify text={t.title} />
                    </span>
                  </RowOpen>
                  {/* Tapping the details opens the task too; keyboard users have the title for that. */}
                  <div className="row-details" onClick={() => onOpen(t.id)}>
                    <span className="row-meta" data-overdue={isOverdue(t, now)}>
                      <Linkify text={taskMeta(t, now)} />
                    </span>
                    {t.createdAt && <span className="row-added">Added {addedLabel(t, now)}</span>}
                    {(t.source || t.category || t.repeat || t.remindBefore !== undefined || t.remindAt || t.priority === 'high' || t.priority === 'low' || (isWaiting(t) && t.followUp)) && (
                      <span className="row-tags">
                        <FollowUpTag task={t} now={now} />
                        <RepeatTag task={t} />
                        <ReminderTag task={t} />
                        <PriorityTag task={t} />
                        <CategoryTag task={t} />
                        {t.source && <span className="tag">{t.source}</span>}
                      </span>
                    )}
                  </div>
                  <RowActions
                    title={t.title}
                    before={
                      <>
                        <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                        <WaitingButton task={t} onOpen={() => setWaitingFor(t.id)} />
                      </>
                    }
                    onEdit={() => onOpen(t.id)}
                    onDelete={() => onDelete(t.id)}
                    iconEdit
                  />
                </SwipeRow>
              ))}
            </div>
          </section>
        ))}
        {visible.length === 0 && (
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
