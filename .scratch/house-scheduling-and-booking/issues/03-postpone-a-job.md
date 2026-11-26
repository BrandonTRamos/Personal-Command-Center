# 03: Postpone a Job

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Brandon can Postpone a Job from its job sheet (phone sheet and desktop panel): 1 week, 2 weeks, or Pick a date. It moves the open Occurrence's due date later without recording the Job as done. The Anchor and repeat rule are left alone, so the Occurrence after it is worked out as before.

Agents get a new `postpone_house` tool (its own key permission): a Job, plus either a number of days (1 to 365) or a date. The new date must be later than the current due date. A Job with no due date is refused, with a message to set a due date by editing the Job; an archived Job is refused too.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside 01, 02 and 04 (same small-conflict note as 01).

**Status:** done

- [x] From the job sheet, 1 week and 2 weeks move the due date by 7 and 14 days, and Pick a date moves it to the chosen later date
- [x] A postponed Job is not added to Service history and shows on Today and Tasks on its new date
- [x] Postponing a seasonal Job keeps its Anchor: after it is completed, the next Occurrence falls on the Anchor date
- [x] `postpone_house` accepts days or a date but not both and not neither; a date that isn't later than the current due date is refused
- [x] `postpone_house` refuses a Job with no due date and an archived Job, each with a message saying what to do
- [x] `postpone_house` is a new key permission: it is listed in Settings for new keys, and a key without it is refused
- [x] Postpone is offered only on a Job with an open, dated Occurrence
- [x] The House browser check covers Postpone in demo mode
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
