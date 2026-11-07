import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { fromOutlook } from '../lib/events'
import { useEscape } from '../lib/useEscape'
import { EventDetails } from './EventDetails'
import { Linkify } from './Linkify'

type Props = {
  event: CalendarEvent
  onClose: () => void
}

/** Bottom sheet with an event's details, opened by tapping an event on mobile. */
export function EventSheet({ event, onClose }: Props) {
  useEscape(onClose)
  const color = CALENDAR_COLORS[event.calendar]
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={event.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <div className="detail-title" style={{ '--c': color } as CSSProperties}>
            <span className="detail-bar" />
            <span>
              <Linkify text={event.title} />
            </span>
          </div>
          <span className="tag">{event.calendar}</span>
        </div>
        <EventDetails event={event} showTitle={false} />
        {!fromOutlook(event) && (
          <a
            className="link sheet-link"
            href={event.link ?? 'https://calendar.google.com'}
            target="_blank"
            rel="noreferrer"
          >
            Open in Google Calendar
          </a>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
