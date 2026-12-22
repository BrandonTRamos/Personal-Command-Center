import { useState, type CSSProperties } from 'react'
import type { CalendarEvent } from '../data/types'
import { eventColors } from '../lib/calendars'
import { fromISODate, weekdayShort } from '../lib/dates'
import { mergeChoices, sameRules, separateRules } from '../lib/mergeEvents'
import { listTime } from '../lib/timeline'
import { saveEventLinks } from '../lib/useEventLinks'

type Props = {
  event: CalendarEvent
  /** All events (only the days in `parts` are offered). */
  events: CalendarEvent[]
  /** The event on each day, when it's shown as one across several. */
  parts?: CalendarEvent[]
  /** After a choice is made (the shown event changes, so the sheet closes). */
  onDone?: () => void
}

/**
 * "Same as…" (merge this event with one on another calendar the app didn't match by itself) and, for a merged event,
 * "Not the same event" (keep its copies apart). Remembered for the whole repeating series.
 */
export function EventMerge({ event, events, parts, onDone }: Props) {
  const [picking, setPicking] = useState(false)
  const days = parts ?? [event]
  const candidates = mergeChoices(days, events)
  const severalDays = days.length > 1
  const merged = (event.copies?.length ?? 0) > 1
  if (!merged && candidates.length === 0) return null

  const merge = (other: CalendarEvent) => {
    void saveEventLinks(sameRules(days, other), `merge “${event.title}”`)
    setPicking(false)
    onDone?.()
  }
  const separate = () => {
    void saveEventLinks(separateRules(event), `separate “${event.title}”`)
    onDone?.()
  }

  if (picking) {
    return (
      <div className="merge-list" role="group" aria-label="Pick the same event on another calendar">
        <div className="detail-label">Same event as</div>
        {(severalDays ? candidates : candidates.slice(0, 8)).map((c) => (
          <button
            key={c.id}
            type="button"
            className="merge-pick"
            style={eventColors(c) as CSSProperties}
            onClick={() => merge(c)}
          >
            <span className="merge-pick-time">
              {severalDays && `${weekdayShort(fromISODate(c.date))} `}
              {listTime(c)}
            </span>
            <span className="merge-pick-title">{c.title}</span>
          </button>
        ))}
        <button type="button" className="btn merge-btn" onClick={() => setPicking(false)}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="merge-actions">
      {candidates.length > 0 && (
        <button type="button" className="btn merge-btn" onClick={() => setPicking(true)}>
          Same as…
        </button>
      )}
      {merged && (
        <button type="button" className="btn merge-btn" onClick={separate}>
          Not the same event
        </button>
      )}
    </div>
  )
}
