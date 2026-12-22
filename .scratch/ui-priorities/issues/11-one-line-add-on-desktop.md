# 11: One-line add on desktop

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** On desktop Tasks, typing "Book dentist tomorrow 3pm #Health" and pressing Enter adds the task with its date, time and category. This replaces the Quick add form.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The line recognises today, tomorrow, weekday names, next plus a weekday, month and day, times, and `#category`, following the rules in the spec. Bare numbers are never times.
- [x] Recognised parts are highlighted as they're typed, and the result is shown before adding.
- [x] Backspace right after a recognised part, or clicking it, turns it back into plain text.
- [x] No date means today, following midnight as Quick add does now. A time without a date means today.
- [x] A line that is only recognised parts can't be added.
- [x] More options opens the Add task sheet with everything recognised filled in.
- [x] N focuses the line on Tasks and opens the Add task sheet elsewhere on desktop. It does nothing while typing, with a modifier key, or with a sheet open.
- [x] The Quick add form is gone. Added by becomes a menu beside search that shows when a filter is on.
- [x] The phone's Add task sheet is unchanged.
- [x] The parser is a pure function with unit tests for every form, several dates, a past month and day, a weekday named on that weekday, category matching, parts turned back to text, and titles that only look like dates.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
