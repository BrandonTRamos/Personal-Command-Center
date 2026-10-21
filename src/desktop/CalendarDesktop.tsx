import { useState, type CSSProperties } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, ClockIcon, PinIcon, PlusIcon } from '../components/Icons'
import type { CalendarEvent, CalendarName } from '../data/types'
import { CALENDAR_COLORS, CALENDAR_NAMES } from '../lib/calendars'
import { addDays, fromISODate, longDayTitle, startOfWeek, toISODate, weekRange, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import { blockStyle, clockLabel, hourLabel, hourRange, hoursBetween, layoutDay, nowPercent } from './timeline'

const ROW = 48

type Props = {
  events: CalendarEvent[]
}

export function CalendarDesktop({ events }: Props) {
  const now = useNow()
  const [weekStart, setWeekStart] = useState(() => startOfWeek(now))
  const [picked, setPicked] = useState<string | null>(null)
  const [hidden, setHidden] = useState<ReadonlySet<CalendarName>>(new Set())

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const keys = days.map(toISODate)
  const todayKey = toISODate(now)

  const weekEvents = events.filter((e) => keys.includes(e.date)).sort((a, b) => a.start - b.start)
  const visible = weekEvents.filter((e) => !hidden.has(e.calendar))
  const [first, last] = hourRange(
    weekEvents.filter((e) => !e.allDay),
    8,
    18,
  )
  const hours = hoursBetween(first, last)
  const nowAt = nowPercent(now, first, last)

  // Default to what's coming next today, else anything today, else the first event of the week.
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
    <div className="dt-content">
      <header className="dt-head">
        <div className="stack-6">
          <div className="eyebrow-date">{weekRange(weekStart)}</div>
          <h1 className="title">Calendar</h1>
        </div>
      </header>

      <div className="dt-split">
        <div className="dt-col">
          <div className="dt-toolbar end">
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
          <section className="card wk" aria-label="Week">
            <div className="wk-grid wk-head">
              <span />
              {days.map((d, i) => (
                <div key={keys[i]} className="wk-dayhead">
                  <span className="wk-dow">{weekdayShort(d)}</span>
                  <span className="wk-num" data-today={keys[i] === todayKey}>
                    {d.getDate()}
                  </span>
                </div>
              ))}
            </div>

            {visible.some((e) => e.allDay) && (
              <div className="wk-grid wk-allday">
                <span className="wk-allday-label">All day</span>
                {keys.map((key) => (
                  <div key={key} className="wk-allday-col">
                    {visible
                      .filter((e) => e.date === key && e.allDay)
                      .map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          className="ad-pill"
                          aria-pressed={e.id === selected?.id}
                          style={{ '--c': CALENDAR_COLORS[e.calendar] } as CSSProperties}
                          onClick={() => setPicked(e.id)}
                        >
                          {e.title}
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            )}

            <div className="wk-grid wk-body" style={{ minHeight: hours.length * ROW }}>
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
              {keys.map((key) => {
                const dayEvents = visible.filter((e) => e.date === key && !e.allDay)
                const slots = layoutDay(dayEvents)
                return (
                  <div key={key} className="wk-col" data-today={key === todayKey}>
                    {dayEvents.map((e) => {
                      const style = {
                        ...blockStyle(e, first, last, slots.get(e.id), 4, 4, 38),
                        '--c': CALENDAR_COLORS[e.calendar],
                      }
                      return (
                        <button
                          key={e.id}
                          type="button"
                          className="ev"
                          data-narrow={(slots.get(e.id)?.cols ?? 1) > 1}
                          aria-pressed={e.id === selected?.id}
                          style={style as CSSProperties}
                          onClick={() => setPicked(e.id)}
                        >
                          <span className="ev-title">{e.title}</span>
                          <span className="ev-meta">{clockLabel(e.start)}</span>
                        </button>
                      )
                    })}
                    {key === todayKey && nowAt !== null && <div className="tl-now" style={{ top: `${nowAt}%` }} />}
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        <aside className="stack-16">
          <div className="dt-toolbar">
            <button type="button" className="pill solid">
              <PlusIcon size={16} />
              New event
            </button>
          </div>
          <section className="card side-card" aria-label="Event details">
            <div className="side-label">Event</div>
            {selected ? (
              <>
                <div className="detail-title" style={{ '--c': CALENDAR_COLORS[selected.calendar] } as CSSProperties}>
                  <span className="detail-bar" />
                  {selected.title}
                </div>
                <div className="detail-row">
                  <ClockIcon size={16} />
                  {longDayTitle(fromISODate(selected.date))} · {selected.time}
                </div>
                {selected.where && (
                  <div className="detail-row">
                    <PinIcon size={16} />
                    {selected.where}
                  </div>
                )}
                <div className="detail-row">
                  <span className="detail-dot" style={{ background: CALENDAR_COLORS[selected.calendar] }} />
                  {selected.calendar} calendar
                </div>
                <div className="side-foot">
                  <a className="link" href={selected.link ?? 'https://calendar.google.com'} target="_blank" rel="noreferrer">
                    Open in Google Calendar
                  </a>
                </div>
              </>
            ) : (
              <div className="muted-13">Nothing scheduled this week.</div>
            )}
          </section>

          <section className="card side-card" aria-label="Calendars">
            <div className="side-label">Calendars</div>
            {CALENDAR_NAMES.map((name) => {
              const count = weekEvents.filter((e) => e.calendar === name).length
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
