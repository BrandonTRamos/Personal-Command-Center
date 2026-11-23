import { useState, type CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { CALENDAR_COLORS, eventColors, mergedAttr } from '../lib/calendars'
import { fromISODate, longDayTitle } from '../lib/dates'
import { spanLabel } from '../lib/events'
import { sameTitle } from '../lib/mergeEvents'
import { ClockIcon, PinIcon } from './Icons'
import { Linkify } from './Linkify'

/** An event's details with links clickable: used by the mobile event sheet and the desktop details panel. */
export function EventDetails({ event, showTitle = true }: { event: CalendarEvent; showTitle?: boolean }) {
  return (
    <>
      {showTitle && (
        <div className="detail-title" {...mergedAttr(event)} style={eventColors(event) as CSSProperties}>
          <span className="detail-bar" />
          <span>
            <Linkify text={event.title} />
          </span>
        </div>
      )}
      <div className="detail-row">
        <ClockIcon size={16} />
        {/* An event running past midnight shows its whole time, whichever day's part was opened. */}
        {event.span ? spanLabel(event.span) : `${longDayTitle(fromISODate(event.date))} · ${event.time}`}
      </div>
      {event.where && (
        <div className="detail-row">
          <PinIcon size={16} />
          <span className="detail-text">
            <Linkify text={event.where} />
          </span>
        </div>
      )}
      {(event.copies ?? [event]).map((c) => {
        // "Grandma's birthday" and Google's "Grandma’s birthday" are the same title.
        const otherTitle = sameTitle(c.title, event.title) ? null : c.title
        return (
          <div key={c.id} className="detail-row">
            <span className="detail-dot" style={{ background: CALENDAR_COLORS[c.calendar] }} />
            <span className="detail-text">
              {c.calendar} calendar
              {/* A merged event: say what each calendar calls it, when that differs from the title shown. */}
              {event.copies && (otherTitle || c.time !== event.time) && (
                <span className="copy-title">
                  {' · '}
                  {[otherTitle, c.time !== event.time && c.time].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
          </div>
        )
      })}
      {event.meetingUrl && (
        <a className="btn primary join-meeting" href={event.meetingUrl} target="_blank" rel="noopener noreferrer">
          Join meeting
        </a>
      )}
      {event.description?.trim() && <EventNotes key={event.id} text={event.description} />}
    </>
  )
}

function EventNotes({ text }: { text: string }) {
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed'>()

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  return (
    <div className="event-description">
      <div className="event-description-text">
        <Linkify text={text} />
      </div>
      <button type="button" className="btn copy-btn" onClick={() => void copy()}>
        {copyStatus === 'copied' ? 'Copied' : 'Copy'}
      </button>
      <span role="status" className={copyStatus === 'failed' ? 'event-copy-error' : 'sr-only'}>
        {copyStatus === 'failed' && 'Couldn’t copy. Select the notes to copy them.'}
        {copyStatus === 'copied' && 'Event notes copied.'}
      </span>
    </div>
  )
}
