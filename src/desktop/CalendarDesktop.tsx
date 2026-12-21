import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { EventDetails } from '../components/EventDetails'
import { ChevronLeftIcon, ChevronRightIcon } from '../components/Icons'
import type { CalendarEvent, CalendarName } from '../data/types'
import { CALENDAR_COLORS, CALENDAR_NAMES, eventColors, matchesCalendarFilter, mergedAttr } from '../lib/calendars'
import { addDays, monthLong, startOfWeek, toISODate, weekRange, weekdayShort } from '../lib/dates'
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

export function CalendarDesktop({ events }: { events: CalendarEvent[] }) {
  const now = useNow()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(now))
  const [picked, setPicked] = useState<string | null>(null)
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

  const minutesNow = now.getHours() * 60 + now.getMinutes()
  const fallback =
    visible.find((e) => e.date === todayKey && !e.allDay && e.start >= minutesNow) ??
    visible.find((e) => e.date === todayKey) ??
    visible[0]
  const selected = visible.find((e) => e.id === picked) ?? fallback

  const toggleCalendar = (name: CalendarName) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (!next.delete(name)) next.add(name)
      return next
    })

  const shiftWeek = (n: number) => {
    setWeekStart(addDays(weekStart, n * 7))
    setPicked(null)
  }

  return (
    <div className="dt-content dt-calendar">
      <header className="dt-head">
        <h1 className="title">Calendar</h1>
        <div className="eyebrow-date">
          {monthLong(weekStart)} {weekStart.getFullYear()}
        </div>
      </header>

      <div className="dt-split">
        <section className="card wk" aria-label="Week" style={{ '--week-days': tracks } as CSSProperties}>
          <div className="dt-toolbar">
            <h2>{weekRange(weekStart)}</h2>
            <button
              type="button"
              className="pill"
              onClick={() => {
                setWeekStart(startOfWeek(now))
                setPicked(null)
              }}
            >
              Today
            </button>
            <button type="button" className="icon-btn outline" aria-label="Previous week" onClick={() => shiftWeek(-1)}>
              <ChevronLeftIcon size={16} />
            </button>
            <button type="button" className="icon-btn outline" aria-label="Next week" onClick={() => shiftWeek(1)}>
              <ChevronRightIcon size={16} />
            </button>
          </div>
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
                  <span className="wk-allday-label">All day</span>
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
                      key={bar.ids[0]}
                      type="button"
                      className="ad-pill"
                      aria-pressed={selected !== undefined && bar.ids.includes(selected.id)}
                      {...mergedAttr(bar.event)}
                      style={
                        {
                          ...eventColors(bar.event),
                          gridColumn: `${bar.from + 2} / span ${bar.days}`,
                          gridRow: bar.lane + 1,
                        } as CSSProperties
                      }
                      onClick={() => setPicked(bar.event.id)}
                    >
                      <span className="wk-bar-title">{bar.event.title}</span>
                      {bar.time && <span className="wk-bar-time">{bar.time}</span>}
                    </button>
                  ))}
                </div>
              )}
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
              {columns.map(({ key, dayEvents, slots }) => (
                <div key={key} className="wk-col" data-today={key === todayKey}>
                  {dayEvents.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      className="ev"
                      data-calendar={e.calendar}
                      data-narrow={(slots.get(e.id)?.cols ?? 1) > 1}
                      data-short={e.end - e.start < 90}
                      aria-pressed={e.id === selected?.id}
                      {...mergedAttr(e)}
                      style={
                        {
                          ...blockStyle(e, first, last, slots.get(e.id), WEEK_PAD, WEEK_PAD, WEEK_TARGET),
                          ...eventColors(e),
                        } as CSSProperties
                      }
                      onClick={() => setPicked(e.id)}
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

        <aside className="stack-16">
          <section className="card side-card" aria-label="Event details">
            <div className="side-label">Event</div>
            {selected ? (
              <EventDetails event={selected} events={events} />
            ) : (
              <div className="muted-13">Nothing scheduled this week.</div>
            )}
          </section>

          <section className="card side-card" aria-label="Calendars">
            <div className="side-label">Calendars</div>
            {CALENDAR_NAMES.map((name) => {
              const count = weekEvents.filter((e) => matchesCalendarFilter(e, name)).length
              return (
                <label key={name} className="check-row">
                  <input
                    type="checkbox"
                    checked={!hidden.has(name)}
                    style={{ accentColor: CALENDAR_COLORS[name] }}
                    onChange={() => toggleCalendar(name)}
                  />
                  {name}
                  <span className="count">{count === 1 ? '1 event' : `${count} events`}</span>
                </label>
              )
            })}
          </section>
        </aside>
      </div>
    </div>
  )
}
