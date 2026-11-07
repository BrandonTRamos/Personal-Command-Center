import { useRef, useState, type TouchEvent } from 'react'
import { EventSheet } from '../components/EventSheet'
import { NavTitle } from '../components/NavTitle'
import { ChevronLeftIcon, ChevronRightIcon } from '../components/Icons'
import { useNow } from '../lib/now'
import { useInView } from '../lib/useInView'
import type { CalendarEvent } from '../data/types'
import { syncLabel, type SyncState } from '../lib/events'
import { CALENDAR_COLORS } from '../lib/calendars'
import {
  addDays,
  fromISODate,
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
  /** Day to open on (`YYYY-MM-DD`), e.g. the day Today was showing; today when not given. */
  initialDay?: string
}

export function Calendar({ events, sync, initialDay }: Props) {
  const now = useNow()
  const [selected, setSelected] = useState(() => (initialDay ? fromISODate(initialDay) : startOfDay(now)))
  // Which way the week strip should slide in after a week change.
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const status = syncLabel(sync, now)
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  const todayKey = toISODate(now)

  const shiftWeek = (weeks: 1 | -1) => {
    setSelected(addDays(selected, weeks * 7))
    setSlide(weeks === 1 ? 'next' : 'prev')
  }

  // Swipe left for next week, right for previous. Only a clearly horizontal swipe counts, so scrolling still works.
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    touchStart.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const t = e.changedTouches[0]
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    shiftWeek(dx < 0 ? 1 : -1)
  }

  const weekStart = startOfWeek(selected)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const selectedKey = toISODate(selected)
  const dayEvents = events.filter((e) => e.date === selectedKey).sort((a, b) => a.start - b.start)
  const hasEvents = new Set(events.map((e) => e.date))

  return (
    <div className="screen stack-20">
      <NavTitle title="Calendar" shown={!titleInView} />
      <header className="screen-head">
        <div className="stack-6">
          <h1 ref={titleRef} className="title">
            Calendar
          </h1>
          <div className="sync">
            <span className="sync-dot" data-tone={status.tone} aria-hidden="true" />
            <span>{status.text}</span>
          </div>
        </div>
      </header>

      <div className="section-head center">
        <h2 className="month">{monthYear(selected)}</h2>
        <div className="pair">
          <button
            type="button"
            className="icon-btn outline"
            aria-label="Previous week"
            onClick={() => shiftWeek(-1)}
          >
            <ChevronLeftIcon size={16} />
          </button>
          <button
            type="button"
            className="icon-btn outline"
            aria-label="Next week"
            onClick={() => shiftWeek(1)}
          >
            <ChevronRightIcon size={16} />
          </button>
        </div>
      </div>

      <div
        className="week-strip"
        key={toISODate(weekStart)}
        data-slide={slide ?? undefined}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {days.map((d) => {
          const key = toISODate(d)
          const on = key === selectedKey
          return (
            <button
              key={key}
              type="button"
              className="day"
              aria-pressed={on}
              data-today={key === todayKey}
              aria-label={`${weekdayLong(d)} ${d.getDate()}${key === todayKey ? ', today' : ''}`}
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
          <button key={e.id} type="button" className="card event-card" onClick={() => setOpenEvent(e)}>
            <div className="event-bar" style={{ background: CALENDAR_COLORS[e.calendar] }} />
            <div className="event-body">
              <div className="event-title">{e.title}</div>
              <div className="event-meta">
                {[e.time, e.where].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="tag">{e.calendar}</div>
          </button>
        ))}
        {dayEvents.length === 0 && <div className="empty">Nothing scheduled. Enjoy the open day.</div>}
      </div>

      <a className="link" href="https://calendar.google.com" target="_blank" rel="noreferrer">
        Open in Google Calendar
      </a>

      {openEvent && <EventSheet event={openEvent} onClose={() => setOpenEvent(null)} />}
    </div>
  )
}
