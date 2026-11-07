import { useState, type CSSProperties } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { EventSheet } from '../components/EventSheet'
import { PlusIcon, SettingsIcon } from '../components/Icons'
import { Logo } from '../components/Logo'
import { NavTitle } from '../components/NavTitle'
import { SettingsSheet } from '../components/SettingsSheet'
import { ThemeSelect } from '../components/ThemeSelect'
import type { Tab } from '../components/TabBar'
import type { Briefing, CalendarEvent, Task, Waiting } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { useNow } from '../lib/now'
import { addDays, dayDiff, greeting, headerDate, toISODate } from '../lib/dates'
import { dayPhrase, dayTitle, eventsOn, shownDay, tasksOn } from '../lib/dayView'
import { useDayOffset } from '../lib/useDayOffset'
import { useInView } from '../lib/useInView'
import { BriefActionSheet, BriefCheck, BriefLinks, BriefMore, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { SwipeRow } from '../components/SwipeRow'
import { DaySwipe } from '../components/DaySwipe'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { FollowUpTag } from '../components/WaitingTag'
import { NotesButton, NotesSheet } from '../components/TaskNotes'
import { isOverdue, sortTasks } from '../lib/tasks'
import { timeLabel } from '../lib/taskTime'
import type { Brief } from '../lib/useSummaries'
import { useJustDone } from '../lib/useJustDone'
import { isWaiting } from '../lib/waiting'

type Props = {
  tasks: Task[]
  events: CalendarEvent[]
  onToggle: (id: string) => void
  /** For Calendar, `day` (`YYYY-MM-DD`) is the day to open on. */
  onNavigate: (tab: Tab, day?: string) => void
  /** `due` (`YYYY-MM-DD`) is the day being shown, when it isn't today. */
  onAdd: (due?: string) => void
  onOpen: (id: string) => void
  onReschedule: (id: string, due: string) => void
  /** Moves a waiting task's follow-up day. */
  onSetWaiting: (id: string, waiting: Waiting | null) => void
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
  onSetWaiting,
  briefings,
  onOpenBriefing,
  brief: briefApi,
}: Props) {
  const now = useNow()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { brief, cleared, complete, makeTask, snooze, undo } = briefApi
  const justDone = useJustDone()
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = tasks.find((t) => t.id === notesFor)
  // The brief item whose actions (make it a task, snooze) are open.
  const [actionId, setActionId] = useState<string | null>(null)
  const actionItem = brief.find((b) => b.id === actionId)
  // Events and tasks show today, or another day swiped to (back to today when the app is reopened).
  const [offset, setOffset] = useDayOffset()
  const day = shownDay(now, offset)
  const dayKey = toISODate(day)
  const isToday = offset === 0
  const title = dayTitle(day, now)
  // On today, an event stays until its end time.
  const dayEvents = eventsOn(allEvents, day, now)
  const events = dayEvents.slice(0, 3)
  const moreEvents = dayEvents.length - events.length
  // Open tasks due that day. A ticked-off one leaves the list; Undo brings it back for a few seconds.
  const list = tasksOn(tasks, day, now)
  // Swiping a row left moves it a day on: to tomorrow from today, else to the day after the one shown. A waiting task
  // here is due a follow-up, so that's what moves.
  const nextDay = toISODate(addDays(isToday ? now : day, 1))
  const later = (t: Task) =>
    isWaiting(t) ? onSetWaiting(t.id, { on: t.waitingOn ?? '', followUp: nextDay }) : onReschedule(t.id, nextDay)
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
      <NavTitle title="Today" shown={!titleInView} />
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
        <h1 ref={titleRef} className="title">
          {greeting(now)}, Brandon
        </h1>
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

      <DaySwipe className="stack-22" onStep={(dir) => setOffset(offset + dir)}>
        <section className="stack-10" aria-label={`Events ${dayPhrase(day, now)}`}>
          <div className="section-head">
            <h2>
              {title}
              {Math.abs(dayDiff(now, day)) === 1 && <span className="day-sub">{headerDate(day)}</span>}
            </h2>
            <div className="section-actions">
              {!isToday && (
                <button type="button" className="link" onClick={() => setOffset(0)}>
                  Back to today
                </button>
              )}
              <button type="button" className="link" onClick={() => onNavigate('calendar', dayKey)}>
                Calendar
              </button>
            </div>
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
            <div className="empty">
              {isToday ? 'Nothing else scheduled today.' : `Nothing scheduled ${dayPhrase(day, now)}.`}
            </div>
          )}
          {moreEvents > 0 && (
            <button type="button" className="link more-events" onClick={() => onNavigate('calendar', dayKey)}>
              +{moreEvents} more
            </button>
          )}
        </section>

        <section className="stack-6">
          <div className="section-head">
            <h2>Tasks</h2>
            <div className="section-actions">
              <button type="button" className="link" onClick={() => onNavigate('tasks')}>
                Upcoming
              </button>
              <button
                type="button"
                className="icon-btn outline"
                aria-label={isToday ? 'Add task' : `Add task for ${title}`}
                onClick={() => onAdd(isToday ? undefined : dayKey)}
              >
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
                  left={{
                    label: isToday ? 'Tomorrow' : 'Next day',
                    onSwipe: () => later(t),
                  }}
                >
                  {/* No checkbox: swipe right to complete, or Mark done in the task sheet. */}
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span>
                      <Linkify text={t.title} />
                    </span>
                  </RowOpen>
                  {t.dueTime && !isWaiting(t) && (
                    <span className="row-time" data-overdue={isOverdue(t, now)}>
                      {timeLabel(t.dueTime)}
                    </span>
                  )}
                  <FollowUpTag task={t} now={now} compact />
                  <ReminderTag task={t} compact />
                  <RepeatTag task={t} compact />
                  <PriorityTag task={t} />
                  <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                </SwipeRow>
              ))}
            </div>
          ) : (
            <div className="empty">{isToday ? 'All clear for today.' : `Nothing due ${dayPhrase(day, now)}.`}</div>
          )}
          <TaskDoneUndo task={justDone.task} onUndo={undoDone} />
        </section>
      </DaySwipe>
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
