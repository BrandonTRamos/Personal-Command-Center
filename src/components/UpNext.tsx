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
}

/** One line: the event on now or next, its countdown, and what follows. With nothing after it, its own details. */
export const UpNext = memo(function UpNext({ events, now, onOpen }: Props) {
  const today = toISODate(now)
  const next = upNext(events, today, now)

  if (!next) {
    const first = firstToStart(eventsOn(events, addDays(now, 1), now))
    return (
      <div className="upnext upnext-free">
        <span className="upnext-title">Nothing else today</span>
        {first && <Following name={first.title} when={`tomorrow, ${clockLabel(first.start)}`} />}
      </div>
    )
  }

  const { event } = next
  const following = startsAfter(events, event, today, now)
  const joinUrl = event.meetingUrl
  const joinLabel = joinUrl ? meetingJoinLabel(joinUrl) : ''
  const left = countdown(next.minutes)
  const details = upNextMeta(event)
  return (
    // The Join link is the line's sibling, not inside it: a link can't sit in a button.
    <div className="upnext-wrap">
      <button
        type="button"
        className="upnext"
        data-has-join={joinUrl ? true : undefined}
        {...mergedAttr(event)}
        style={eventColors(event) as CSSProperties}
        // The line alone doesn't say whether the event is on now, or when it starts.
        aria-label={[
          next.now ? `Now · ends ${left}` : `Up next · ${clockLabel(event.start)}, ${left}`,
          event.title,
          following ? `Then ${following.title}, ${clockLabel(following.start)}` : details,
        ].join('. ')}
        onClick={() => onOpen(event)}
      >
        <span className="upnext-dot" />
        <span className="upnext-event">
          <span className="upnext-title">{event.title}</span>
          <span className="upnext-left">{next.now ? `ends ${left}` : left}</span>
        </span>
        {following ? (
          <Following name={following.title} when={`at ${clockLabel(following.start)}`} />
        ) : (
          <Following name={details} />
        )}
      </button>
      {joinUrl && (
        <a className="upnext-join" {...linkAttrs(joinUrl, isAppleMobile())} aria-label={`${joinLabel}: ${event.title}`}>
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
  )
})

/** A long name is cut before its time. */
function Following({ name, when }: { name: string; when?: string }) {
  return (
    <span className="upnext-then">
      <span className="upnext-then-name">{name}</span>
      {when && <span>&nbsp;{when}</span>}
    </span>
  )
}
