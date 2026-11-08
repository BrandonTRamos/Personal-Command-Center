import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { eventColors, mergedAttr } from '../lib/calendars'
import { fromOutlook } from '../lib/events'
import { useSheet } from '../lib/useSheet'
import { EventDetails } from './EventDetails'
import { EventMerge } from './EventMerge'
import { Linkify } from './Linkify'

type Props = {
  event: CalendarEvent
  /** All events, for "Same as…" (merging it with a copy on another calendar). */
  events: CalendarEvent[]
  onClose: () => void
}

/** Bottom sheet with an event's details, opened by tapping an event on mobile. */
export function EventSheet({ event, events, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={event.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <div className="detail-title" {...mergedAttr(event)} style={eventColors(event) as CSSProperties}>
            <span className="detail-bar" />
            <span>
              <Linkify text={event.title} />
            </span>
          </div>
          <span className="tag">{(event.copies ?? [event]).map((c) => c.calendar).join(' + ')}</span>
        </div>
        <EventDetails event={event} showTitle={false} />
        <EventMerge event={event} events={events} onDone={onClose} />
        {(event.link || !fromOutlook(event)) && (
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
