# 01: Holidays and contacts' birthdays act as one event

**What to build:** Each holiday, and each birthday from the older contacts Birthdays calendar, is its own event series. Search lists them separately, and a "Same as…" or "Not the same event" choice covers only the event it was made on and its yearly repeats. Spec: `../spec.md`, item 1.

**How it shows up today (reproduced in a throwaway test):** With Thanksgiving, Christmas Eve and Christmas Day on the calendar, searching "christmas" returns only one of them. Choosing "Same as…" between Christmas Eve and a family trip also merges Christmas Day into the trip; "Not the same event" on one holiday blocks every holiday from merging with that series.

**Why:** The series key of a displayed event cuts the id at the first `#`, to drop the per-day suffix the app adds to all-day and past-midnight events. Google's holiday and contacts calendar ids contain a `#` themselves, so every event on such a calendar ends up with the calendar's short name as its series key.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep. Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] A test reproduces it first: two different holidays on one holiday calendar get the same series key; it fails before the fix
- [x] Two holidays on a holiday calendar are different series, and so are two birthdays from the contacts Birthdays calendar
- [x] A per-day part of an all-day or past-midnight event still maps to its stored event's series, for ordinary, holiday and Outlook events
- [x] Google and Outlook repeating events still share one series across occurrences
- [x] Search returns one result per holiday, not one per holiday calendar
- [x] A "same" or "not the same" choice made on one holiday does not affect another holiday
- [x] A holiday keeps one series across years (keyed by its calendar and title, since Google gives each year's holiday its own id), so a choice on Christmas 2026 still applies to Christmas 2027; contacts' birthdays already do (yearly repeat)
- [x] Merge choices on ordinary events saved before the fix still apply
- [x] Choices saved under the cut-off calendar names are left in place and do nothing (no migration)
- [x] `CHANGELOG.md` has a Fixed line; `AGENTS.md` (Calendar, Search) is updated where it describes the series key
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
