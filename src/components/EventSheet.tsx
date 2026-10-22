import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { fromISODate, longDayTitle } from '../lib/dates'
import { ClockIcon, PinIcon } from './Icons'

type Props = {
  event: CalendarEvent
  onClose: () => void
}

/** Bottom sheet with an event's details, opened by tapping an event on mobile. */
export function EventSheet({ event, onClose }: Props) {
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
            {event.title}
          </div>
          <span className="tag">{event.calendar}</span>
        </div>
        <div className="detail-row">
          <ClockIcon size={16} />
          {longDayTitle(fromISODate(event.date))} · {event.time}
        </div>
        {event.where && (
          <div className="detail-row">
            <PinIcon size={16} />
            {event.where}
          </div>
        )}
        <div className="detail-row">
          <span className="detail-dot" style={{ background: color }} />
          {event.calendar} calendar
        </div>
        <a className="link sheet-link" href={event.link ?? 'https://calendar.google.com'} target="_blank" rel="noreferrer">
          Open in Google Calendar
        </a>
        <div className="sheet-actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
