# 03: Free focus-gap indicators and floating Back to now pill

**Spec:** `.scratch/calendar-redesign/spec.md` (sections 4 and 5, stories 12 and 13). Visual reference: `.scratch/calendar-redesign/mockup.png`.

**What to build:** Make open focus time immediately readable on the phone Calendar timeline and add a one-tap return to the current time when scrolled away on Today (`src/screens/Calendar.tsx`).

- **Focus-gap helpers (`src/lib/timeline.ts`):** Add pure `freeGaps(events: CalendarEvent[], minMinutes = 60)` and `gapLabel(minutes: number)`:
  - Merge overlapping busy intervals `[Math.max(0, e.start), Math.min(1440, e.end)]` across the day's visible timed events (`!e.allDay`), sorted by `start`.
  - Emit a gap `{ start, end, minutes }` strictly between consecutive merged busy intervals whenever `end - start >= minMinutes`. Never emit gaps before the first event, after the last event, or on days with fewer than 2 timed events.
  - Format with `gapLabel`: `"Free · 1h"`, `"Free · 1h 55m"`, `"Free · 2h"`.
- **Focus-gap rendering:** Render each gap inside `.cal-events` as a quiet dashed box (`border: 1px dashed var(--border); border-radius: 8px; pointer-events: none; color: var(--text-muted)`), inset `4px` vertically between adjacent blocks, with `aria-hidden="true"`. Because gaps derive from the filtered timed events, toggling a calendar filter updates them automatically.
- **Floating `Back to now` pill:** On Today (`isToday && nowAt !== null`), observe whether `.cal-now` is currently visible between `.cal-head` and `--tabbar-clear`. When scrolled out of view, show a floating pill centered above `--tabbar-clear` (`↑ Back to now` when `now` is above, `↓ Back to now` when `now` is below; `background: var(--ink); color: var(--on-ink)`). Tapping scrolls smoothly back to `cal-now` with breathing room under `.cal-head`.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `freeGaps` and `gapLabel` in `src/lib/timeline.ts` are pure (no DOM imports) and unit-tested in `src/lib/timeline.test.ts`: empty / single event returns `[]`; gaps `< 60` min omitted; `>= 60` min included; overlapping events merged before computing gaps; back-to-back events emit no gap; `gapLabel` formats exact hours and hours + minutes cleanly
- [x] Focus-gap boxes render strictly between visible timed events with `4px` vertical inset, `pointer-events: none`, and `aria-hidden="true"`, updating live when the calendar filter changes
- [x] `↑ Back to now` / `↓ Back to now` appears only on Today when `.cal-now` scrolls out of view, hides when `.cal-now` is visible or on other days, sits cleanly above `--tabbar-clear`, and smoothly scrolls back to now on tap
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/calendar-redesign/mockup.png`
- [x] `AGENTS.md` (Calendar section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments
- 2026-12-05: Built in PR #90 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/90).
