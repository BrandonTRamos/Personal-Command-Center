import { useTabMotion } from '../lib/useTabMotion'
import { useMemo, useState, type CSSProperties } from 'react'
import { Linkify, RowOpen } from '../components/Linkify'
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { eventColors, mergedAttr } from '../lib/calendars'
import { headerDate } from '../lib/dates'
import { dayPhrase, dayProgress, eventsOn, tasksOn } from '../lib/dayView'
import { useInView } from '../lib/useInView'
import { TodayBrief } from '../components/BriefParts'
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
import { tasksDueLabel } from '../lib/daySummary'
import { UpNext } from '../components/UpNext'
import { listTime } from '../lib/timeline'
import { sortTasks } from '../lib/tasks'
import { useToday, type TodayProps } from '../lib/useToday'
import { TodayTaskTime } from '../components/TaskDueTag'
import { SearchButton } from '../components/SearchButton'
import './today.css'

export function Today(props: TodayProps) {
  const { tasks, onNavigate, onOpen, briefings, onOpenBriefing, brief, research, onOpenResearch, onReorder } = props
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
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const dayEvents = useMemo(() => eventsOn(allEvents, day, now), [allEvents, day, now])
  const list = useMemo(() => sortTasks(tasksOn(tasks, day, now)), [tasks, day, now])
  const [section, setSection] = useState<'Tasks' | 'Schedule'>('Tasks')
  const { content: motionRef, onClickCapture } = useTabMotion(section)
  const addLabel = isToday ? 'Add task' : `Add task for ${title}`
  const { shown: todayTasks, overdue: late } = useMemo(() => dayProgress(tasks, now, now), [tasks, now])
  const due = tasksDueLabel(todayTasks.length - late, late)

  return (
    <div className="screen stack-22 today">
      <NavTitle title="Today" shown={!titleInView} />
      <header className="screen-top">
        <div>
          <h1 ref={titleRef} className="title">
            Today
          </h1>
          <div className="today-line">
            <span>{headerDate(now)}</span>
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
        <div className="screen-top-actions">
          <SearchButton />
          <button type="button" className="icon-btn today-add" aria-label={addLabel} onClick={addTask}>
            <PlusIcon size={19} />
          </button>
        </div>
      </header>

      <UpNext events={allEvents} now={now} onOpen={setOpenEvent} compact />

      <TodayBrief {...brief} oneOpen />

      <DaySwipe className="stack-16" onStep={(dir) => setOffset(offset + dir)}>
        <div className="today-day-row">
          <div onClickCapture={onClickCapture} className="today-switch" role="group" aria-label="Day view">
            {(['Tasks', 'Schedule'] as const).map((name) => (
              <button key={name} type="button" aria-pressed={section === name} onClick={() => setSection(name)}>
                {name} {name === 'Tasks' ? list.length : dayEvents.length}
              </button>
            ))}
          </div>
          <div className="day-step" role="group" aria-label="Choose day">
            <button type="button" aria-label="Previous day" onClick={() => setOffset(offset - 1)}>
              <ChevronLeftIcon size={16} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              className="day-step-name"
              data-away={!isToday || undefined}
              aria-label={isToday ? undefined : `${title}, back to today`}
              onClick={() => setOffset(0)}
            >
              {title}
            </button>
            <button type="button" aria-label="Next day" onClick={() => setOffset(offset + 1)}>
              <ChevronRightIcon size={16} strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {section === 'Tasks' ? (
          <section ref={motionRef} className="card home-card home-tasks" aria-label={`Tasks ${dayPhrase(day, now)}`}>
            {list.length ? (
              <ReorderList
                items={list}
                className="list home-list"
                enabled
                onReorder={onReorder}
                // oxlint-disable-next-line react/no-unstable-nested-components -- ReorderList invokes row as a callback. The mounted SwipeRow keeps its task ID key.
                row={(t, reorder) => (
                  <SwipeRow
                    key={t.id}
                    className="row row-compact"
                    right={{ label: 'Done', onSwipe: () => completeTask(t) }}
                    left={{ label: isToday ? 'Tomorrow' : 'Next day', onSwipe: () => later(t) }}
                    reorder={reorder}
                  >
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
                      </span>
                    </RowOpen>
                    <TodayTaskTime task={t} now={now} onOpen={() => onOpen(t.id)} />
                    <NotesButton task={t} onOpen={() => setNotesFor(t.id)} />
                  </SwipeRow>
                )}
              />
            ) : (
              <div className="home-empty">
                {isToday ? 'All clear for today.' : `Nothing due ${dayPhrase(day, now)}.`}
              </div>
            )}
            <TaskDoneUndo task={justDone} onUndo={undoDone} />
            <button type="button" className="home-foot" onClick={() => onNavigate('tasks')}>
              All tasks
            </button>
          </section>
        ) : (
          <section ref={motionRef} className="card home-card" aria-label={`Events ${dayPhrase(day, now)}`}>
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
      {notesSheet}
    </div>
  )
}
