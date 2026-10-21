import { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/Icons'
import { useNow } from '../lib/now'
import type { CalendarEvent } from '../data/types'
import { syncLabel, type SyncState } from '../lib/events'
import { CALENDAR_COLORS } from '../lib/calendars'
import {
  addDays,
  longDayTitle,
  monthYear,
  startOfDay,
  startOfWeek,
  toISODate,
  weekdayLong,
  weekdayShort,
} from '../lib/dates'

type Props = {
  events: CalendarEvent[]
  sync: SyncState
}

export function Calendar({ events, sync }: Props) {
  const now = useNow()
  const [selected, setSelected] = useState(() => startOfDay(now))
  const status = syncLabel(sync, now)

  const weekStart = startOfWeek(selected)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const selectedKey = toISODate(selected)
  const dayEvents = events.filter((e) => e.date === selectedKey).sort((a, b) => a.start - b.start)
  const hasEvents = new Set(events.map((e) => e.date))

  return (
    <div className="screen stack-20">
      <header className="screen-head">
        <div className="stack-6">
          <h1 className="title">Calendar</h1>
          <div className="sync">
            <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
            <span>{status.text}</span>
          </div>
        </div>
        <button type="button" className="icon-btn solid" aria-label="New event">
          <PlusIcon />
        </button>
      </header>

      <div className="section-head center">
        <h2 className="month">{monthYear(selected)}</h2>
        <div className="pair">
          <button
            type="button"
            className="icon-btn outline"
            aria-label="Previous week"
            onClick={() => setSelected(addDays(selected, -7))}
          >
            <ChevronLeftIcon size={16} />
          </button>
          <button
            type="button"
            className="icon-btn outline"
            aria-label="Next week"
            onClick={() => setSelected(addDays(selected, 7))}
          >
            <ChevronRightIcon size={16} />
          </button>
        </div>
      </div>

      <div className="week-strip">
        {days.map((d) => {
          const key = toISODate(d)
          const on = key === selectedKey
          return (
            <button
              key={key}
              type="button"
              className="day"
              aria-pressed={on}
              aria-label={`${weekdayLong(d)} ${d.getDate()}`}
              onClick={() => setSelected(d)}
            >
              <span className="day-label">{weekdayShort(d)}</span>
              <span className="day-num">{d.getDate()}</span>
              <span className="day-dot" data-on={hasEvents.has(key)} aria-hidden="true" />
            </button>
          )
        })}
      </div>

      <div className="section-head">
        <h2>{longDayTitle(selected)}</h2>
        <div className="muted-13">
          {dayEvents.length === 1 ? '1 event' : `${dayEvents.length} events`}
        </div>
      </div>

      <div className="stack-10">
        {dayEvents.map((e) => (
          <div key={e.id} className="card event-card">
            <div className="event-bar" style={{ background: CALENDAR_COLORS[e.calendar] }} />
            <div className="event-body">
              <div className="event-title">{e.title}</div>
              <div className="event-meta">
                {[e.time, e.where].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="tag">{e.calendar}</div>
          </div>
        ))}
        {dayEvents.length === 0 && <div className="empty">Nothing scheduled. Enjoy the open day.</div>}
      </div>

      <a className="link" href="https://calendar.google.com" target="_blank" rel="noreferrer">
        Open in Google Calendar
      </a>
    </div>
  )
}
