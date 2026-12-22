import { FilterChips } from '../components/FilterChips'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type TouchEvent } from 'react'
import { groupBy } from '../lib/lists'
import { DaySwipe } from '../components/DaySwipe'
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon } from '../components/Icons'
import { useNow } from '../lib/now'
import type { CalendarEvent, CalendarName } from '../data/types'
import { syncPillLabel, type SyncState } from '../lib/events'
import {
  CALENDAR_COLORS,
  CALENDAR_NAMES,
  eventColors,
  matchesCalendarFilter,
  mergedAttr,
  mergedLabel,
} from '../lib/calendars'
import { linkAttrs } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { useSyncNow } from '../lib/useEvents'
import {
  addDays,
  fromISODate,
  longDayTitle,
  monthLong,
  startOfDay,
  startOfWeek,
  toISODate,
  weekdayLong,
  weekdayShort,
} from '../lib/dates'
import {
  blockStyle,
  clockLabel,
  freeGaps,
  gapLabel,
  gapStyle,
  hourLabel,
  hoursBetween,
  layoutDay,
  nowPercent,
  scrollTarget,
} from '../lib/timeline'
import { SearchButton } from '../components/SearchButton'

type Props = {
  events: CalendarEvent[]
  sync: SyncState
  initialDay?: string
  onOpenEvent: (event: CalendarEvent) => void
}

const HOUR = 56
const HOURS = hoursBetween(0, 23)
let sessionCalendarFilter: CalendarName | null = null

function timelineScrollTop(
  screen: HTMLElement,
  grid: HTMLElement,
  head: HTMLElement | null,
  minutes: number,
  margin: number,
): number {
  const scale = screen.getBoundingClientRect().height / screen.clientHeight
  const gridTop = (grid.getBoundingClientRect().top - screen.getBoundingClientRect().top) / scale + screen.scrollTop
  return Math.max(0, gridTop + (minutes / 60) * HOUR - (head?.offsetHeight ?? 0) - margin)
}

