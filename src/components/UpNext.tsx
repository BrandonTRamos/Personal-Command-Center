import { memo, type CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { eventColors, mergedAttr } from '../lib/calendars'
import { addDays, toISODate } from '../lib/dates'
import { countdown, firstToStart, upNext, upNextMeta } from '../lib/daySummary'
import { eventsOn } from '../lib/dayView'
import { linkAttrs, meetingJoinLabel } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { clockLabel, hourLabel } from '../lib/timeline'

type Props = { events: CalendarEvent[]; now: Date; onOpen: (event: CalendarEvent) => void }

/** Always today, even while stepping through the schedule. Join remains separate from details. */
export const UpNext = memo(function UpNext({ events, now, onOpen }: Props) {
  const todayKey = toISODate(now)
  const next = upNext(events, todayKey, now)
  const joinUrl = next?.event.meetingUrl
  const joinLabel = joinUrl ? meetingJoinLabel(joinUrl) : ''
  const tomorrowFirst = next ? null : firstToStart(eventsOn(events, addDays(now, 1), now))

  return next ? (
    // The Join link is the card's sibling, not inside it: a link can't sit in a button.
    <div className="upnext-wrap">
      <button
        type="button"
        className="card upnext"
        data-has-join={joinUrl ? true : undefined}
        {...mergedAttr(next.event)}
        style={eventColors(next.event) as CSSProperties}
        onClick={() => onOpen(next.event)}
      >
        <span className="upnext-label">
          <span className="upnext-dot" aria-hidden="true" />
          {next.now ? `Now · ends ${countdown(next.minutes)}` : `Up next · ${countdown(next.minutes)}`}
        </span>
        <span className="upnext-title">{next.event.title}</span>
        <span className="upnext-meta">{upNextMeta(next.event)}</span>
        <MiniDay events={eventsOn(events, now, now)} now={now} />
      </button>
      {joinUrl && (
        <a
          className="upnext-join"
          {...linkAttrs(joinUrl, isAppleMobile())}
          aria-label={`${joinLabel}: ${next.event.title}`}
        >
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <rect x="2" y="5" width="14" height="14" rx="3" />
            <path d="m16 10 6-4v12l-6-4z" />
          </svg>
          {joinLabel}
        </a>
      )}
    </div>
  ) : (
    <div className="card upnext upnext-free">
      <span className="upnext-label">Up next</span>
      <span className="upnext-title">Nothing else on your calendar today</span>
      {tomorrowFirst && (
        <span className="upnext-meta">
          Tomorrow starts with {tomorrowFirst.title} at {clockLabel(tomorrowFirst.start)}
        </span>
      )}
    </div>
  )
})

/** A strip of the next few hours with today's events on it and a marker for now (from an hour ago, 7 hours wide). */
function MiniDay({ events, now }: { events: CalendarEvent[]; now: Date }) {
  const at = now.getHours() * 60 + now.getMinutes()
  const from = Math.max(0, Math.min(17 * 60, Math.floor(at / 60) * 60 - 60))
  const span = 7 * 60
  const pct = (m: number) => `${((m - from) / span) * 100}%`
  const hours = Array.from({ length: 8 }, (_, i) => from / 60 + i)
  return (
    <span className="mini-day" aria-hidden="true">
      <span className="mini-track">
        {events
          .filter((e) => !e.allDay && e.end > from && e.start < from + span)
          .map((e) => (
            <span
              key={e.id}
              className="mini-ev"
              {...mergedAttr(e)}
              style={
                {
                  left: pct(Math.max(e.start, from)),
                  width: `calc(${pct(Math.min(e.end, from + span))} - ${pct(Math.max(e.start, from))})`,
                  ...eventColors(e),
                } as CSSProperties
              }
            />
          ))}
        <span className="mini-now" style={{ left: pct(at) }} />
      </span>
      <span className="mini-hours">
        {hours.map((h, i) =>
          i % 2 === 1 ? (
            <span key={h} style={{ left: pct(h * 60) }}>
              {hourLabel(h % 24)}
            </span>
          ) : null,
        )}
      </span>
    </span>
  )
}
