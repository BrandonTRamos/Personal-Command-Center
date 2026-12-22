import { memo, type CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { eventColors, mergedAttr } from '../lib/calendars'
import { addDays, toISODate } from '../lib/dates'
import { countdown, firstToStart, startsAfter, upNext, upNextMeta } from '../lib/daySummary'
import { eventsOn } from '../lib/dayView'
import { linkAttrs, meetingJoinLabel } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { clockLabel } from '../lib/timeline'

type Props = {
  events: CalendarEvent[]
  now: Date
  onOpen: (event: CalendarEvent) => void
  /** On the phone, the line under the title names what follows. With nothing after it, the event's own details. */
  compact?: boolean
}

export const UpNext = memo(function UpNext({ events, now, onOpen, compact }: Props) {
  const today = toISODate(now)
  const next = upNext(events, today, now)
  const following = compact && next ? startsAfter(events, next.event, today, now) : undefined
  const joinUrl = next?.event.meetingUrl
  const joinLabel = joinUrl ? meetingJoinLabel(joinUrl) : ''
  const tomorrowFirst = next ? null : firstToStart(eventsOn(events, addDays(now, 1), now))

  return next ? (
    // The Join link is the card's sibling, not inside it: a link can't sit in a button.
    <div className="upnext-wrap">
      <button
        type="button"
        className="card upnext"
        data-compact={compact || undefined}
        data-has-join={joinUrl ? true : undefined}
        {...mergedAttr(next.event)}
        style={eventColors(next.event) as CSSProperties}
        onClick={() => onOpen(next.event)}
      >
        <span className="upnext-label">
          <span className="upnext-dot" aria-hidden="true" />
          {next.now
            ? `Now · ends ${countdown(next.minutes)}`
            : `Up next · ${compact ? `${clockLabel(next.event.start)}, ` : ''}${countdown(next.minutes)}`}
        </span>
        <span className="upnext-title">{next.event.title}</span>
        {following ? (
          <span className="upnext-meta upnext-then">
            <span>Then {following.title}</span>, {clockLabel(following.start)}
          </span>
        ) : (
          <span className="upnext-meta">{upNextMeta(next.event)}</span>
        )}
      </button>
      {joinUrl && (
        <a
          className="upnext-join"
          {...linkAttrs(joinUrl, isAppleMobile())}
          aria-label={`${joinLabel}: ${next.event.title}`}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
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
