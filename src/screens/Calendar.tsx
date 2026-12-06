import { useLayoutEffect, useRef, useState, type CSSProperties, type TouchEvent } from 'react'
import { DaySwipe } from '../components/DaySwipe'
import { EventSheet } from '../components/EventSheet'
import { SyncStatus } from '../components/SyncStatus'
import { ChevronLeftIcon, ChevronRightIcon } from '../components/Icons'
import { useNow } from '../lib/now'
import type { CalendarEvent } from '../data/types'
import type { SyncState } from '../lib/events'
import { eventColors, mergedAttr } from '../lib/calendars'
import {
  addDays,
  fromISODate,
  longDayTitle,
  monthLong,
  monthShort,
  startOfDay,
  startOfWeek,
  toISODate,
  weekdayLong,
  weekdayShort,
} from '../lib/dates'
import { blockStyle, hourLabel, hoursBetween, layoutDay, nowPercent, scrollTarget } from '../lib/timeline'
import { SearchButton } from '../components/SearchButton'

type Props = {
  events: CalendarEvent[]
  sync: SyncState
  /** Day to open on (`YYYY-MM-DD`), e.g. the day Today was showing; today when not given. */
  initialDay?: string
}

/** Height of one hour in the day view. */
const HOUR = 56
const HOURS = hoursBetween(0, 23)

/**
 * Day view, like Outlook's on the iPhone: the month, a week strip, the chosen day and its all-day events pinned at the
 * top, then an hour-by-hour timeline that opens near now (today) or the first event. Swipe the strip for another
 * week, or the timeline for the next or previous day. Sync status (with Sync now) and the Google Calendar link sit at the bottom.
 */
export function Calendar({ events, sync, initialDay }: Props) {
  const now = useNow()
  const [selected, setSelected] = useState(() => (initialDay ? fromISODate(initialDay) : startOfDay(now)))
  // Which way the week strip should slide in after a week change.
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const todayKey = toISODate(now)
  const selectedKey = toISODate(selected)
  const isToday = selectedKey === todayKey
  const weekStart = startOfWeek(selected)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const hasEvents = new Set(events.map((e) => e.date))

  const dayEvents = events.filter((e) => e.date === selectedKey).sort((a, b) => a.start - b.start)
  const allDay = dayEvents.filter((e) => e.allDay)
  const timed = dayEvents.filter((e) => !e.allDay)
  const slots = layoutDay(timed)
  const nowAt = isToday ? nowPercent(now, 0, 23) : null

  const select = (day: Date) => {
    const next = startOfDay(day)
    if (toISODate(startOfWeek(next)) !== toISODate(weekStart)) setSlide(next > selected ? 'next' : 'prev')
    setSelected(next)
  }

  // Swipe the strip left for next week, right for previous. Only a clearly horizontal swipe counts.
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
    select(addDays(selected, dx < 0 ? 7 : -7))
  }

  // Open each day near what matters: now on today, else just before its first event (8 AM when it has none). Only a
  // new day, or its events arriving, moves the view, not every render or minute tick, so it reads the latest
  // values from a ref (updated first, as layout effects run in order).
  const target = useRef(0)
  useLayoutEffect(() => {
    target.current = scrollTarget(timed, isToday, now)
  })
  const scrollKey = `${selectedKey}:${timed.length}`
  useLayoutEffect(() => {
    const screen = screenRef.current
    const grid = gridRef.current
    if (!screen || !grid) return
    const gridTop = grid.getBoundingClientRect().top - screen.getBoundingClientRect().top + screen.scrollTop
    const headHeight = headRef.current?.offsetHeight ?? 0
    screen.scrollTo({ top: Math.max(0, gridTop + (target.current / 60) * HOUR - headHeight - 12) })
  }, [scrollKey])

  return (
    <div ref={screenRef} className="screen cal-screen">
      <header ref={headRef} className="cal-head">
        <div className="cal-top">
          <h1 className="cal-month">
            {/* Another year adds the year, so the month is shortened to leave room for the buttons ("Sep 2027"). */}
            {selected.getFullYear() !== now.getFullYear() ? (
              <>
                {monthShort(selected)}
                <span> {selected.getFullYear()}</span>
              </>
            ) : (
              monthLong(selected)
            )}
          </h1>
          <div className="cal-actions">
            {!isToday && (
              <button type="button" className="cal-today" onClick={() => select(now)}>
                Today
              </button>
            )}
            <button
              type="button"
              className="icon-ghost"
              aria-label="Previous week"
              onClick={() => select(addDays(selected, -7))}
            >
              <ChevronLeftIcon size={18} />
            </button>
            <button
              type="button"
              className="icon-ghost"
              aria-label="Next week"
              onClick={() => select(addDays(selected, 7))}
            >
              <ChevronRightIcon size={18} />
            </button>
            <SearchButton />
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
            return (
              <button
                key={key}
                type="button"
                className="day"
                aria-pressed={key === selectedKey}
                data-today={key === todayKey}
                aria-label={`${weekdayLong(d)} ${d.getDate()}${key === todayKey ? ', today' : ''}`}
                onClick={() => select(d)}
              >
                <span className="day-label">{weekdayShort(d)}</span>
                <span className="day-num">{d.getDate()}</span>
                <span className="day-dot" data-on={hasEvents.has(key)} aria-hidden="true" />
              </button>
            )
          })}
        </div>

        <div className="cal-day">
          <h2>{longDayTitle(selected)}</h2>
          <span className="muted-13">
            {dayEvents.length === 0
              ? 'Nothing scheduled'
              : dayEvents.length === 1
                ? '1 event'
                : `${dayEvents.length} events`}
          </span>
        </div>

        {allDay.length > 0 && (
          <div className="cal-allday">
            <span className="cal-gutter-label">All day</span>
            <div className="cal-allday-list">
              {allDay.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="cal-allday-ev"
                  {...mergedAttr(e)}
                  style={eventColors(e) as CSSProperties}
                  onClick={() => setOpenEvent(e)}
                >
                  {e.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      <DaySwipe onStep={(dir) => select(addDays(selected, dir))}>
        <div ref={gridRef} className="cal-grid" style={{ height: HOURS.length * HOUR }}>
          {HOURS.map((h) => (
            <div key={h} className="cal-hour" style={{ top: h * HOUR }} aria-hidden="true">
              <span>{hourLabel(h)}</span>
            </div>
          ))}
          <div className="cal-events">
            {timed.map((e) => {
              const slot = slots.get(e.id)
              return (
                <button
                  key={e.id}
                  type="button"
                  className="cal-ev"
                  data-short={e.end - e.start < 50}
                  data-narrow={(slot?.cols ?? 1) > 1}
                  {...mergedAttr(e)}
                  style={{ ...blockStyle(e, 0, 23, slot, 0, 3, 24), ...eventColors(e) } as CSSProperties}
                  onClick={() => setOpenEvent(e)}
                >
                  <span className="cal-ev-title">{e.title}</span>
                  <span className="cal-ev-meta">{[e.time, e.where].filter(Boolean).join(' · ')}</span>
                </button>
              )
            })}
            {nowAt !== null && <div className="cal-now" style={{ top: `${nowAt}%` }} aria-hidden="true" />}
          </div>
        </div>
      </DaySwipe>

      <div className="cal-foot">
        <SyncStatus sync={sync} />
        <a className="link" href="https://calendar.google.com" target="_blank" rel="noreferrer">
          Open in Google Calendar
        </a>
      </div>

      {openEvent && <EventSheet event={openEvent} events={events} onClose={() => setOpenEvent(null)} />}
    </div>
  )
}
