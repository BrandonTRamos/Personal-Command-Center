import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { CalendarIcon, CheckSquareIcon, ChevronLeftIcon, ChevronRightIcon, ClockIcon, PlusIcon, SettingsIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { SettingsSheet } from '../components/SettingsSheet'
import { eventColors, isBackground, mergedAttr } from '../lib/calendars'
import { greeting, fullDate, toISODate } from '../lib/dates'
import { dayPhrase, dayStepperModel, eventsOn, tasksOn, type DayStepperModel } from '../lib/dayView'
import { useInView } from '../lib/useInView'
import { BriefCheck, BriefHead, BriefQuestion, BriefSource, BriefInlineActions, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { ReorderList } from '../components/ReorderList'
import { SwipeRow } from '../components/SwipeRow'
import { DaySwipe } from '../components/DaySwipe'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { FollowUpTag } from '../components/WaitingTag'
import { NotesButton } from '../components/TaskNotes'
import { ResearchChip } from '../components/ResearchChip'
import { dayHeadline } from '../lib/daySummary'
import { UpNext } from '../components/UpNext'
import { listTime } from '../lib/timeline'
import { isWaiting } from '../lib/waiting'
import { sortTasks } from '../lib/tasks'

import { useToday, type TodayProps } from '../lib/useToday'
import { TodayTaskTime } from '../components/TaskDueTag'
import { SearchButton } from '../components/SearchButton'

import './today.css'

export function Today(props: TodayProps) {
  const { tasks, onNavigate, onOpen, briefings, onOpenBriefing, brief: briefApi, research, onOpenResearch, onReorder } = props
  const {
    now, allEvents, setOpenEvent, setNotesFor, offset, setOffset, day, dayKey, isToday, title,
    addTask, completeTask, justDone, undoDone, later, eventSheet, notesSheet,
  } = useToday(props)
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const { brief, doneCount, cleared, complete, makeTask, snooze, undo } = briefApi
  // The brief item whose snooze choices are showing inline (one at a time).
  const [snoozeId, setSnoozeId] = useState<string | null>(null)
  // On today, an event stays until its end time.
  const dayEvents = useMemo(() => eventsOn(allEvents, day, now), [allEvents, day, now])
  // Open tasks due that day, including overdue on today. Completing removes a task; Undo brings it back.
  const list = useMemo(() => sortTasks(tasksOn(tasks, day, now)), [tasks, day, now])
  const [section, setSection] = useState<'Tasks' | 'Schedule'>('Tasks')
  const addLabel = isToday ? 'Add task' : `Add task for ${title}`
  // The read on today at the top: what's left on the calendar, what's due, what's overdue. Always today, whatever day
  // the cards below are showing.
  const todayKey = toISODate(now)
  const todayEvents = isToday ? dayEvents : eventsOn(allEvents, now, now)
  const todayTasks = isToday ? list : tasksOn(tasks, now, now)
  const overdue = tasks.filter((t) => !t.done && !isWaiting(t) && t.due && t.due < todayKey).length
  // Birthdays and holidays are listed but don't make the day busy.
  const stats = { events: todayEvents.filter((e) => !isBackground(e)).length, due: todayTasks.length - overdue, overdue }

  return (
    <div className="screen stack-22 today">
      <NavTitle title="Today" shown={!titleInView} />
      <header className="stack-4">
        <div className="screen-top">
          <div>
            <h1 ref={titleRef} className="title">Today</h1>
            <div className="today-date">{fullDate(now)}</div>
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
            <button type="button" className="icon-btn today-add" aria-label={addLabel} onClick={addTask}>
              <PlusIcon size={19} />
            </button>
          </div>
        </div>
        <div className="today-summary">{greeting(now)} · {dayHeadline(stats, now)}</div>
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
        </div>
      </header>

      <UpNext events={allEvents} now={now} onOpen={setOpenEvent} />

      <section className="brief" data-clear={brief.length === 0 || undefined} aria-label="Your brief">
        <BriefHead phone count={brief.length} doneCount={doneCount} notices={briefApi.responses.notices} />
        {brief.length > 0 && (
          <ul className="brief-list">
            {brief.map((b) => 'choices' in b ? <BriefQuestion key={b.id + ':' + b.createdAt} question={b} responses={briefApi.responses} /> : (
              <li key={b.id}>
                <div className="brief-body">
                  <BriefSource source={b.source} />
                  <span>
                    <Linkify text={b.text} />
                  </span>
                  <BriefInlineActions
                    item={b}
                    snoozing={snoozeId === b.id}
                    onSnoozing={(open) => setSnoozeId(open ? b.id : null)}
                    onTask={() => {
                      setSnoozeId(null)
                      makeTask(b.id)
                    }}
                    onSnooze={(until) => {
                      setSnoozeId(null)
                      snooze(b.id, until)
                    }}
                  />
                </div>
                <BriefCheck text={b.text} onDone={() => complete(b.id)} />
              </li>
            ))}
          </ul>
        )}
        <BriefUndo cleared={cleared} onUndo={undo} />
      </section>

      <DaySwipe className="stack-16" onStep={(dir) => setOffset(offset + dir)}>
        <DayStepper model={dayStepperModel(now, offset)} onChoose={setOffset}>
          <button
            type="button"
            className="day-step-add"
            aria-label={addLabel}
            onClick={addTask}
          >
            <PlusIcon size={15} strokeWidth={2.5} />
            Add task
          </button>
        </DayStepper>

        <div className="today-switch" role="group" aria-label="Day view">
          {(['Tasks', 'Schedule'] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={section === name}
              onClick={() => setSection(name)}
            >
              {name}{name === 'Tasks' && ` ${list.length}`}
            </button>
          ))}
        </div>
        {section === 'Tasks' ? (
          <section className="card home-card home-tasks" aria-label={`Tasks ${dayPhrase(day, now)}`}>
            {list.length ? (
              // Touch and hold a row to drag it to another place; the Tasks tab shows the same order.
              <ReorderList
                items={list}
                className="list home-list"
                enabled
                onReorder={onReorder}
                row={(t, reorder) => (
                  <SwipeRow
                    key={t.id}
                    className={`row row-compact${t.priority === 'high' ? ' task-row-high' : ''}`}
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
                      <span className="today-task-meta">
                        {t.category}
                        <FollowUpTag task={t} now={now} compact />
                        <ReminderTag task={t} compact />
                        <RepeatTag task={t} compact />
                        <PriorityTag task={t} />
                      </span>
                    </RowOpen>
                    <TodayTaskTime task={t} now={now} onOpen={() => onOpen(t.id)} />
                    <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                  </SwipeRow>
                )}
              />
            ) : (
              <div className="home-empty">{isToday ? 'All clear for today.' : `Nothing due ${dayPhrase(day, now)}.`}</div>
            )}
            <TaskDoneUndo task={justDone} onUndo={undoDone} />
            <button type="button" className="home-foot" onClick={() => onNavigate('tasks')}>
              All tasks
            </button>
          </section>
        ) : (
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
        )}
      </DaySwipe>
      <ResearchChip items={research} onOpen={onOpenResearch} />
      <LatestBriefing briefings={briefings} onOpen={onOpenBriefing} />
      {eventSheet}
      {settingsOpen && (
        <SettingsSheet onClose={() => setSettingsOpen(false)} />
      )}
      {notesSheet}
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
