import { useMemo, useState, type CSSProperties } from 'react'
import { CategoryTag } from '../components/CategoryField'
import { Linkify, RowOpen } from '../components/Linkify'
import { PlusIcon } from '../components/Icons'
import { Logo } from '../components/Logo'
import type { Tab } from '../components/TabBar'
import type { Briefing, CalendarEvent, Task } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { fullDate, greeting, toISODate } from '../lib/dates'
import { useNow } from '../lib/now'
import { BriefActionSheet, BriefCheck, BriefLinks, BriefMore, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { DescriptionButton, DescriptionSheet } from '../components/TaskDescription'
import { groupOf, isOverdue, sortTasks } from '../lib/tasks'
import { timeLabel } from '../lib/taskTime'
import type { Brief } from '../lib/useSummaries'
import { useJustDone } from '../lib/useJustDone'
import { blockStyle, hourLabel, hourRange, hoursBetween, layoutDay, nowPercent } from './timeline'

const ROW = 44

type Props = {
  tasks: Task[]
  events: CalendarEvent[]
  onToggle: (id: string) => void
  onNavigate: (tab: Tab) => void
  onAdd: () => void
  onOpen: (id: string) => void
  briefings: Briefing[]
  onOpenBriefing: (id: string) => void
  brief: Brief
}

/** "Calendar agent" -> "Calendar" */
const sourceLabel = (source: string) => source.replace(/ agent$/i, '')

export function TodayDesktop({
  tasks,
  events: allEvents,
  onToggle,
  onNavigate,
  onAdd,
  onOpen,
  briefings,
  onOpenBriefing,
  brief: briefApi,
}: Props) {
  const now = useNow()
  const today = toISODate(now)
  const { brief, cleared, complete, makeTask, snooze, undo } = briefApi
  const justDone = useJustDone()
  const [describing, setDescribing] = useState<string | null>(null)
  const described = tasks.find((t) => t.id === describing)
  // The brief item whose actions (make it a task, snooze) are open.
  const [actionId, setActionId] = useState<string | null>(null)
  const actionItem = brief.find((b) => b.id === actionId)

  const dayEvents = useMemo(
    () => allEvents.filter((e) => e.date === today).sort((a, b) => a.start - b.start),
    [allEvents, today],
  )
  // All-day events sit above the hourly timeline instead of in it.
  const allDay = dayEvents.filter((e) => e.allDay)
  const events = dayEvents.filter((e) => !e.allDay)
  const [first, last] = hourRange(events, 9, 18)
  const hours = hoursBetween(first, last)
  const nowAt = nowPercent(now, first, last)
  const slots = layoutDay(events)

  // Only what's due today. Overdue and upcoming tasks live on the Tasks screen.
  const shown = sortTasks(tasks.filter((t) => !t.done && groupOf(t, now) === 'Today'))
  const completeTask = (t: Task) => {
    onToggle(t.id)
    justDone.remember(t)
  }
  const undoDone = () => {
    if (justDone.task) onToggle(justDone.task.id)
    justDone.forget()
  }

  return (
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">{fullDate(now)}</div>
          <h1 className="title">{greeting(now)}, Brandon</h1>
        </div>
        <div className="dt-actions">
          <button type="button" className="pill solid" onClick={onAdd}>
            <PlusIcon size={16} />
            Add task
          </button>
        </div>
      </header>

      <section className="brief" aria-label="Your brief">
        <div className="brief-head">
          <Logo size={32} className="brief-logo" />
          <h2>
            Your brief ·{' '}
            {brief.length === 0
              ? 'all clear'
              : `${brief.length} ${brief.length === 1 ? 'thing needs' : 'things need'} you`}
          </h2>
        </div>
        <ul className="brief-list">
          {brief.map((b) => (
            <li key={b.id}>
              <BriefCheck text={b.text} onDone={() => complete(b.id)} />
              <div className="brief-body">
                <span>
                  <Linkify text={b.text} />
                </span>
                <BriefLinks links={b.links} />
              </div>
              <span className="brief-src">{sourceLabel(b.source)}</span>
              <BriefMore text={b.text} onOpen={() => setActionId(b.id)} />
            </li>
          ))}
        </ul>
        <BriefUndo cleared={cleared} onUndo={undo} />
      </section>

      <LatestBriefing briefings={briefings} onOpen={onOpenBriefing} />

      <div className="dt-cols">
        <section className="card dt-card" aria-label="Tasks">
          <div className="dt-card-head">
            <h2>Tasks</h2>
            <span className="muted-13">{shown.length} open</span>
          </div>
          <div className="dt-card-body">
            {shown.map((t) => (
              <div key={t.id} className="tb-row compact">
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label={`Complete ${t.title}`}
                    checked={false}
                    onChange={() => completeTask(t)}
                  />
                </label>
                <RowOpen onOpen={() => onOpen(t.id)}>
                  <span>
                    <Linkify text={t.title} />
                  </span>
                  {t.description && (
                    <span className="row-sub">
                      <Linkify text={t.description} />
                    </span>
                  )}
                </RowOpen>
                <span className="tb-tags">
                  {t.dueTime && (
                    <span className="row-time" data-overdue={isOverdue(t, now)}>
                      {timeLabel(t.dueTime)}
                    </span>
                  )}
                  <ReminderTag task={t} compact />
                  <RepeatTag task={t} compact />
                  <PriorityTag task={t} />
                  <CategoryTag task={t} />
                  {t.source && <span className="tag">{t.source}</span>}
                  <DescriptionButton task={t} onOpen={() => setDescribing(t.id)} />
                </span>
              </div>
            ))}
            {shown.length === 0 && <div className="empty">All clear for today.</div>}
            <TaskDoneUndo task={justDone.task} onUndo={undoDone} />
          </div>
          <div className="dt-card-foot">
            <button type="button" className="link" onClick={() => onNavigate('tasks')}>
              All tasks
            </button>
          </div>
        </section>

        <section className="card dt-card" aria-label="Today's events">
          <div className="dt-card-head">
            <h2>Today</h2>
            <span className="muted-13">{dayEvents.length === 1 ? '1 event' : `${dayEvents.length} events`}</span>
          </div>
          <div className="dt-card-body fill">
            {allDay.length > 0 && (
              <div className="ad-row">
                {allDay.map((e) => (
                  <span key={e.id} className="ad-pill" style={{ '--c': CALENDAR_COLORS[e.calendar] } as CSSProperties}>
                    {e.title}
                  </span>
                ))}
              </div>
            )}
            <div className="tl" style={{ minHeight: hours.length * ROW }}>
              {hours.map((h) => (
                <div key={h} className="tl-row">
                  <span className="tl-label">{hourLabel(h)}</span>
                </div>
              ))}
              <div className="tl-events">
                {events.map((e) => {
                  const style = {
                    ...blockStyle(e, first, last, slots.get(e.id), 8, 0, 36),
                    '--c': CALENDAR_COLORS[e.calendar],
                  }
                  return (
                    <div key={e.id} className="ev plain" style={style as CSSProperties}>
                      <span className="ev-title">
                        <Linkify text={e.title} />
                      </span>
                      <span className="ev-meta">
                        <Linkify text={[e.time, e.where].filter(Boolean).join(' · ')} />
                      </span>
                    </div>
                  )
                })}
              </div>
              {nowAt !== null && <div className="tl-now" style={{ top: `${nowAt}%` }} />}
            </div>
          </div>
          <div className="dt-card-foot">
            <a className="link" href="https://calendar.google.com" target="_blank" rel="noreferrer">
              Open in Google Calendar
            </a>
          </div>
        </section>
      </div>
      {actionItem && (
        <BriefActionSheet
          item={actionItem}
          onTask={() => {
            makeTask(actionItem.id)
            setActionId(null)
          }}
          onSnooze={(until) => {
            snooze(actionItem.id, until)
            setActionId(null)
          }}
          onClose={() => setActionId(null)}
        />
      )}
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
