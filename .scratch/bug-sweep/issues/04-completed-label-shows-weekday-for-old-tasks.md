# 04: Old completed tasks say "Completed Mon" with no date

**What to build:** On the phone's Completed tab, a task completed more than a week ago shows its date ("Completed Oct 5"), as the desktop Completed column already does. Recent ones keep "Completed today", "Completed yesterday" and the weekday.

**How it shows up today:** A task completed on Monday, October 5 still reads "Completed Mon" in mid November, so it looks like it was done this week.

**Why (confirmed by running the label):** The line under a completed task's title only ever uses the weekday, however long ago it was. The desktop label switches to the date after six days.

**Blocked by:** 03 (same Completed rows and task helpers; avoids two threads editing the same code).

**Parallel:** Safe alongside every ticket except 03. Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] Tests cover today, yesterday, within the last week, and older than a week
- [x] Older than a week shows the month and day, with the year when it isn't this year
- [x] Phone and desktop agree on where the weekday gives way to the date
- [x] Open and waiting tasks' lines are unchanged

## Comments

- 2026-11-20: Fixed in PR #45, merged to main. Every acceptance box above is ticked.
