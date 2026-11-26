# 12: Book a Vendor for a Job: To book and Booked

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Brandon can follow a Job from "get someone in" to an appointment, as ADR 0001 sets out.

From any Job's details (DIY or Pro) he can:

- **Book a pro**: marks the open Occurrence To book, with a Booker (him or the agent) and a Vendor (defaulting to the usual Vendor). The due date doesn't change.
- **Mark booked**: records an appointment date (today or later) and time. The appointment becomes the Occurrence's due date and due time, so the Job isn't overdue while booked and shows on Today that day. No reminder is set. To book is not required first.
- **Clear booking**: removes the booking and the due time; the due date stays.

House rows and Job details show To book or Booked with the Vendor, the Booker and the appointment. Completing a Booked Occurrence ends the booking, the completion's "who did it" defaults to the booked Vendor, and the next Occurrence starts with no booking.

Because the due date is the appointment, any other change to a Booked Occurrence's due date or time clears the booking: Postpone and the job sheet's date warn first, and the "Next day" swipe and the Later button on a Booked House Job ask for confirmation first. Removing a Vendor clears it from a booking but leaves the booking state.

The booking also records who last changed it and when; a change made in the app clears the "who", so later tickets can tell an agent's booking from Brandon's. Archived Jobs can't be booked. Demo mode has one Job To book and one Booked.

**Blocked by:** 03 (Postpone a Job), 08 (A Job's usual Vendor) and 10 (Service details on completed Occurrences), since completing a Booked Job fills in who did it.

**Parallel:** Safe alongside 09 and 11.

**Status:** done

- [x] A DIY Job and a Pro Job can each be marked To book with a Booker and a Vendor
- [x] Marking Booked sets the due date and time to the appointment, with or without To book first; a past date or a missing time is refused
- [x] A Booked Job whose old due date has passed is not overdue, and shows on Today on the appointment day with its time
- [x] Clearing a booking removes the booking and the time and keeps the date
- [x] Postponing, or changing the date of, a Booked Job warns and then clears the booking; the Next day swipe and Later button ask first
- [x] Completing a Booked Job ends the booking, defaults who did it to the booked Vendor, and the next Occurrence has no booking
- [x] `postpone_house` on a Booked Job clears the booking and says so in its result
- [x] House rows and Job details show the booking state, Vendor, Booker and appointment; an archived Job offers no booking
- [x] Demo mode shows a To book Job and a Booked Job, and the House browser check covers marking To book then Booked
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
