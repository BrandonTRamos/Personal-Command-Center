import { useState, type CSSProperties } from 'react'
import { TodayDial } from '../components/TodayDial'
import { UpNext } from '../components/UpNext'
import { EventSheet } from '../components/EventSheet'
import { ResearchChip } from '../components/ResearchChip'
import type { NewResearch } from '../lib/notes'
import { LaterButton } from '../components/LaterButton'
import { Linkify, RowOpen } from '../components/Linkify'
import { CheckSquareIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/Icons'
import type { Tab } from '../components/TabBar'
import type { Briefing, CalendarEvent, Task, Waiting } from '../data/types'
import { eventColors, mergedAttr } from '../lib/calendars'
import { addDays, dayDiff, fullDate, greeting, headerDate, toISODate } from '../lib/dates'
import { dayPhrase, dayTitle, shownDay, tasksOn } from '../lib/dayView'
import { isOutOfOffice } from '../lib/daySummary'
import { useDayOffset } from '../lib/useDayOffset'
import { useNow } from '../lib/now'
import { BriefActionSheet, BriefCheck, BriefHead, BriefSource, BriefLinks, BriefMore, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { FollowUpTag } from '../components/WaitingTag'
import { NotesButton, NotesSheet } from '../components/TaskNotes'
import { isOverdue, sortTasks, taskNotes } from '../lib/tasks'
import { TaskDueTag } from '../components/TaskDueTag'
import { timeLabel } from '../lib/taskTime'
import type { Brief } from '../lib/useSummaries'
import { useJustDone } from '../lib/useJustDone'
import { isWaiting } from '../lib/waiting'
import { blockStyle, hourLabel, hourRange, hoursBetween, layoutDay, nowPercent } from '../lib/timeline'

const ROW = 44

type Props = {
  /** Research and follow-up answers not yet opened (newResearch), beside Add task. */
  research: NewResearch[]
  onOpenResearch: () => void
  tasks: Task[]
  events: CalendarEvent[]
  onToggle: (id: string) => void
  onNavigate: (tab: Tab) => void
  /** `due` (`YYYY-MM-DD`) is the day being shown, when it isn't today. */
  onAdd: (due?: string) => void
  onOpen: (id: string) => void
  briefings: Briefing[]
  onOpenBriefing: (id: string) => void
  brief: Brief
  /** Moves a task to another day (`YYYY-MM-DD`). */
  onReschedule: (id: string, due: string) => void
  onSetWaiting: (id: string, waiting: Waiting | null) => void
}

export function TodayDesktop({
  research,
  onOpenResearch,
  tasks,
  events: calendarEvents,
  onToggle,
  onNavigate,
  onAdd,
  onOpen,
  briefings,
  onOpenBriefing,
  brief: briefApi,
  onReschedule,
  onSetWaiting,
}: Props) {
  const now = useNow()
  // Work out-of-office blocks ("OOO") stay on Calendar but not here.
  const allEvents = calendarEvents.filter((e) => !isOutOfOffice(e))
  // Tasks and events show today, or another day stepped to with the arrows (back to today when the app is reopened).
  const [offset, setOffset] = useDayOffset()
  // Which way the day slid, for the slide-in animation.
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const day = shownDay(now, offset)
  const dayKey = toISODate(day)
  const isToday = offset === 0
  const title = dayTitle(day, now)
  const goTo = (next: number) => {
    setSlide(next > offset ? 'next' : 'prev')
    setOffset(next)
  }
  const { brief, doneCount, cleared, complete, makeTask, snooze, undo } = briefApi
  const justDone = useJustDone()
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [notesFor, setNotesFor] = useState<string | null>(null)
  const withNotes = tasks.find((t) => t.id === notesFor)
  // The brief item whose actions (make it a task, snooze) are open.
  const [actionId, setActionId] = useState<string | null>(null)
  const actionItem = brief.find((b) => b.id === actionId)

  const dayEvents = allEvents.filter((e) => e.date === dayKey).sort((a, b) => a.start - b.start)
  // All-day events sit above the hourly timeline instead of in it.
  const allDay = dayEvents.filter((e) => e.allDay)
  const events = dayEvents.filter((e) => !e.allDay)
  const [first, last] = hourRange(events, 9, 18)
  const hours = hoursBetween(first, last)
  const nowAt = isToday ? nowPercent(now, first, last) : null
  const slots = layoutDay(events)

  // Tasks due that day, including overdue tasks when viewing today.
  const shown = sortTasks(tasksOn(tasks, day, now))
  // Only dated completions already loaded for this day count toward progress.
  const done = tasks.filter((task) => task.done && task.doneAt === dayKey).length
  const total = done + shown.length
  const overdue = shown.filter((task) => isOverdue(task, now)).length
  const addTask = () => onAdd(isToday ? undefined : dayKey)

  const completeTask = (t: Task) => {
    onToggle(t.id)
    justDone.remember(t)
  }
  // The button does what the phone's swipe left does: to tomorrow from today, else to the day after the one shown.
  // A waiting task here is due a follow-up, so that's what moves.
  const nextDay = toISODate(addDays(isToday ? now : day, 1))
  const later = (t: Task) =>
    isWaiting(t) ? onSetWaiting(t.id, { on: t.waitingOn ?? '', followUp: nextDay }) : onReschedule(t.id, nextDay)
  const undoDone = () => {
    if (justDone.task) onToggle(justDone.task.id)
    justDone.forget()
  }

  return (
    <div className="dt-content today-desktop">
      <header className="dt-head">
        <div className="today-intro">
          <h1 className="title">Today</h1>
          <span>{fullDate(now)} · {greeting(now)}, Brandon</span>
        </div>
        <div className="dt-actions">
          <ResearchChip items={research} onOpen={onOpenResearch} />
          <button type="button" className="pill solid" onClick={addTask}>
            <PlusIcon size={16} /> Add task
          </button>
        </div>
      </header>

      <div className="today-columns">
        <div className="today-column">
          <section className="today-progress" aria-label="Task progress">
            <div className="today-readout">
              <div className="progress-label"><CheckSquareIcon size={15} /> Task progress · {title}</div>
              <h2>{shown.length} {shown.length === 1 ? 'task' : 'tasks'} left</h2>
              <div className="progress-marks" aria-hidden="true" style={{ columnGap: `min(5px, ${35 / Math.max(1, total)}%)` }}>
                {Array.from({ length: total }, (_, i) => <i key={i} data-done={i < done} />)}
              </div>
              <span>{done} of {total} done</span>
              {overdue > 0 && <strong> · {overdue} overdue</strong>}
            </div>
            <TodayDial open={shown.length} done={done} />
          </section>
          <div className="dt-day">
            <div className="pair">
              <button type="button" className="icon-btn outline" aria-label="Previous day" onClick={() => goTo(offset - 1)}>
                <ChevronLeftIcon size={16} />
              </button>
              <button type="button" className="icon-btn outline" aria-label="Next day" onClick={() => goTo(offset + 1)}>
                <ChevronRightIcon size={16} />
              </button>
            </div>
            <h2>
              {title}
              {Math.abs(dayDiff(now, day)) === 1 && <span className="day-sub">{headerDate(day)}</span>}
            </h2>
            {!isToday && (
              <button type="button" className="link" onClick={() => goTo(0)}>
                Back to today
              </button>
            )}
          </div>
          <div className="today-column day-slide" key={dayKey} data-slide={slide ?? undefined}>
            <section className="card dt-card today-queue" aria-label="Tasks">
              <div className="dt-card-head">
                <h2>Task queue</h2>
                <button type="button" className="link" onClick={() => onNavigate('tasks')}>
                  All tasks <ChevronRightIcon size={15} />
                </button>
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
                      {t.category && <span className="row-sub">{t.category}</span>}
                      {taskNotes(t) && (
                        <span className="row-sub">
                          <Linkify text={taskNotes(t)} />
                        </span>
                      )}
                    </RowOpen>
                    <span className="tb-tags">
                      <FollowUpTag task={t} now={now} compact />
                      {isOverdue(t, now) ? (
                        <TaskDueTag task={t} now={now} onOpen={() => onOpen(t.id)} />
                      ) : t.dueTime && !isWaiting(t) && (
                        <span className="row-time" data-overdue={isOverdue(t, now)}>
                          {timeLabel(t.dueTime)}
                        </span>
                      )}
                      <ReminderTag task={t} compact />
                      <RepeatTag task={t} compact />
                      <PriorityTag task={t} />
                      {t.source && <span className="tag">{t.source}</span>}
                      <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                      <LaterButton title={t.title} label={isToday ? 'Tomorrow' : 'Next day'} onLater={() => later(t)} />
                    </span>
                  </div>
                ))}
                {shown.length === 0 && (
                  <div className="empty">{isToday ? 'All clear for today.' : `Nothing due ${dayPhrase(day, now)}.`}</div>
                )}
                <TaskDoneUndo task={justDone.task} onUndo={undoDone} />
              </div>
              <div className="dt-card-foot">
                <button type="button" className="link" onClick={addTask}>
                  <PlusIcon size={17} /> Add task
                </button>
              </div>
            </section>

            <section className="card dt-card" aria-label={`Events ${dayPhrase(day, now)}`}>
              <div className="dt-card-head">
                <h2>Schedule · {title}</h2>
                <span className="muted-13">{dayEvents.length === 1 ? '1 event' : `${dayEvents.length} events`}</span>
              </div>
              <div className="dt-card-body fill">
                {allDay.length > 0 && (
                  <div className="ad-row">
                    {allDay.map((e) => (
                      <span key={e.id} className="ad-pill" {...mergedAttr(e)} style={eventColors(e) as CSSProperties}>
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
                        ...eventColors(e),
                      }
                      return (
                        <div key={e.id} className="ev plain" {...mergedAttr(e)} style={style as CSSProperties}>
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
        </div>
        <div className="today-column">
          <UpNext events={allEvents} now={now} onOpen={setOpenEvent} />
          <section className="brief" data-clear={brief.length === 0 || undefined} aria-label="Your brief">
            <BriefHead count={brief.length} doneCount={doneCount} />
            {brief.length > 0 && (
              <ul className="brief-list">
                {brief.map((b) => (
                  <li key={b.id}>
                    <div className="brief-body">
                      <span>
                        <Linkify text={b.text} />
                      </span>
                      <BriefSource source={b.source} />
                      <BriefLinks links={b.links} />
                    </div>
                    <BriefCheck text={b.text} onDone={() => complete(b.id)} />
                    <BriefMore text={b.text} onOpen={() => setActionId(b.id)} />
                  </li>
                ))}
              </ul>
            )}
            <BriefUndo cleared={cleared} onUndo={undo} />
          </section>

          <LatestBriefing briefings={briefings} onOpen={onOpenBriefing} />
        </div>
      </div>
      {openEvent && <EventSheet event={openEvent} events={allEvents} onClose={() => setOpenEvent(null)} />}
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
