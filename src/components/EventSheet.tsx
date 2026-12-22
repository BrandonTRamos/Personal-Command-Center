import type { CalendarEvent } from '../data/types'
import { Sheet, CloseAction } from './Sheet'
import { EventDetails } from './EventDetails'

type Props = {
  event: CalendarEvent
  /** All events, for "Same as…" (merging it with a copy on another calendar). */
  events: CalendarEvent[]
  /** The event on each day, when it's shown as one bar across several. */
  parts?: CalendarEvent[]
  onClose: () => void
}

/** Sheet with an event's details, opened by choosing an event on either layout. */
export function EventSheet({ event, events, parts, onClose }: Props) {
  return (
    <Sheet label={event.title} onClose={onClose}>
      <EventDetails event={event} events={events} parts={parts} onClose={onClose} />
      <CloseAction onClose={onClose} />
    </Sheet>
  )
}
