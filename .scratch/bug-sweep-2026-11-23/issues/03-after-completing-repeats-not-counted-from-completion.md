# 03: "After completing" repeats aren't counted from completion

**What to build:** A task set to repeat "After completing" comes back one interval after the day it was completed, however the rule was made (preset, custom editor, typed, or an agent's `add_task`). Three months after Dec 13 is Mar 13. The label says what will happen ("Every 3 months after done"). Spec: `../spec.md`, item 3.

**How it shows up today (reproduced in a throwaway test):**
- "Every 3 months on the 23rd, after completing", completed Dec 13, comes back Dec 23.
- "Weekly on Mon, after completing", due Mon Nov 30 and completed Sat Nov 28, comes back Nov 30 again.
- "Monthly on the 23rd, after completing", completed Nov 20, comes back Nov 23.
- Only a rule typed as a plain interval ("every 3 months") counts from completion.

**Why:** The count-from-completion path only runs for rules with no day in them. Presets and the custom editor always put a day in the rule (the weekday, the day of the month, or the month and day), so those rules fall through to "the next date the rule lands on after the completion day".

**Decisions already made (see the spec):**
- In "After completing" mode a part of the rule that names just one day is ignored: one weekday on a weekly rule, one day of the month on a monthly rule (including the stored form for the 29th to 31st), one month and day on a yearly rule. Next due = completion day + interval, with months and years clamped to the month's length.
- A rule that describes a pattern (several weekdays, "last Friday", the last day, several days or months) keeps its meaning: the next matching date after the later of the completion day and the completed occurrence's own due date.
- The fix is in the shared next-occurrence logic. Stored rules are not rewritten and the picker stores what it stores today.
- The label in "After completing" mode leaves out the ignored day.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket. Ticket 05 works out a seasonal Job's next Occurrence beside this code; if both are in flight, expect a small merge conflict. Every ticket adds a CHANGELOG line; keep both lines.

**Status:** done

- [x] Tests reproduce the three cases above first and fail before the fix
- [x] Each preset and a custom-editor rule in "After completing" mode gives completion day + interval when completed early, on time and late
- [x] Monthly and yearly intervals clamp to the month's length (3 months after Aug 31 is Nov 30; a year after Feb 29 is Feb 28)
- [x] A pattern rule in "After completing" mode gives the next matching date and never the date just completed or an earlier one
- [x] An end date or a remaining count still ends the series
- [x] Skip and Delete of an open "After completing" occurrence follow the same rule, counted from the later of today and its due date so they always move it later (weekly Mon due Nov 30, Skip on Nov 23 → Dec 7)
- [x] Only daily, weekly, monthly and yearly rules count as a plain interval
- [x] Every existing "On a schedule" test passes unchanged
- [x] The server function that makes next occurrences gives the same date for a rule saved before the fix (one case through its series tests)
- [x] `add_task` with `repeat_from: done` follows the same rule
- [x] House Jobs on monthly, quarterly and yearly intervals give the same next due dates as before
- [x] The label reads "Every week after done" / "Every 3 months after done" for single-day rules; pattern and "On a schedule" labels are unchanged
- [x] Checked in a browser in demo mode: the repeat picker's preview shows the new label for a preset with After completing selected
- [x] `CHANGELOG.md` has a Fixed line that says a weekly "After completing" task now lands a week after the completion day rather than on the same weekday; `AGENTS.md` (Repeating tasks) is updated
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
