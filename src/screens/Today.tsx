import { useState, type CSSProperties, type ReactNode } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { EventSheet } from '../components/EventSheet'
import { CalendarIcon, CheckSquareIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, PlusIcon, SettingsIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { SettingsSheet } from '../components/SettingsSheet'
import type { Tab } from '../components/TabBar'
import type { Briefing, CalendarEvent, Task, Waiting } from '../data/types'
import { eventColors, isBackground, mergedAttr } from '../lib/calendars'
import { useNow } from '../lib/now'
import { addDays, greeting, headerDate, toISODate } from '../lib/dates'
import { dayPhrase, dayStepperModel, dayTitle, eventsOn, shownDay, tasksOn, type DayStepperModel } from '../lib/dayView'
import { useDayOffset } from '../lib/useDayOffset'
import { useInView } from '../lib/useInView'
import { BriefActionSheet, BriefCheck, BriefHead, BriefLinks, BriefMore, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { ReorderList } from '../components/ReorderList'
import { SwipeRow } from '../components/SwipeRow'
import { DaySwipe } from '../components/DaySwipe'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { FollowUpTag } from '../components/WaitingTag'
import { NotesButton, NotesSheet } from '../components/TaskNotes'
import { ResearchChip } from '../components/ResearchChip'
import type { NewResearch } from '../lib/notes'
import { countdown, dayHeadline, firstToStart, isOutOfOffice, upNext, upNextMeta } from '../lib/daySummary'
import { linkAttrs, meetingJoinLabel } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { clockLabel, hourLabel, listTime } from '../lib/timeline'
import { isOverdue, sortTasks } from '../lib/tasks'

import { TaskDueTag } from '../components/TaskDueTag'
import { timeLabel } from '../lib/taskTime'
import type { Brief } from '../lib/useSummaries'
import { useJustDone } from '../lib/useJustDone'
import { isWaiting } from '../lib/waiting'
import { SearchButton } from '../components/SearchButton'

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
  /** The day's tasks dragged into a new order (ids, top to bottom); shared with the Tasks tab. */
  onReorder: (ids: string[]) => void
  briefings: Briefing[]
  onOpenBriefing: (id: string) => void
  brief: Brief
  /** Research and follow-up answers not yet opened (newResearch), as a pill under the headline. */
  research: NewResearch[]
  onOpenResearch: () => void
}

export function Today({
  tasks,
  events: calendarEvents,
  onToggle,
  onNavigate,
  onAdd,
  onOpen,
  onReschedule,
  onSetWaiting,
  onReorder,
  briefings,
  onOpenBriefing,
  brief: briefApi,
  research,
  onOpenResearch,
}: Props) {
  const now = useNow()
  // Work out-of-office blocks ("OOO") stay on Calendar but not here.
  const allEvents = calendarEvents.filter((e) => !isOutOfOffice(e))
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { brief, doneCount, cleared, complete, makeTask, snooze, undo } = briefApi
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
  // Open tasks due that day, including overdue on today. Completing removes a task; Undo brings it back.
  const list = tasksOn(tasks, day, now)
  // Swiping a row left moves it a day on: to tomorrow from today, else to the day after the one shown. A waiting task
  // here is due a follow-up, so that's what moves.
  const nextDay = toISODate(addDays(isToday ? now : day, 1))
  const later = (t: Task) =>
    isWaiting(t) ? onSetWaiting(t.id, { on: t.waitingOn ?? '', followUp: nextDay }) : onReschedule(t.id, nextDay)
  // The read on today at the top: what's left on the calendar, what's due, what's overdue. Always today, whatever day
  // the cards below are showing.
  const todayKey = toISODate(now)
  const todayEvents = isToday ? dayEvents : eventsOn(allEvents, now, now)
  const todayTasks = isToday ? list : tasksOn(tasks, now, now)
  const overdue = tasks.filter((t) => !t.done && !isWaiting(t) && t.due && t.due < todayKey).length
  // Birthdays and holidays are listed but don't make the day busy.
  const stats = { events: todayEvents.filter((e) => !isBackground(e)).length, due: todayTasks.length - overdue, overdue }
  const next = upNext(allEvents, todayKey, now)
  const tomorrowFirst = next ? null : firstToStart(eventsOn(allEvents, addDays(now, 1), now))

  const completeTask = (t: Task) => {
    onToggle(t.id)
    justDone.remember(t)
  }
  const undoDone = () => {
    if (justDone.task) onToggle(justDone.task.id)
    justDone.forget()
  }

  return (
    <div className="screen stack-22 today">
      <NavTitle title="Today" shown={!titleInView} />
      <header className="stack-4">
        <div className="screen-top">
          <div className="eyebrow-date">
            {headerDate(now)} · {greeting(now)}
          </div>
          <div className="screen-top-actions">
            <button
              type="button"
              className="icon-btn outline"
              aria-label="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <SettingsIcon size={18} />
            </button>
            <SearchButton />
          </div>
        </div>
        <h1 ref={titleRef} className="title headline">
          {dayHeadline(stats, now)}
        </h1>
        <div className="stat-chips">
          <button type="button" className="stat-chip" onClick={() => onNavigate('calendar', todayKey)}>
            <CalendarIcon size={15} />
            {stats.events === 0 ? 'No events' : stats.events === 1 ? '1 event' : `${stats.events} events`}
          </button>
          <button type="button" className="stat-chip" onClick={() => onNavigate('tasks')}>
            <CheckSquareIcon size={15} />
            {stats.due === 0 ? 'No tasks' : stats.due === 1 ? '1 task' : `${stats.due} tasks`}
          </button>
          {overdue > 0 && (
            <button type="button" className="stat-chip" data-tone="danger" onClick={() => onNavigate('tasks')}>
              <ClockIcon size={15} />
              {overdue} overdue
            </button>
          )}
          <ResearchChip items={research} onOpen={onOpenResearch} />
        </div>
      </header>

      {next ? (
        // The Join link is the card's sibling, not inside it: a link can't sit in a button.
        <div className="upnext-wrap">
          <button
            type="button"
            className="card upnext"
            data-has-join={next.event.meetingUrl ? true : undefined}
            {...mergedAttr(next.event)}
            style={eventColors(next.event) as CSSProperties}
            onClick={() => setOpenEvent(next.event)}
          >
            <span className="upnext-label">
              <span className="upnext-dot" aria-hidden="true" />
              {next.now ? `Now · ends ${countdown(next.minutes)}` : `Up next · ${countdown(next.minutes)}`}
            </span>
            <span className="upnext-title">{next.event.title}</span>
            <span className="upnext-meta">{upNextMeta(next.event)}</span>
            <MiniDay events={todayEvents} now={now} />
          </button>
          {next.event.meetingUrl && (
            <a
              className="upnext-join"
              {...linkAttrs(next.event.meetingUrl, isAppleMobile())}
              aria-label={`${meetingJoinLabel(next.event.meetingUrl)}: ${next.event.title}`}
            >
              {meetingJoinLabel(next.event.meetingUrl)} ↗
            </a>
          )}
        </div>
      ) : (
        <div className="card upnext upnext-free">
          <span className="upnext-label">Up next</span>
          <span className="upnext-title">Nothing else on your calendar today</span>
          {tomorrowFirst && (
            <span className="upnext-meta">
              Tomorrow starts with {tomorrowFirst.title} at {clockLabel(tomorrowFirst.start)}
            </span>
          )}
        </div>
      )}

      <section className="brief" data-clear={brief.length === 0 || undefined} aria-label="Your brief">
        <BriefHead count={brief.length} doneCount={doneCount} />
        {brief.length > 0 && (
          <ul className="brief-list">
            {brief.map((b, i) => (
              <li key={b.id}>
                <span className="brief-num" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="brief-body">
                  <span className="brief-source">{b.source}</span>
                  <span>
                    <Linkify text={b.text} />
                  </span>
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

      <DaySwipe className="stack-16" onStep={(dir) => setOffset(offset + dir)}>
        <DayStepper model={dayStepperModel(now, offset)} onChoose={setOffset}>
          <button
            type="button"
            className="day-step-add"
            aria-label={isToday ? 'Add task' : `Add task for ${title}`}
            onClick={() => onAdd(isToday ? undefined : dayKey)}
          >
            <PlusIcon size={15} strokeWidth={2.5} />
            Add task
          </button>
        </DayStepper>

        <section className="card home-card home-tasks" aria-label={`Tasks ${dayPhrase(day, now)}`}>
          {list.length ? (
            // Touch and hold a row to drag it to another place; the Tasks tab shows the same order.
            <ReorderList
              items={sortTasks(list)}
              className="list home-list"
              enabled
              onReorder={onReorder}
              row={(t, reorder) => (
                <SwipeRow
                  key={t.id}
                  className="row row-compact"
                  right={{ label: 'Done', onSwipe: () => completeTask(t) }}
                  left={{
                    label: isToday ? 'Tomorrow' : 'Next day',
                    onSwipe: () => later(t),
                  }}
                  reorder={reorder}
                >
                  {/* No checkbox: swipe right to complete, or Mark done in the task sheet. */}
                  <RowOpen onOpen={() => onOpen(t.id)}>
                    <span>
                      <Linkify text={t.title} />
                    </span>
                  </RowOpen>
                  {isOverdue(t, now) ? (
                    <TaskDueTag task={t} now={now} onOpen={() => onOpen(t.id)} />
                  ) : t.dueTime && !isWaiting(t) && (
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
              )}
            />
          ) : (
            <div className="home-empty">{isToday ? 'All clear for today.' : `Nothing due ${dayPhrase(day, now)}.`}</div>
          )}
          <TaskDoneUndo task={justDone.task} onUndo={undoDone} />
          <button type="button" className="home-foot" onClick={() => onNavigate('tasks')}>
            All tasks
          </button>
        </section>

        <section className="card home-card" aria-label={`Events ${dayPhrase(day, now)}`}>
          <div className="home-card-head">
            <h3>Schedule</h3>
            <button type="button" className="link" onClick={() => onNavigate('calendar', dayKey)}>
              Calendar
              <ChevronRightIcon size={14} />
            </button>
          </div>
          {dayEvents.length ? (
            <div className="sched">
              {dayEvents.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="sched-row"
                  {...mergedAttr(e)}
                  style={eventColors(e) as CSSProperties}
                  onClick={() => setOpenEvent(e)}
                >
                  <span className="sched-time">{listTime(e)}</span>
                  <span className="sched-bar" aria-hidden="true" />
                  <span className="sched-text">
                    <span className="sched-title">{e.title}</span>
                    {e.where && <span className="sched-where">{e.where}</span>}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="home-empty">
              {isToday ? 'Nothing else scheduled today.' : `Nothing scheduled ${dayPhrase(day, now)}.`}
            </div>
          )}
        </section>

      </DaySwipe>
      {openEvent && <EventSheet event={openEvent} events={allEvents} onClose={() => setOpenEvent(null)} />}
      {settingsOpen && (
        <SettingsSheet onClose={() => setSettingsOpen(false)} />
      )}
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

/**
 * Today and the shown day as pills, with arrows to step past them, and an action on the right. Swiping the day's cards
 * sideways steps the same offset, so the two always agree.
 */
function DayStepper({
  model,
  onChoose,
  children,
}: {
  model: DayStepperModel
  onChoose: (offset: number) => void
  children: ReactNode
}) {
  const { prevOffset, nextOffset, pills } = model
  return (
    <div className="day-stepper">
      <div className="day-step-days" role="group" aria-label="Choose day">
        {pills.map((p) => (
          <span key={p.offset} className="day-step-slot">
            {p.active && prevOffset !== null && (
              <button
                type="button"
                className="day-step-arrow"
                aria-label="Previous day"
                onClick={() => onChoose(prevOffset)}
              >
                <ChevronLeftIcon size={14} strokeWidth={2.5} />
              </button>
            )}
            <button
              type="button"
              className="day-step-pill"
              aria-pressed={p.active}
              onClick={() => onChoose(p.offset)}
            >
              {p.label}
            </button>
          </span>
        ))}
        {nextOffset !== null && (
          <button type="button" className="day-step-arrow" aria-label="Next day" onClick={() => onChoose(nextOffset)}>
            <ChevronRightIcon size={14} strokeWidth={2.5} />
          </button>
        )}
      </div>
      {children}
    </div>
  )
}

/** A strip of the next few hours with today's events on it and a marker for now (from an hour ago, 7 hours wide). */
function MiniDay({ events, now }: { events: CalendarEvent[]; now: Date }) {
  const at = now.getHours() * 60 + now.getMinutes()
  const from = Math.max(0, Math.min(17 * 60, Math.floor(at / 60) * 60 - 60))
  const span = 7 * 60
  const pct = (m: number) => `${((m - from) / span) * 100}%`
  const hours = Array.from({ length: 8 }, (_, i) => from / 60 + i)
  return (
    <span className="mini-day" aria-hidden="true">
      <span className="mini-track">
        {events
          .filter((e) => !e.allDay && e.end > from && e.start < from + span)
          .map((e) => (
            <span
              key={e.id}
              className="mini-ev"
              {...mergedAttr(e)}
              style={
                {
                  left: pct(Math.max(e.start, from)),
                  width: `calc(${pct(Math.min(e.end, from + span))} - ${pct(Math.max(e.start, from))})`,
                  ...eventColors(e),
                } as CSSProperties
              }
            />
          ))}
        <span className="mini-now" style={{ left: pct(at) }} />
      </span>
      <span className="mini-hours">
        {hours.map((h, i) =>
          i % 2 === 1 ? (
            <span key={h} style={{ left: pct(h * 60) }}>
              {hourLabel(h % 24)}
            </span>
          ) : null,
        )}
      </span>
    </span>
  )
}
