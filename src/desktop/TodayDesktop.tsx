import { useMemo, useState, type CSSProperties } from 'react'
import { TodayDial } from '../components/TodayDial'
import { UpNext } from '../components/UpNext'
import { ResearchChip } from '../components/ResearchChip'
import { LaterButton } from '../components/LaterButton'
import { Linkify, RowOpen } from '../components/Linkify'
import { CheckSquareIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/Icons'
import { eventColors, mergedAttr } from '../lib/calendars'
import { dayDiff, fullDate, greeting, headerDate } from '../lib/dates'
import { dayPhrase, dayProgress } from '../lib/dayView'
import { BriefActionSheet, BriefCheck, BriefHead, BriefQuestion, BriefSource, BriefLinks, BriefMore, BriefUndo } from '../components/BriefParts'
import { LatestBriefing } from '../components/BriefingParts'
import { PriorityTag } from '../components/PriorityTag'
import { ReminderTag } from '../components/ReminderTag'
import { RepeatTag } from '../components/RepeatTag'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { FollowUpTag } from '../components/WaitingTag'
import { NotesButton } from '../components/TaskNotes'
import { taskNotes } from '../lib/tasks'
import { useToday, type TodayProps } from '../lib/useToday'
import { TodayTaskTime } from '../components/TaskDueTag'
import { blockStyle, hourLabel, hourRange, hoursBetween, layoutDay, nowPercent } from '../lib/timeline'

const ROW = 44

export function TodayDesktop(props: TodayProps) {
  const { tasks, onNavigate, onOpen, briefings, onOpenBriefing, brief: briefApi, research, onOpenResearch } = props
  const {
    now, allEvents, setOpenEvent, setNotesFor, offset, setOffset, day, dayKey, isToday, title,
    addTask, completeTask, justDone, undoDone, later, eventSheet, notesSheet,
  } = useToday(props)
  // Which way the day slid, for the slide-in animation.
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const goTo = (next: number) => {
    setSlide(next > offset ? 'next' : 'prev')
    setOffset(next)
  }
  const { brief, doneCount, cleared, complete, makeTask, snooze, undo } = briefApi
  // The brief item whose actions (make it a task, snooze) are open.
  const [actionId, setActionId] = useState<string | null>(null)
  const actionItem = brief.find((b) => b.id === actionId)

  const dayEvents = useMemo(() => allEvents.filter(e => e.date === dayKey).sort((a, b) => a.start - b.start), [allEvents, dayKey])
  // All-day events sit above the hourly timeline instead of in it.
  const allDay = dayEvents.filter((e) => e.allDay)
  const events = dayEvents.filter((e) => !e.allDay)
  const [first, last] = hourRange(events, 9, 18)
  const hours = hoursBetween(first, last)
  const nowAt = isToday ? nowPercent(now, first, last) : null
  const slots = layoutDay(events)

  const { shown, done, total, overdue } = useMemo(() => dayProgress(tasks, day, now), [tasks, day, now])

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
                      <TodayTaskTime task={t} now={now} onOpen={() => onOpen(t.id)} />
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
                <TaskDoneUndo task={justDone} onUndo={undoDone} />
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
            <BriefHead count={brief.length} doneCount={doneCount} notices={briefApi.responses.notices} />
            {brief.length > 0 && (
              <ul className="brief-list">
                {brief.map((b) => 'choices' in b ? <BriefQuestion key={b.id + ':' + b.createdAt} question={b} responses={briefApi.responses} /> : (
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
      {eventSheet}
      {actionItem && !('choices' in actionItem) && (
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
      {notesSheet}
    </div>
  )
}
