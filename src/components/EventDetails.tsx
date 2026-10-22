import type { CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { CALENDAR_COLORS } from '../lib/calendars'
import { fromISODate, longDayTitle } from '../lib/dates'
import { ClockIcon, PinIcon } from './Icons'
import { Linkify } from './Linkify'

/** An event's details with links clickable: used by the mobile event sheet and the desktop details panel. */
export function EventDetails({ event, showTitle = true }: { event: CalendarEvent; showTitle?: boolean }) {
  const color = CALENDAR_COLORS[event.calendar]
  return (
    <>
      {showTitle && (
        <div className="detail-title" style={{ '--c': color } as CSSProperties}>
          <span className="detail-bar" />
          <span>
            <Linkify text={event.title} />
          </span>
        </div>
      )}
      <div className="detail-row">
        <ClockIcon size={16} />
        {longDayTitle(fromISODate(event.date))} · {event.time}
      </div>
      {event.where && (
        <div className="detail-row">
          <PinIcon size={16} />
          <span className="detail-text">
            <Linkify text={event.where} />
          </span>
        </div>
      )}
      <div className="detail-row">
        <span className="detail-dot" style={{ background: color }} />
        {event.calendar} calendar
      </div>
      {event.meetingUrl && (
        <a className="btn primary join-meeting" href={event.meetingUrl} target="_blank" rel="noopener noreferrer">
          Join meeting
        </a>
      )}
      {event.description && (
        <div className="event-description">
          <Linkify text={event.description} />
        </div>
      )}
    </>
  )
}
