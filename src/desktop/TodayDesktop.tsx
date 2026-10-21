import { useMemo, type CSSProperties } from 'react'
import { PlusIcon, SparkIcon } from '../components/Icons'
import type { Tab } from '../components/TabBar'
import type { CalendarEvent, Task } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { fullDate, greeting, toISODate } from '../lib/dates'
import { useNow } from '../lib/now'
import { PriorityTag } from '../components/PriorityTag'
import { GROUP_ORDER, dueLabelShort, groupOf, isOverdue, sortTasks } from '../lib/tasks'
import { useSummaries } from '../lib/useSummaries'
import { blockStyle, hourLabel, hourRange, hoursBetween, layoutDay, nowPercent } from './timeline'

const ROW = 44

type Props = {
  tasks: Task[]
  events: CalendarEvent[]
  onToggle: (id: string) => void
  onNavigate: (tab: Tab) => void
  onAdd: () => void
  onOpen: (id: string) => void
}

/** "Calendar agent" -> "Calendar" */
const sourceLabel = (source: string) => source.replace(/ agent$/i, '')

export function TodayDesktop({ tasks, events: allEvents, onToggle, onNavigate, onAdd, onOpen }: Props) {
  const now = useNow()
  const today = toISODate(now)
  const brief = useSummaries(now)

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

  const shown = tasks.filter((t) => !t.done && groupOf(t, now) !== 'Later')
  const overdue = shown.filter((t) => isOverdue(t, now)).length
  const groups = GROUP_ORDER.map((name) => ({ name, items: sortTasks(shown.filter((t) => groupOf(t, now) === name)) })).filter(
    (g) => g.items.length > 0,
  )

  return (
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">{fullDate(now)}</div>
          <h1 className="title">{greeting(now)}, Brandon</h1>
        </div>
        <div className="dt-actions">
          <button type="button" className="pill">
            <PlusIcon size={16} />
            New event
          </button>
          <button type="button" className="pill solid" onClick={onAdd}>
            <PlusIcon size={16} />
            Add task
          </button>
        </div>
      </header>

      <section className="brief" aria-label="Your brief">
        <div className="brief-head">
          <SparkIcon size={18} className="brief-spark" />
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
              <span className="brief-dot" aria-hidden="true" />
              <span>{b.text}</span>
              <span className="brief-src">{sourceLabel(b.source)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="dt-cols">
        <section className="card dt-card" aria-label="Tasks">
          <div className="dt-card-head">
            <h2>Tasks</h2>
            <span className="muted-13">
              {shown.length} open{overdue ? ` · ${overdue} overdue` : ''}
            </span>
          </div>
          <div className="dt-card-body">
            {groups.map((g) => (
              <div key={g.name}>
                <h3 className="tb-group" data-overdue={g.name === 'Overdue'}>
                  {g.name}
                </h3>
                {g.items.map((t) => (
                  <div key={t.id} className="tb-row compact">
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={`Complete ${t.title}`}
                        checked={t.done}
                        onChange={() => onToggle(t.id)}
                      />
                    </label>
                    <button type="button" className="row-open" onClick={() => onOpen(t.id)}>
                      <span>{t.title}</span>
                      {t.description && <span className="row-sub">{t.description}</span>}
                    </button>
                    <span className="tb-tags">
                      <PriorityTag task={t} />
                      {t.source && <span className="tag">{t.source}</span>}
                    </span>
                    <span className="tb-due" data-overdue={isOverdue(t, now)}>
                      {dueLabelShort(t, now)}
                    </span>
                  </div>
                ))}
              </div>
            ))}
            {groups.length === 0 && <div className="empty">All clear for the week.</div>}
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
                  const style = { ...blockStyle(e, first, last, slots.get(e.id), 8, 0, 36), '--c': CALENDAR_COLORS[e.calendar] }
                  return (
                    <div key={e.id} className="ev plain" style={style as CSSProperties}>
                      <span className="ev-title">{e.title}</span>
                      <span className="ev-meta">
                        {[e.time, e.where].filter(Boolean).join(' · ')}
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
  )
}
