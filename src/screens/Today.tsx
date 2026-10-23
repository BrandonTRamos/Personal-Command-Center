import { useState, type CSSProperties } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { EventSheet } from '../components/EventSheet'
import { PlusIcon, SettingsIcon } from '../components/Icons'
import { Logo } from '../components/Logo'
import { SettingsSheet } from '../components/SettingsSheet'
import { ThemeSelect } from '../components/ThemeSelect'
import type { Tab } from '../components/TabBar'
import type { Briefing, CalendarEvent, Task } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { useNow } from '../lib/now'
import { addDays, greeting, headerDate, startOfDay, toISODate } from '../lib/dates'
import { BriefActionSheet, BriefCheck, BriefLinks, BriefMore, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { SwipeRow } from '../components/SwipeRow'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { DescriptionButton, DescriptionSheet } from '../components/TaskDescription'
import { groupOf, isOverdue, sortTasks } from '../lib/tasks'
import { timeLabel } from '../lib/taskTime'
import type { Brief } from '../lib/useSummaries'
import { useJustDone } from '../lib/useJustDone'

type Props = {
  tasks: Task[]
  events: CalendarEvent[]
  onToggle: (id: string) => void
  onNavigate: (tab: Tab) => void
  onAdd: () => void
  onOpen: (id: string) => void
  onReschedule: (id: string, due: string) => void
  briefings: Briefing[]
  onOpenBriefing: (id: string) => void
  brief: Brief
}

export function Today({
  tasks,
  events: allEvents,
  onToggle,
  onNavigate,
  onAdd,
  onOpen,
  onReschedule,
  briefings,
  onOpenBriefing,
  brief: briefApi,
}: Props) {
  const now = useNow()
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const today = toISODate(now)
  const { brief, cleared, complete, makeTask, snooze, undo } = briefApi
  const justDone = useJustDone()
  const [describing, setDescribing] = useState<string | null>(null)
  const described = tasks.find((t) => t.id === describing)
  // The brief item whose actions (make it a task, snooze) are open.
  const [actionId, setActionId] = useState<string | null>(null)
  const actionItem = brief.find((b) => b.id === actionId)
  const minutesNow = now.getHours() * 60 + now.getMinutes()
  // All-day events, then anything that hasn't ended yet (an event stays until its end time).
  const events = allEvents
    .filter((e) => e.date === today && (e.allDay || e.end > minutesNow))
    .sort((a, b) => a.start - b.start)
    .slice(0, 3)
  // Open tasks due today. A ticked-off one leaves the list; Undo brings it back for a few seconds.
  const list = tasks.filter((t) => !t.done && groupOf(t, now) === 'Today')
  const completeTask = (t: Task) => {
    onToggle(t.id)
    justDone.remember(t)
  }
  const undoDone = () => {
    if (justDone.task) onToggle(justDone.task.id)
    justDone.forget()
  }

  return (
    <div className="screen stack-22">
      <header className="stack-4">
        <div className="screen-top">
          <div className="eyebrow-date">{headerDate(now)}</div>
          <div className="screen-top-actions">
            <button
              type="button"
              className="icon-btn outline"
              aria-label="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <SettingsIcon size={18} />
            </button>
            <ThemeSelect />
          </div>
        </div>
        <h1 className="title">{greeting(now)}, Brandon</h1>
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
              <BriefMore text={b.text} onOpen={() => setActionId(b.id)} />
            </li>
          ))}
        </ul>
        <BriefUndo cleared={cleared} onUndo={undo} />
      </section>

      <LatestBriefing briefings={briefings} onOpen={onOpenBriefing} />

      <section className="stack-10">
        <div className="section-head">
          <h2>Today</h2>
          <button type="button" className="link" onClick={() => onNavigate('calendar')}>
            Calendar
          </button>
        </div>
        {events.length ? (
          <div className="event-chips">
            {events.map((e) => (
              <button
                key={e.id}
                type="button"
                className="card event-chip"
                style={{ '--c': CALENDAR_COLORS[e.calendar] } as CSSProperties}
                onClick={() => setOpenEvent(e)}
              >
                <div className="event-chip-time">{e.time.split(' – ')[0]}</div>
                <div className="event-chip-title">{e.title}</div>
                <div className="tag">{e.calendar}</div>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">Nothing else scheduled today.</div>
        )}
      </section>

      <section className="stack-6">
        <div className="section-head">
          <h2>Tasks</h2>
          <div className="section-actions">
            <button type="button" className="link" onClick={() => onNavigate('tasks')}>
              Upcoming
            </button>
            <button type="button" className="icon-btn outline" aria-label="Add task" onClick={onAdd}>
              <PlusIcon />
            </button>
          </div>
        </div>
        {list.length ? (
          <div className="card list">
            {sortTasks(list).map((t) => (
              <SwipeRow
                key={t.id}
                className="row row-compact"
                right={{ label: 'Done', onSwipe: () => completeTask(t) }}
                left={{ label: 'Tomorrow', onSwipe: () => onReschedule(t.id, toISODate(addDays(startOfDay(now), 1))) }}
              >
                {/* No checkbox: swipe right to complete, or Mark done in the task sheet. */}
                <RowOpen onOpen={() => onOpen(t.id)}>
                  <span>
                    <Linkify text={t.title} />
                  </span>
                </RowOpen>
                {t.dueTime && (
                  <span className="row-time" data-overdue={isOverdue(t, now)}>
                    {timeLabel(t.dueTime)}
                  </span>
                )}
                <ReminderTag task={t} compact />
                <RepeatTag task={t} compact />
                <PriorityTag task={t} />
                <DescriptionButton task={t} onOpen={() => setDescribing(t.id)} />
              </SwipeRow>
            ))}
          </div>
        ) : (
          <div className="empty">All clear for today.</div>
        )}
        <TaskDoneUndo task={justDone.task} onUndo={undoDone} />
      </section>
      {openEvent && <EventSheet event={openEvent} onClose={() => setOpenEvent(null)} />}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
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
