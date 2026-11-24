# 05: A seasonal Job done before its Anchor day comes back in the same season

**What to build:** A seasonal Job comes due once per season. Completing its Occurrence, early or late, moved or not, schedules the next Occurrence for the following year's Anchor. Spec: `../spec.md`, item 5.

**How it shows up today (reproduced in a throwaway test):**
- Fall Job, Anchor Oct 1, due 2027-10-01. Booked for 2027-09-20 (so its due date becomes Sep 20) and completed that day. The next Occurrence is due 2027-10-01, eleven days later; it should be 2028-10-01.
- Spring Job whose Next due was edited to Mar 20, completed Mar 22: next is Apr 1 the same year.
- The same happens when an agent moves the due date earlier with `update_house`.
- An unmoved due date completed early correctly gives next year.

**Why:** The next Occurrence is "the first Anchor date after the due date or the completion day". Once the due date sits before this year's Anchor day, this year's Anchor is still ahead and gets picked.

**Decisions already made (see the spec):**
- A completed seasonal Occurrence belongs to the season whose Anchor date is nearest its due date. The next Occurrence is due on the first Anchor date after both that season's Anchor and the completion day.
- An Occurrence with no due date keeps today's behaviour.
- The rule lives where a Job's next Occurrence is worked out, so the app, the server function and the agent tools agree. Ordinary repeating tasks are not changed by this ticket.
- Per `docs/adr/0001-house-booking-reuses-due-date-and-waiting.md`, a Booked Occurrence's due date is the appointment; that stays.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket. Ticket 03 changes the shared next-occurrence logic beside this code; if both are in flight, expect a small merge conflict. Every ticket adds a CHANGELOG line; keep both lines.

**Status:** done

- [x] Tests reproduce the Booked-before-Anchor and edited-earlier cases first and fail before the fix
- [x] Booked before the Anchor day and completed on the appointment day: next Occurrence is next year's Anchor
- [x] Due date edited to before the Anchor day and completed, on time or a few days late: next year's Anchor
- [x] Unmoved and completed early: next year's Anchor (as today)
- [x] Postponed past the Anchor day and completed: next year's Anchor (the existing test keeps passing)
- [x] Postponed far past the Anchor day (Spring to Oct 2, Fall to the next June) and completed: the next Anchor still ahead, not a year later (a season's Anchor is the next one within 90 days ahead of the due date, else the latest one on or before it)
- [x] Booked for after the Anchor day and completed: next year's Anchor (as today)
- [x] Completed more than a year late: the next Anchor that hasn't passed, so the new Occurrence isn't overdue
- [x] Covered for both Spring and Fall; the Anchor and repeat rule on the next Occurrence are unchanged
- [x] The app's completion, the server's reconciliation and `house_action` complete all produce the same next due date and the same successor id
- [x] Recording Last done on a never-done Job, default Anchors and Postpone behave as before
- [x] `CHANGELOG.md` has a Fixed line; `AGENTS.md` (House) and `docs/house-mcp.md` are updated where they describe seasonal scheduling
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
