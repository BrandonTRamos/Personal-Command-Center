# 06: Timed events that run past midnight are missing from the later days

**What to build:** A timed event that crosses midnight shows on every day it covers: from its start time to midnight on the first day, from midnight to its end on the last, and across the whole day in between. This holds everywhere events appear: Today's Schedule, Up next and the day strip, the phone Calendar, and the desktop week grid.

**How it shows up today:** A trip entered as Sunday 3 PM to Tuesday 11 AM shows on Sunday only ("3:00 PM – 12:00 AM"). Monday and Tuesday look free. A late event from 10 PM to 2 AM is not "now" after midnight, and the following morning's Up next ignores it.

**Why (confirmed by running the event mapping):** Stored events are turned into one calendar entry on the day they start, cut off at midnight. This was a deliberate simplification when it was written; this ticket replaces it. All-day events already spread across their days.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep (it touches how stored events become calendar days, not tasks, briefings or the server functions). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] Tests first: an overnight event (10 PM to 2 AM) and a three-day timed event; they fail before the fix
- [x] Each covered day gets its part of the event, with a time label that makes sense for that day
- [x] An event ending exactly at midnight does not add an empty entry on the next day
- [x] Event details, "Same as…" merge choices and automatic merging still treat the parts as one event and one series
- [x] Push reminders still go out once, before the real start
- [x] A bad record with an end far in the future can't flood the calendar (cap the span, as all-day events do)

## Comments

- 2026-11-20: Fixed in PR #42, merged to main. Every acceptance box above is ticked.
