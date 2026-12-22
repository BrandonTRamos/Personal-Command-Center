import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { EventSheet } from '../components/EventSheet'
import { CheckSquareIcon, ChevronLeftIcon, ChevronRightIcon } from '../components/Icons'
import type { CalendarEvent, CalendarName, Task } from '../data/types'
import { CALENDAR_COLORS, CALENDAR_NAMES, eventColors, mergedAttr } from '../lib/calendars'
import { addDays, fromISODate, fullDate, startOfWeek, toISODate, weekRange, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import {
  blockStyle,
  clockLabel,
  hourLabel,
  hoursBetween,
  nowPercent,
  weekColumns,
  WEEK_HOUR,
  WEEK_PAD,
  WEEK_TARGET,
} from '../lib/timeline'
import { layoutWeek, weekScrollTarget } from '../lib/weekLayout'
import { weekTasks } from '../lib/weekTasks'

type Props = {
  events: CalendarEvent[]
  tasks: Task[]
  /** Opens on the week holding this day (`YYYY-MM-DD`), this week when not given. */
  initialDay?: string
  /** Opens Today on a day (`YYYY-MM-DD`). */
  onOpenDay: (day: string) => void
}

export function CalendarDesktop({ events, tasks, initialDay, onOpenDay }: Props) {
  const now = useNow()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(initialDay ? fromISODate(initialDay) : now))
  const [picked, setPicked] = useState<{ event: CalendarEvent; parts?: CalendarEvent[] } | null>(null)
  const openedFrom = useRef<HTMLElement>(null)
  const [hidden, setHidden] = useState<ReadonlySet<CalendarName>>(new Set())

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart])
  const keys = useMemo(() => days.map(toISODate), [days])
  const todayKey = toISODate(now)
  const weekEvents = useMemo(
    () => events.filter((e) => keys.includes(e.date)).sort((a, b) => a.start - b.start),
    [events, keys],
  )
  // A merged event shows while any of its calendars is shown.
  const visible = useMemo(
    () => weekEvents.filter((e) => (e.copies ?? [e]).some((c) => !hidden.has(c.calendar))),
    [weekEvents, hidden],
  )
  // Hours and the opening place ignore the calendar switches, so the grid holds still when they change.
  const { blocks, hours: range } = useMemo(() => layoutWeek(keys, weekEvents), [keys, weekEvents])
  const [first, last] = range
  const { bars, blocks: visibleBlocks } = useMemo(() => layoutWeek(keys, visible), [keys, visible])
  const barRows = Math.max(0, ...bars.map((b) => b.lane + 1))
  const taskCounts = useMemo(() => weekTasks(tasks, keys, now), [tasks, keys, now])
  const columns = useMemo(() => weekColumns(keys, visibleBlocks), [keys, visibleBlocks])
  const tracks = columns.map(({ minimum }) => `minmax(${minimum}px, 1fr)`).join(' ')
  const hours = hoursBetween(first, last)
  const nowAt = nowPercent(now, first, last)

  const scrollRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const openedAt = useRef({ key: '', first: 0 })
  const openKey = `${keys[0]}:${weekEvents.length > 0}`
  // Checked on every render, but moves the grid only for a new week, its first events or a new first hour.
  useLayoutEffect(() => {
    const opened = openedAt.current
    if (opened.key === openKey && opened.first === first) return
    const hourHeight = bodyRef.current!.offsetHeight / hours.length
    if (opened.key !== openKey) {
      scrollRef.current!.scrollTop = (weekScrollTarget(blocks, keys, now) / 60 - first) * hourHeight
    } else {
      // An early event that syncs in later adds hours above: stay at the same time of day.
      scrollRef.current!.scrollTop += (opened.first - first) * hourHeight
    }
    openedAt.current = { key: openKey, first }
  })
  // Keeps an event focused with the keyboard clear of the pinned days and bars.
  useLayoutEffect(() => {
    scrollRef.current!.style.setProperty('--wk-top', `${headRef.current!.offsetHeight}px`)
  })

  const openEvent = (from: HTMLElement, event: CalendarEvent, parts?: CalendarEvent[]) => {
    openedFrom.current = from
    setPicked({ event, parts })
  }
  const closeEvent = () => {
    setPicked(null)
    openedFrom.current?.focus({ preventScroll: true })
  }

  const toggleCalendar = (name: CalendarName) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (!next.delete(name)) next.add(name)
      return next
    })

  const shiftWeek = (n: number) => setWeekStart(addDays(weekStart, n * 7))

  return (
    <div className="dt-content dt-calendar">
      <header className="dt-head">
        <h1 className="title">
          <span className="sr-only">Calendar, </span>
          {weekRange(weekStart)}
        </h1>
        <div className="dt-toolbar">
          <button type="button" className="pill" onClick={() => setWeekStart(startOfWeek(now))}>
            Today
          </button>
          <button type="button" className="icon-btn outline" aria-label="Previous week" onClick={() => shiftWeek(-1)}>
            <ChevronLeftIcon size={16} />
          </button>
          <button type="button" className="icon-btn outline" aria-label="Next week" onClick={() => shiftWeek(1)}>
            <ChevronRightIcon size={16} />
          </button>
        </div>
        <div className="wk-calendars" role="group" aria-label="Calendars">
          {CALENDAR_NAMES.map((name) => (
            <label key={name} className="check-row">
              <input
                type="checkbox"
                checked={!hidden.has(name)}
                style={{ accentColor: CALENDAR_COLORS[name] }}
                onChange={() => toggleCalendar(name)}
              />
              {name}
            </label>
          ))}
        </div>
      </header>

      <section className="card wk" aria-label="Week" style={{ '--week-days': tracks } as CSSProperties}>
        <div className="wk-scroll" ref={scrollRef}>
          <div className="wk-top" ref={headRef}>
            <div className="wk-grid wk-head">
              <span />
              {days.map((d, i) => (
                <div key={keys[i]} className="wk-dayhead" data-today={keys[i] === todayKey}>
                  <span className="wk-dow">{weekdayShort(d)}</span>
                  <span className="wk-num">{d.getDate()}</span>
                </div>
              ))}
            </div>
            {barRows > 0 && (
              <div className="wk-grid wk-allday">
                <span className="wk-row-label">All day</span>
                {keys.map((key, i) => (
                  <div
                    key={key}
                    className="wk-allday-col"
                    data-today={key === todayKey}
                    style={{ gridColumn: i + 2, gridRow: `1 / span ${barRows}` }}
                  />
                ))}
                {bars.map((bar) => (
                  <button
                    key={bar.parts[0].id}
                    type="button"
                    className="ad-pill"
                    aria-haspopup="dialog"
                    {...mergedAttr(bar.event)}
                    style={
                      {
                        ...eventColors(bar.event),
                        gridColumn: `${bar.from + 2} / span ${bar.days}`,
                        gridRow: bar.lane + 1,
                      } as CSSProperties
                    }
                    onClick={(click) => openEvent(click.currentTarget, bar.event, bar.parts)}
                  >
                    <span className="wk-bar-title">{bar.event.title}</span>
                    {bar.time ? (
                      <span className="wk-bar-time">{bar.time}</span>
                    ) : (
                      <span className="sr-only">
                        {fullDate(days[bar.from])}
                        {bar.days > 1 && ` to ${fullDate(days[bar.from + bar.days - 1])}`}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="wk-grid wk-tasks">
              <span className="wk-row-label">Tasks</span>
              {taskCounts.map(({ due, late }, i) => (
                <div key={keys[i]} className="wk-tasks-col" data-today={keys[i] === todayKey}>
                  {due + late > 0 && (
                    <button type="button" onClick={() => onOpenDay(keys[i])}>
                      <CheckSquareIcon size={15} />
                      <span>
                        {due > 0 && `${due} due`}
                        {due > 0 && late > 0 && ' · '}
                        {late > 0 && <strong>{late} late</strong>}
                        <span className="sr-only"> Show tasks for {fullDate(days[i])}</span>
                      </span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="wk-grid wk-body" ref={bodyRef} style={{ minHeight: hours.length * WEEK_HOUR }}>
            <div className="wk-lines" aria-hidden="true">
              {hours.map((h) => (
                <div key={h} className="wk-line" />
              ))}
            </div>
            <div className="wk-labels" aria-hidden="true">
              {hours.map((h, i) => (
                <span key={h} className="tl-label" style={{ top: `${(i / hours.length) * 100}%` }}>
                  {hourLabel(h)}
                </span>
              ))}
            </div>
            {columns.map(({ key, dayEvents, slots }, i) => (
              <div
                key={key}
                className="wk-col"
                role="group"
                aria-label={fullDate(days[i])}
                data-today={key === todayKey}
              >
                {dayEvents.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className="ev"
                    data-calendar={e.calendar}
                    data-narrow={(slots.get(e.id)?.cols ?? 1) > 1}
                    data-short={e.end - e.start < 90}
                    aria-haspopup="dialog"
                    {...mergedAttr(e)}
                    style={
                      {
                        ...blockStyle(e, first, last, slots.get(e.id), WEEK_PAD, WEEK_PAD, WEEK_TARGET),
                        ...eventColors(e),
                      } as CSSProperties
                    }
                    onClick={(click) => openEvent(click.currentTarget, e)}
                  >
                    <span className="ev-title">{e.title}</span>
                    <span className="ev-meta">{clockLabel(e.start)}</span>
                  </button>
                ))}
                {key === todayKey && nowAt !== null && <div className="tl-now" style={{ top: `${nowAt}%` }} />}
              </div>
            ))}
          </div>
        </div>
      </section>
      {picked && <EventSheet {...picked} events={events} onClose={closeEvent} />}
    </div>
  )
}
