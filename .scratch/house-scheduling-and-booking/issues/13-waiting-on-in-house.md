# 13: Waiting on a Vendor, in House

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** A House Job can be marked as waiting on someone, using the app's existing Waiting on state: who it's waiting on and an optional follow-up day. The House job sheet (phone and desktop) shows the same waiting fields the task sheet uses. House rows and Job details show the waiting line ("Waiting on Lawn Doctor · 3 days").

A waiting House Job behaves like any waiting task: it leaves Today and Tasks, comes back on its follow-up day with the follow-up push, and stays visible in House throughout. Marking the Job Booked ends the Waiting on state. The next Occurrence starts open, not waiting.

**Blocked by:** 12 (Book a Vendor for a Job).

**Parallel:** Not alongside 12 (same job sheet).

**Status:** done

- [x] The House job sheet can put a Job into waiting, with who and a follow-up day, and back to open
- [x] House rows and Job details show who the Job is waiting on and for how long
- [x] A waiting House Job is off Today and Tasks until its follow-up day, then shows there tagged Follow up, and the follow-up push goes out
- [x] A waiting Job still appears in House's Upcoming view under its due date
- [x] Marking a waiting Job Booked clears the Waiting on state
- [x] After a waiting Job is completed, its next Occurrence is open
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
