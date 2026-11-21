# 11: Desktop Quick add keeps yesterday's date when the tab stays open overnight

**What to build:** On desktop, the Quick add form on Tasks starts on today's date each day. Left open overnight, it moves on to the new day by itself unless the user picked a date on purpose.

**How it shows up today:** Leave the desktop app on the Tasks tab overnight. The next morning, type a task into Quick add and add it without touching the date. It is created due yesterday and lands straight in Overdue.

**Why (found by reading the code):** The form's date is set to today once, when the Tasks tab opens, and nothing updates it afterwards. The phone's add-task sheet doesn't have this problem because it reads today's date each time it opens.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep. It shares the desktop Tasks screen with ticket 03, but a different part of it (the Quick add form, not the Completed list). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] With the date untouched, a task added after midnight is due on the new day
- [x] A date the user picked on purpose is kept
- [x] The repeat picker's suggestions follow the same date
- [x] The rule for "follow today or keep the picked date" is in a pure, tested function
- [x] The phone's add-task sheet is unchanged

## Comments

- 2026-11-20: Fixed in PR #38, merged to main. Every acceptance box above is ticked.