export function Calendar({ events, sync, initialDay, onOpenEvent: setOpenEvent }: Props) {
  const now = useNow()
  const [selected, setSelected] = useState(() => (initialDay ? fromISODate(initialDay) : startOfDay(now)))
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [calendarFilter, setCalendarFilterState] = useState<CalendarName | null>(sessionCalendarFilter)
  const setCalendarFilter = (next: CalendarName | null) => {
    sessionCalendarFilter = next
    setCalendarFilterState(next)
  }
  const syncControl = useSyncNow(sync)
  const screenRef = useRef<HTMLDivElement>(null),
    headRef = useRef<HTMLElement>(null),
    gridRef = useRef<HTMLDivElement>(null),
    nowRef = useRef<HTMLDivElement>(null)
  const [nowDir, setNowDir] = useState<'up' | 'down' | null>(null)

  const todayKey = toISODate(now),
    selectedKey = toISODate(selected),
    isToday = selectedKey === todayKey
  const weekStart = startOfWeek(selected),
    days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const byDate = useMemo(() => groupBy(events, (e) => e.date), [events])
  const { allTimedCount, dayEvents, allDay, timed, slots, gaps, total } = useMemo(() => {
    const rows = byDate.get(selectedKey) ?? []
    const filteredEvents = rows
      .filter((e) => matchesCalendarFilter(e, calendarFilter))
      .sort((a, b) => a.start - b.start)
    const allDayEvents = filteredEvents.filter((e) => e.allDay),
      timedEvents = filteredEvents.filter((e) => !e.allDay)
    return {
      total: rows.length,
      allTimedCount: rows.filter((e) => !e.allDay).length,
      dayEvents: filteredEvents,
      allDay: allDayEvents,
      timed: timedEvents,
      slots: layoutDay(timedEvents),
      gaps: freeGaps(timedEvents),
    }
  }, [byDate, selectedKey, calendarFilter])
  const hiddenByFilter = calendarFilter !== null && total > 0 && !dayEvents.length
  const nowAt = isToday ? nowPercent(now, 0, 23) : null
  const pill = syncPillLabel(sync, now, { syncing: syncControl.syncing, failed: syncControl.failed })

  const select = (day: Date) => {
    const next = startOfDay(day)
    if (toISODate(startOfWeek(next)) !== toISODate(weekStart)) setSlide(next > selected ? 'next' : 'prev')
    setNowDir(null)
    setSelected(next)
  }

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    touchStart.current = { x: t.clientX, y: t.clientY }
  }
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start) return
    const t = e.changedTouches[0],
      dx = t.clientX - start.x,
      dy = t.clientY - start.y
    if (Math.abs(dx) >= 40 && Math.abs(dx) >= Math.abs(dy) * 1.5) select(addDays(selected, dx < 0 ? 7 : -7))
  }

  const target = useRef(0)
  useLayoutEffect(() => {
    target.current = scrollTarget(timed, isToday, now)
  })
  // Bound to unfiltered timed count so toggling a calendar filter never re-scrolls the timeline.
  const scrollKey = `${selectedKey}:${allTimedCount}`
  useLayoutEffect(() => {
    if (screenRef.current && gridRef.current)
      screenRef.current.scrollTo({
        top: timelineScrollTop(screenRef.current, gridRef.current, headRef.current, target.current, 12),
      })
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- scrollKey limits automatic scrolling to a new day or timed event count so clock ticks leave manual scroll intact
  }, [scrollKey])

  useEffect(() => {
    if (!isToday || nowAt === null || !screenRef.current) return
    const screen = screenRef.current
    const measure = () => {
      const nowEl = nowRef.current
      if (!nowEl) return setNowDir(null)
      const screenRect = screen.getBoundingClientRect(),
        scale = screenRect.height / screen.clientHeight
      const tabbarClear = Math.max(0, (parseFloat(getComputedStyle(screen).paddingBottom) || 0) - 24)
      const visibleTop = headRef.current?.getBoundingClientRect().bottom ?? screenRect.top
      const visibleBottom = screenRect.bottom - tabbarClear * scale,
        nowY = nowEl.getBoundingClientRect().top
      const next: 'up' | 'down' | null = nowY < visibleTop ? 'up' : nowY > visibleBottom ? 'down' : null
      setNowDir((cur) => (cur === next ? cur : next))
    }
    const raf = requestAnimationFrame(measure)
    screen.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro) {
      ro.observe(screen)
      if (headRef.current) ro.observe(headRef.current)
    }
    return () => {
      cancelAnimationFrame(raf)
      screen.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- scrollKey changes when the timeline is rebuilt, so measure the now marker again even at the same minute
  }, [isToday, nowAt, scrollKey])

  const backToNow = () => {
    if (!screenRef.current || !gridRef.current) return
    const behavior: ScrollBehavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    screenRef.current.scrollTo({
      top: timelineScrollTop(
        screenRef.current,
        gridRef.current,
        headRef.current,
        now.getHours() * 60 + now.getMinutes(),
        60,
      ),
      behavior,
    })
  }

  return (
    <div ref={screenRef} className="screen cal-screen">
      <header ref={headRef} className="cal-head">
        <div className="cal-top">
          <div>
            <h1 className="title">Calendar</h1>
            <div className="cal-month">
              {monthLong(selected)} {selected.getFullYear()}
            </div>
          </div>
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

        <div className="cal-panel">
          <div className="cal-day">
            <h2>{longDayTitle(selected)}</h2>
            <button
              type="button"
              className="cal-sync-pill"
              data-tone={pill.tone}
              data-syncing={syncControl.syncing || undefined}
              disabled={syncControl.syncing}
              aria-label={pill.label}
              title={pill.label}
              onClick={() => void syncControl.syncNow()}
            >
              {syncControl.syncing ? (
                <RefreshIcon size={12} strokeWidth={2.4} />
              ) : pill.tone !== 'idle' ? (
                <span className="cal-sync-dot" aria-hidden="true" />
              ) : null}
              <span>{pill.text}</span>
            </button>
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
                  <span
                    className="day-dot"
                    data-on={byDate.get(key)?.some((e) => matchesCalendarFilter(e, calendarFilter)) ?? false}
                    aria-hidden="true"
                  />
                </button>
              )
            })}
          </div>

          <FilterChips
            label="Filter by calendar"
            onPick={(id) => setCalendarFilter(id === 'all' || id === calendarFilter ? null : id)}
            className="cal-filters"
            chips={[
              {
                id: 'all',
                label: calendarFilter === null && total > 0 ? `All · ${total}` : 'All',
                on: calendarFilter === null,
              },
              ...CALENDAR_NAMES.map((name) => {
                const on = calendarFilter === name
                return {
                  id: name,
                  label: (
                    <>
                      <span
                        className="cal-filter-dot"
                        style={{ background: CALENDAR_COLORS[name] }}
                        aria-hidden="true"
                      />
                      <span>{on ? `${name} · ${dayEvents.length}` : name}</span>
                    </>
                  ),
                  on,
                }
              }),
            ]}
          />

          {hiddenByFilter && (
            <div className="cal-filter-empty" role="status">
              <span>No {calendarFilter} events this day</span>
              <span aria-hidden="true">·</span>
              <button type="button" className="cal-filter-reset" onClick={() => setCalendarFilter(null)}>
                Show all
              </button>
            </div>
          )}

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
        </div>
      </header>

      <DaySwipe onStep={(dir) => select(addDays(selected, dir))}>
        <div ref={gridRef} className="cal-grid" style={{ height: HOURS.length * HOUR }}>
          {HOURS.map((h) => (
            <div key={h} className="cal-hour" style={{ top: h * HOUR }} aria-hidden="true">
              <span>{hourLabel(h)}</span>
            </div>
          ))}
          <div className="cal-events">
            {gaps.map((g) => (
              <div key={`${g.start}-${g.end}`} className="cal-gap" style={gapStyle(g)} aria-hidden="true">
                <span>{gapLabel(g.minutes)}</span>
              </div>
            ))}
            {timed.map((e) => {
              const slot = slots.get(e.id),
                isShort = e.end - e.start < 50,
                isNarrow = (slot?.cols ?? 1) > 1
              const showJoin = Boolean(e.meetingUrl) && !isShort && !isNarrow
              const badge = !showJoin && !isShort && !isNarrow ? mergedLabel(e) : null
              return (
                <div key={e.id} className="cal-ev-wrap" style={blockStyle(e, 0, 23, slot, 0, 3, 24)}>
                  <button
                    type="button"
                    className="cal-ev"
                    data-short={isShort}
                    data-narrow={isNarrow}
                    data-has-join={showJoin || undefined}
                    {...mergedAttr(e)}
                    style={eventColors(e) as CSSProperties}
                    onClick={() => setOpenEvent(e)}
                  >
                    {badge ? (
                      <span className="cal-ev-head">
                        <span className="cal-ev-title">{e.title}</span>
                        <span className="cal-ev-merged">{badge}</span>
                      </span>
                    ) : (
                      <span className="cal-ev-title">{e.title}</span>
                    )}
                    <span className="cal-ev-meta">{[e.time, e.where].filter(Boolean).join(' · ')}</span>
                  </button>
                  {showJoin && e.meetingUrl && (
                    <a
                      className="cal-ev-join"
                      {...linkAttrs(e.meetingUrl, isAppleMobile())}
                      aria-label={`Join ${e.title}`}
                    >
                      Join ↗
                    </a>
                  )}
                </div>
              )
            })}
            {nowAt !== null && (
              <div ref={nowRef} className="cal-now" style={{ top: `${nowAt}%` }} aria-hidden="true">
                <span>{clockLabel(now.getHours() * 60 + now.getMinutes())}</span>
              </div>
            )}
          </div>
        </div>
      </DaySwipe>

      <div className="cal-foot">
        <a className="link" href="https://calendar.google.com" target="_blank" rel="noreferrer">
          Open in Google Calendar
        </a>
      </div>
      {isToday && nowAt !== null && nowDir && (
        <button type="button" className="cal-now-pill" onClick={backToNow}>
          <span aria-hidden="true">{nowDir === 'up' ? '↑' : '↓'}</span>
          <span>Back to now</span>
        </button>
      )}
    </div>
  )
}
