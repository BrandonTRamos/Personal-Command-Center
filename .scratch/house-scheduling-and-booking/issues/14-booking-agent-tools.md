# 14: Agent tools for booking

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Agents take part in booking through a new `book_house` tool (its own key permission), acting on a Job's open Occurrence:

- `to_book`: sets the Booker and Vendor, with an optional waiting-on name and follow-up day.
- `booked`: sets the appointment date and time, with an optional Vendor and Booker.
- `clear`: removes the booking.

A Booker left out defaults to the agent. Every `book_house` change records the agent's name and the time as who last changed the booking.

`get_house` returns each Job's booking (state, Booker, Vendor, appointment) and its Waiting on details (who, since when, follow-up day), so the agent can find the Jobs that are its to book. Same rules as the app.

**Blocked by:** 12 (Book a Vendor for a Job) and 13 (Waiting on a Vendor, in House).

**Parallel:** Safe alongside 11.

**Status:** done

- [x] `book_house` marks a Job To book, Booked and cleared, and each shows in the app at once
- [x] `booked` without a date or time, with a past date, on an archived Job, or with an unknown Vendor is refused with a clear message
- [x] `to_book` with a waiting-on name puts the Job into waiting with the follow-up day; a follow-up day without a name is refused
- [x] A change through `book_house` records the agent as who last changed the booking; a later change in the app clears that
- [x] `get_house` shows the booking and Waiting on details for every Job, for an existing key without replacement
- [x] `book_house` is a new key permission: listed in Settings for new keys, refused for a key without it
- [x] The tool description says to mark To book only after Brandon has said yes
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
