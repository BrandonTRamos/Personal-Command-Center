import { useMemo, useState, type CSSProperties } from 'react'
import { UpNext } from '../components/UpNext'
import { ResearchChip } from '../components/ResearchChip'
import { LaterButton } from '../components/LaterButton'
import { Linkify, RowOpen } from '../components/Linkify'
import { DayStep } from '../components/DayStep'
import { ChevronRightIcon, PlusIcon } from '../components/Icons'
import { eventColors, mergedAttr } from '../lib/calendars'
import { fullDate, greeting, toISODate } from '../lib/dates'
import { daySchedule, scheduleNote } from '../lib/daySchedule'
import { eventsLabel, tasksDueLabel } from '../lib/daySummary'
import { dayPhrase, dayProgress } from '../lib/dayView'
import { TodayBrief } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { FollowUpTag } from '../components/WaitingTag'
import { NotesButton } from '../components/TaskNotes'
import { useToday, type TodayProps } from '../components/useToday'
import { TodayTaskTime } from '../components/TaskDueTag'
import { gapLabel, listTime } from '../lib/timeline'

export function TodayDesktop(props: TodayProps) {
  const { tasks, onNavigate, onOpen, briefings, onOpenBriefing, brief, research, onOpenResearch } = props
  const {
    now,
    allEvents,
    setOpenEvent,
    setNotesFor,
    offset,
    setOffset,
    day,
    dayKey,
    isToday,
    title,
    addTask,
    completeTask,
    justDone,
    undoDone,
    later,
    notesSheet,
  } = useToday(props)
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const goTo = (next: number) => {
    setSlide(next > offset ? 'next' : 'prev')
    setOffset(next)
  }

  const { allDay, rows } = useMemo(() => daySchedule(allEvents.filter((e) => e.date === dayKey)), [allEvents, dayKey])
  const { shown, done, total } = useMemo(() => dayProgress(tasks, day, now), [tasks, day, now])
  // The header stays on today, whatever day the cards show.
  const { shown: dueToday, overdue: late } = useMemo(() => dayProgress(tasks, now, now), [tasks, now])
  const due = tasksDueLabel(dueToday.length - late, late)
  const eventCount = eventsLabel(allEvents, toISODate(now))

  return (
    <div className="dt-content today-desktop">
      <header className="dt-head">
        <div>
          <h1 className="title">{greeting(now)}, Brandon</h1>
          <div className="today-line">
            <span>{fullDate(now)}</span>
            {eventCount && <span>{eventCount}</span>}
            {due && <span>{due}</span>}
            {late > 0 && (
              <span>
                <button type="button" className="today-late" onClick={() => onNavigate('tasks')}>
                  {late} late
                </button>
              </span>
            )}
          </div>
        </div>
        <div className="dt-actions">
          <ResearchChip items={research} onOpen={onOpenResearch} />
          <button type="button" className="pill solid" onClick={addTask}>
            <PlusIcon size={16} /> Add task
            {/* N always adds for today. */}
            {isToday && <kbd aria-hidden="true">N</kbd>}
          </button>
        </div>
      </header>

      <div className="today-columns">
        <div className="today-column">
          <UpNext events={allEvents} now={now} onOpen={setOpenEvent} />
          <TodayBrief {...brief} />
        </div>
        <div className="today-column">
          <section className="card dt-card today-queue" aria-label="Tasks">
            <div className="dt-card-head">
              <h2>
                Tasks <span className="today-count">{shown.length}</span>
              </h2>
              <DayStep title={title} offset={offset} onChange={goTo} />
            </div>
            <div className="dt-card-body day-slide" key={dayKey} data-slide={slide ?? undefined}>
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
                    <span className="today-task-meta">
                      <PriorityTag task={t} />
                      {t.category}
                      <FollowUpTag task={t} now={now} compact />
                      <ReminderTag task={t} compact />
                      <RepeatTag task={t} compact />
                      {t.source && <span className="tag">{t.source}</span>}
                    </span>
                  </RowOpen>
                  <TodayTaskTime task={t} now={now} onOpen={() => onOpen(t.id)} />
                  <span className="today-tools">
                    <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                    <LaterButton title={t.title} label={isToday ? 'Tomorrow' : 'Next day'} onLater={() => later(t)} />
                  </span>
                </div>
              ))}
              {shown.length === 0 && (
                <div className="empty">{isToday ? 'All clear for today.' : `Nothing due ${dayPhrase(day, now)}.`}</div>
              )}
              <TaskDoneUndo task={justDone} onUndo={undoDone} />
            </div>
            <div className="dt-card-foot">
              <button type="button" className="link" onClick={() => onNavigate('tasks')}>
                All tasks <ChevronRightIcon size={15} />
              </button>
              {total > 0 && (
                <div className="today-readout">
                  <div className="progress-marks" aria-hidden="true">
                    {Array.from({ length: total }, (_, i) => (
                      <i key={i} data-done={i < done} />
                    ))}
                  </div>
                  {done} of {total} done
                </div>
              )}
            </div>
          </section>

          <section className="card dt-card today-schedule" aria-label={`Events ${dayPhrase(day, now)}`}>
            <div className="dt-card-head">
              <h2>Schedule {!isToday && <span className="muted-13">{title}</span>}</h2>
              <button type="button" className="link" onClick={() => onNavigate('calendar', dayKey)}>
                Calendar <ChevronRightIcon size={15} />
              </button>
            </div>
            <div className="dt-card-body day-slide" key={dayKey} data-slide={slide ?? undefined}>
              {allDay.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="ad-pill"
                  {...mergedAttr(e)}
                  style={eventColors(e) as CSSProperties}
                  onClick={() => setOpenEvent(e)}
                >
                  {e.title}
                  {!e.allDay && <span> · {e.time}</span>}
                </button>
              ))}
              {rows.map((row) =>
                'gap' in row ? (
                  <div key={`free-${row.gap.start}`} className="sched-free">
                    {gapLabel(row.gap.minutes)}
                  </div>
                ) : (
                  <button
                    key={row.event.id}
                    type="button"
                    className="sched-row"
                    {...mergedAttr(row.event)}
                    style={eventColors(row.event) as CSSProperties}
                    onClick={() => setOpenEvent(row.event)}
                  >
                    <span className="sched-time">{listTime(row.event)}</span>
                    <span className="sched-bar" aria-hidden="true" />
                    <span className="sched-text">
                      <span className="sched-title">{row.event.title}</span>
                      <span className="sched-where">{scheduleNote(row.event)}</span>
                    </span>
                  </button>
                ),
              )}
              {allDay.length + rows.length === 0 && (
                <div className="empty">Nothing scheduled {dayPhrase(day, now)}.</div>
              )}
            </div>
          </section>
          <LatestBriefing briefings={briefings} onOpen={onOpenBriefing} />
        </div>
      </div>
      {notesSheet}
    </div>
  )
}
