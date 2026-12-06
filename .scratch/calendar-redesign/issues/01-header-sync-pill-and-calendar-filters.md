# 01: Header sync pill and mobile calendar filter chips

**Spec:** `.scratch/calendar-redesign/spec.md` (sections 1 and 2, stories 1 to 7). Visual reference: `.scratch/calendar-redesign/mockup.png`.

**What to build:** Bring calendar sync status and calendar filtering into the phone Calendar screen's sticky header (`src/screens/Calendar.tsx`), matching the Light and Dark layouts in `.scratch/calendar-redesign/mockup.png`.

- **Header sync pill:** Replace the right-hand `"N events"` label in `.cal-day` with a compact tappable sync pill (`Synced 2m`, `Syncing…`, `Sync error`, `Waiting`, `Demo`) backed by a new pure `syncPillLabel` helper in `src/lib/events.ts`. Tapping it starts a manual sync through `useSyncNow`. Share the `useSyncNow` state with `.cal-foot`'s `SyncStatus` so pressing either reflects `"Syncing…"` in both places. Keep `.cal-top` (`December`, `Today`, week arrows, Search) untouched so `"September"` + `Today` + buttons still fit on a 375px phone.
- **Mobile calendar filter chips:** Add a single horizontally scrollable pill strip (`.cal-filters`) below `.cal-day` inside `.cal-head`, with `All` (showing `All · N` when active and `N > 0`) followed by each calendar in `CALENDAR_NAMES` with its `CALENDAR_COLORS` dot. Tapping a calendar isolates it (`Work · N`); tapping it again or tapping `All` clears the filter. Extract `matchesCalendarFilter` into `src/lib/calendars.ts` so merged events stay visible whenever any of their copies matches (same rule as `CalendarDesktop.tsx`).
- **Filtered state across the screen:** Week-strip `.day-dot` markers, the all-day row, and timed blocks all use the filtered event set. When a day has events overall but none matching the active filter, show a compact inline `"No <Calendar> events this day · Show all"` prompt that resets the filter to `All`. Tighten `.cal-head .day` height slightly (e.g. `58px`) to offset the filter strip's height.
- **Scope guardrails:** Keep the existing `TabBar` unchanged, keep filter state in memory for the session (resets to `All` on reload), and leave Today and Search unaffected.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `syncPillLabel` in `src/lib/events.ts` returns compact pill text, tone (`ok` / `error` / `idle`), and full accessible label for `syncing`, `failed`, `error`, `ok` (now / minutes / hours / days), `waiting`, and `demo`, with unit tests in `src/lib/events.test.ts`
- [x] `matchesCalendarFilter` in `src/lib/calendars.ts` handles `null` (`All`), single-calendar events, and merged events (`copies`), with unit tests in `src/lib/calendars.test.ts` (and optionally reused by `src/desktop/CalendarDesktop.tsx`)
- [x] `.cal-day` shows the day title on the left and the tappable sync pill on the right; tapping triggers `syncNow()`, disables while syncing, and stays in sync with `.cal-foot`'s `SyncStatus`
- [x] `.cal-top` fits `"September"` + `Today` + week arrows + Search cleanly with zero overlap at 375px width
- [x] `.cal-filters` (`role="group" aria-label="Filter by calendar"`) renders `All` + `CALENDAR_NAMES` chips with `aria-pressed` and calendar colour dots, scrolling horizontally without a visible scrollbar
- [x] Filtering updates week-strip dots, `.cal-allday`, and timed blocks; a day with events hidden by the filter shows `"No <Calendar> events this day"` with a working `Show all` button
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/calendar-redesign/mockup.png`
- [x] `AGENTS.md` (Calendar section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments
- 2026-12-05: Built in PR #90 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/90).
