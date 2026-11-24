# 07: The desktop stopwatch puts a Booked Job into Waiting

**What to build:** A Booked Job can't be moved to Waiting from anywhere. The desktop row doesn't offer it, and setting or clearing Waiting on a Job's row goes through the same checks as the job details, wherever it's started. Spec: `../spec.md`, item 7.

**How it shows up today:** On desktop Tasks, click the stopwatch on a Booked Job's row and choose Move to Waiting. The Job is now both Booked and Waiting: it leaves Upcoming and doesn't show on Today on its appointment day, while its details say "Booked, so it isn't waiting on anyone".

**Why (found by reading the code; that a Booked-and-Waiting Job is left off Today was reproduced in a test):** Completing and deleting a Job's row are sent to the House actions, which apply the House rules. Setting Waiting isn't: it writes the waiting fields straight to the row for any task, so the "Clear the booking first" refusal, the archived and retry refusals and the version check are all skipped.

**Decisions already made (see the spec):**
- Setting or clearing Waiting on a row that is a Job's Occurrence goes through the House waiting action (the desktop row stopwatch and the Waiting tab's swipe back to open). Ordinary tasks keep the current direct write.
- The desktop stopwatch is not offered on a Booked Job. Whether a row may be moved to Waiting is one small rule beside the existing waiting and booking rules.
- A refusal shows the House action's existing red message.
- Per `docs/adr/0001-house-booking-reuses-due-date-and-waiting.md`, Booked ends Waiting; this ticket only stops the two being set together.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep. Every ticket adds a CHANGELOG line; keep both lines.

**Status:** done

- [x] A test for the "may this row be moved to Waiting" rule is written first: a Booked Job's open Occurrence may not; an ordinary task and a non-Booked Job may
- [x] The desktop row shows no stopwatch on a Booked Job
- [x] Moving a non-Booked Job to Waiting from a desktop row works and is written through the House waiting action (version-checked)
- [x] An archived Job and one waiting on a retry are refused from the desktop row with the existing red message
- [x] Swiping a waiting Job back to open on the phone's Waiting tab goes through the same action
- [x] The stopwatch and the Waiting tab behave as today for ordinary tasks
- [x] A Booked Job shows on Today on its appointment day with its time
- [x] The House browser check has a step: on desktop, a Booked Job's row has no stopwatch and a non-Booked Job's row still moves to Waiting
- [x] `CHANGELOG.md` has a Fixed line; `AGENTS.md` (Tasks: Waiting on; House: Waiting on) is updated
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
