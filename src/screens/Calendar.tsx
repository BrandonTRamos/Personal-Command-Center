import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type TouchEvent } from 'react'
import { groupBy } from '../lib/lists'
import { DaySwipe } from '../components/DaySwipe'
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon } from '../components/Icons'

const EventSheet = lazy(() => import('../components/EventSheet').then((m) => ({ default: m.EventSheet })))
import { useNow } from '../lib/now'
import type { CalendarEvent, CalendarName } from '../data/types'
import { syncPillLabel, type SyncState } from '../lib/events'
import { CALENDAR_COLORS, CALENDAR_NAMES, eventColors, matchesCalendarFilter, mergedAttr, mergedLabel } from '../lib/calendars'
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
  /** Day to open on (`YYYY-MM-DD`), e.g. the day Today was showing; today when not given. */
  initialDay?: string
}

/** Height of one hour in the day view. */
const HOUR = 56
const HOURS = hoursBetween(0, 23)

/** Calendar filter remembered across tab switches for this session (resets to All on reload). */
let sessionCalendarFilter: CalendarName | null = null

/** Scroll `top` that places `minutes` since midnight `margin` px below the sticky header. */
function timelineScrollTop(
  screen: HTMLElement,
  grid: HTMLElement,
  head: HTMLElement | null,
  minutes: number,
  margin: number,
): number {
  // Client rectangles include CSS zoom. Scroll offsets and hour heights use layout pixels.
  const scale = screen.getBoundingClientRect().height / screen.clientHeight
  const gridTop = (grid.getBoundingClientRect().top - screen.getBoundingClientRect().top) / scale + screen.scrollTop
  const headHeight = head?.offsetHeight ?? 0
  return Math.max(0, gridTop + (minutes / 60) * HOUR - headHeight - margin)
}

/**
 * Day view, like Outlook's on the iPhone: the month, a week strip, the chosen day and its all-day events pinned at the
 * top, then an hour-by-hour timeline that opens near now (today) or the first event. Swipe the strip for another
 * week, or the timeline for the next or previous day. The Google Calendar link sits at the bottom.
 */
export function Calendar({ events, sync, initialDay }: Props) {
  const now = useNow()
  const [selected, setSelected] = useState(() => (initialDay ? fromISODate(initialDay) : startOfDay(now)))
  // Which way the week strip should slide in after a week change.
  const [slide, setSlide] = useState<'next' | 'prev' | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [openEvent, setOpenEvent] = useState<CalendarEvent | null>(null)
  const [calendarFilter, setCalendarFilterState] = useState<CalendarName | null>(sessionCalendarFilter)
  const setCalendarFilter = (next: CalendarName | null) => {
    sessionCalendarFilter = next
    setCalendarFilterState(next)
  }
  const syncControl = useSyncNow(sync)
  const screenRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const nowRef = useRef<HTMLDivElement>(null)
  const [nowDir, setNowDir] = useState<'up' | 'down' | null>(null)

  const todayKey = toISODate(now)
  const selectedKey = toISODate(selected)
  const isToday = selectedKey === todayKey
  const weekStart = startOfWeek(selected)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const byDate = useMemo(() => groupBy(events, e => e.date), [events])
  const { allTimedCount, dayEvents, allDay, timed, slots, gaps, total } = useMemo(() => {
    const rows = byDate.get(selectedKey) ?? []
    const dayEvents = rows.filter(e => matchesCalendarFilter(e, calendarFilter)).sort((a, b) => a.start - b.start)
    const allDay = dayEvents.filter(e => e.allDay)
    const timed = dayEvents.filter(e => !e.allDay)
    return {
      total: rows.length, allTimedCount: rows.filter(e => !e.allDay).length,
      dayEvents, allDay, timed, slots: layoutDay(timed), gaps: freeGaps(timed),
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
  // Bound to the unfiltered day's timed count so toggling a calendar filter never re-scrolls the timeline.
  const scrollKey = `${selectedKey}:${allTimedCount}`
  useLayoutEffect(() => {
    const screen = screenRef.current
    const grid = gridRef.current
    if (!screen || !grid) return
    screen.scrollTo({ top: timelineScrollTop(screen, grid, headRef.current, target.current, 12) })
  }, [scrollKey])

  // On Today, track whether the current-time line is scrolled above or below the visible timeline band so the
  // floating "Back to now" pill appears only when needed.
  useEffect(() => {
    if (!isToday || nowAt === null) return
    const screen = screenRef.current
    if (!screen) return

    const measure = () => {
      const nowEl = nowRef.current
      if (!nowEl) {
        setNowDir(null)
        return
      }
      const screenRect = screen.getBoundingClientRect()
      const scale = screenRect.height / screen.clientHeight
      // `.screen` sets `padding-bottom: calc(var(--tabbar-clear) + 24px)`.
      const paddingBottom = parseFloat(getComputedStyle(screen).paddingBottom) || 0
      const tabbarClear = Math.max(0, paddingBottom - 24)
      const visibleTop = headRef.current?.getBoundingClientRect().bottom ?? screenRect.top
      const visibleBottom = screenRect.bottom - tabbarClear * scale
      const nowY = nowEl.getBoundingClientRect().top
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
  }, [isToday, nowAt, scrollKey])

  const backToNow = () => {
    const screen = screenRef.current
    const grid = gridRef.current
    if (!screen || !grid) return
    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const behavior: ScrollBehavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth'
    screen.scrollTo({
      top: timelineScrollTop(screen, grid, headRef.current, nowMinutes, 60),
      behavior,
    })
  }

  return (
    <div ref={screenRef} className="screen cal-screen">
      <header ref={headRef} className="cal-head">
        <div className="cal-top">
          <div>
            <h1 className="title">Calendar</h1>
            <div className="cal-month">{monthLong(selected)} {selected.getFullYear()}</div>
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
                  <span className="day-dot" data-on={byDate.get(key)?.some(e => matchesCalendarFilter(e, calendarFilter)) ?? false} aria-hidden="true" />
                </button>
              )
            })}
          </div>

          <div className="cal-filters" role="group" aria-label="Filter by calendar">
            <button
              type="button"
              className="cal-filter"
              aria-pressed={calendarFilter === null}
              onClick={() => setCalendarFilter(null)}
            >
              {calendarFilter === null && total > 0 ? `All · ${total}` : 'All'}
            </button>
            {CALENDAR_NAMES.map((name) => {
              const active = calendarFilter === name
              return (
                <button
                  key={name}
                  type="button"
                  className="cal-filter"
                  aria-pressed={active}
                  onClick={() => setCalendarFilter(active ? null : name)}
                >
                  <span className="cal-filter-dot" style={{ background: CALENDAR_COLORS[name] }} aria-hidden="true" />
                  <span>{active ? `${name} · ${dayEvents.length}` : name}</span>
                </button>
              )
            })}
          </div>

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
              const slot = slots.get(e.id)
              const isShort = e.end - e.start < 50
              const isNarrow = (slot?.cols ?? 1) > 1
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

      {openEvent && <Suspense fallback={null}><EventSheet event={openEvent} events={events} onClose={() => setOpenEvent(null)} /></Suspense>}
    </div>
  )
}
