import { useState } from 'react'
import { CategoryTag } from '../components/CategoryField'
import { Linkify, RowOpen } from '../components/Linkify'
import { PlusIcon } from '../components/Icons'
import type { Task } from '../data/types'
import { useNow } from '../lib/now'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { RowActions } from '../components/RowActions'
import { DescriptionButton, DescriptionSheet } from '../components/TaskDescription'
import { SwipeRow } from '../components/SwipeRow'
import { TaskSearch } from '../components/TaskSearch'
import { addDays, startOfDay, toISODate } from '../lib/dates'
import { GROUP_ORDER, addedLabel, groupOf, isOverdue, matchesSearch, sortTasks, taskMeta } from '../lib/tasks'

type Filter = 'upcoming' | 'done'

type Props = {
  tasks: Task[]
  onToggle: (id: string) => void
  onAdd: () => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onClearCompleted: () => void
  onReschedule: (id: string, due: string) => void
}

export function Tasks({ tasks, onToggle, onAdd, onOpen, onDelete, onClearCompleted, onReschedule }: Props) {
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [query, setQuery] = useState('')
  const [describing, setDescribing] = useState<string | null>(null)
  const described = tasks.find((t) => t.id === describing)
  const now = useNow()
  const showDone = filter === 'done'

  const open = tasks.filter((t) => !t.done)
  const overdueCount = open.filter((t) => isOverdue(t, now)).length
  const summary = `${open.length} open${overdueCount ? ` · ${overdueCount} overdue` : ''}`

  const found = (list: Task[]) => list.filter((t) => matchesSearch(t, query, now))
  const groups = showDone
    ? [{ name: 'Done', items: found(tasks.filter((t) => t.done)) }]
    : GROUP_ORDER.map((name) => ({
        name,
        items: sortTasks(found(open.filter((t) => groupOf(t, now) === name))),
      }))
  const visible = groups.filter((g) => g.items.length > 0)

  return (
    <div className="screen stack-18">
      <header className="screen-head">
        <div className="stack-6">
          <h1 className="title">Tasks</h1>
          <div className="muted-13">{summary}</div>
        </div>
        <button type="button" className="icon-btn solid" aria-label="Add task" onClick={onAdd}>
          <PlusIcon />
        </button>
      </header>

      <TaskSearch value={query} onChange={setQuery} />

      <div className="segmented" role="group" aria-label="Filter">
        <button type="button" aria-pressed={!showDone} onClick={() => setFilter('upcoming')}>
          Upcoming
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
            <h2 className="group-head" data-overdue={g.name === 'Overdue'}>
              {g.name}
            </h2>
            <div className="card list">
              {g.items.map((t) => (
                <SwipeRow
                  key={t.id}
                  className="row row-tall"
                  right={{ label: t.done ? 'Undo' : 'Done', onSwipe: () => onToggle(t.id) }}
                  left={
                    t.done
                      ? undefined
                      : { label: 'Tomorrow', onSwipe: () => onReschedule(t.id, toISODate(addDays(startOfDay(now), 1))) }
                  }
                >
                  {/* No checkbox: swipe right to complete, or Mark done in the task sheet. */}
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span className={t.done ? 'row-title done-text' : 'row-title'}>
                      <Linkify text={t.title} />
                    </span>
                    <span className="row-meta" data-overdue={isOverdue(t, now)}>
                      <Linkify text={taskMeta(t, now)} />
                    </span>
                    {t.createdAt && <span className="row-added">Added {addedLabel(t, now)}</span>}
                    {(t.source || t.category || t.repeat || t.remindBefore !== undefined || t.remindAt || t.priority === 'high' || t.priority === 'low') && (
                      <span className="row-tags">
                        <RepeatTag task={t} />
                        <ReminderTag task={t} />
                        <PriorityTag task={t} />
                        <CategoryTag task={t} />
                        {t.source && <span className="tag">{t.source}</span>}
                      </span>
                    )}
                  </RowOpen>
                  <RowActions
                    title={t.title}
                    before={<DescriptionButton task={t} onOpen={() => setDescribing(t.id)} />}
                    onEdit={() => onOpen(t.id)}
                    onDelete={() => onDelete(t.id)}
                  />
                </SwipeRow>
              ))}
            </div>
          </section>
        ))}
        {visible.length === 0 && (
          <div className="empty">
            {query.trim()
              ? `No ${showDone ? 'completed ' : ''}tasks match “${query.trim()}”.`
              : showDone
                ? 'Nothing completed yet.'
                : 'All clear. Nothing coming up.'}
          </div>
        )}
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
