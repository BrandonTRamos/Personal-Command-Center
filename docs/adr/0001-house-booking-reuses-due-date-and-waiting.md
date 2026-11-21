# A House booking reuses the due date and the Waiting on state

A booked House Job has no appointment field of its own: marking it Booked sets the open Occurrence's due date and due time to the appointment, and waiting for a Vendor to reply uses the ordinary Waiting on state with a follow-up date. The only booking states are To book and Booked. We chose this so Today, Tasks, the overdue rules and the follow-up reminder work for bookings without a second set of dates and states to keep in step.

## Considered Options

- **Separate appointment date beside the due date.** Rejected: a Job booked for after its due date would show as overdue while it is in hand, or every list would need to know which date counts.
- **A booking state of its own for waiting on a Vendor.** Rejected: it would duplicate Waiting on, which already records who and since when and reminds on the follow-up day.

## Consequences

- The date a Job was due before it was booked is not kept.
- Postponing a Booked Occurrence clears the booking, because the due date is the appointment.
- The app sends no reminder for an appointment. An agent adds a Google Calendar event for the bookings it makes; the app does not track that event.
