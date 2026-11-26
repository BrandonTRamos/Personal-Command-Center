# 10: Service details on completed Occurrences

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Each completed Occurrence can hold Service details: who did it, what it cost, and notes on the visit. They are separate from the Job's own notes.

When Brandon marks a Job done from its job sheet he can fill them in. "Who did it" defaults to the Job's usual Vendor when the Job is Pro, and otherwise to Brandon himself. He can pick a Vendor, or type a name for a one-off hire without adding them to the list. The name is stored as text at the time, so removing a Vendor later never changes history.

On any completed Occurrence, at any time, he can open the entry from History or the Job's details and add or change the three fields. That includes a Job completed with a swipe on Today, and the initial last-done entries. Everything else on a completed Occurrence (its date, title, instructions) stays fixed. History and the Job's details show who did each visit and what it cost.

Rules: cost in dollars from 0 to 1,000,000 with up to two decimal places; visit notes up to 5000 characters. The next Occurrence never inherits Service details.

**Blocked by:** 08 (A Job's usual Vendor).

**Parallel:** Safe alongside 09.

**Status:** done

- [x] Completing a Job from its sheet can record who did it, the cost and visit notes in the same save as the completion
- [x] Who did it defaults to the usual Vendor for a Pro Job and to Brandon for a DIY Job, and accepts a typed name
- [x] A completed Occurrence's Service details can be added and changed later from History and from the Job's details; nothing else on the entry can be edited
- [x] Editing Service details never changes when the Job is next due, and never touches the open Occurrence
- [x] After the Vendor is removed, old entries still show its name
- [x] A negative cost, a cost over the limit, more than two decimal places and over-long notes are each refused with a plain message
- [x] The next Occurrence starts with no Service details
- [x] Undoing a completion still works, and the House browser check covers editing Service details on a history entry
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
