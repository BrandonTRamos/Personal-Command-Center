import type { CalendarEvent } from '../data/types'
import { Sheet, CloseAction } from './Sheet'
import { EventDetails } from './EventDetails'

type Props = {
  event: CalendarEvent
  /** All events, for "Same as…" (merging it with a copy on another calendar). */
  events: CalendarEvent[]
  onClose: () => void
}

/** Bottom sheet with an event's details, opened by tapping an event on mobile. */
export function EventSheet({ event, events, onClose }: Props) {
  return (
    <Sheet label={event.title} onClose={onClose}>
      <EventDetails event={event} events={events} onClose={onClose} />
      <CloseAction onClose={onClose} />
    </Sheet>
  )
}
