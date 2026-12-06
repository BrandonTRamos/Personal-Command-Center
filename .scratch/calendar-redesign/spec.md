# Phone Calendar screen improvements

**Status:** done (issues 01–03 built in PR #90)

## Visual Reference

![Calendar redesign mockup (Light and Dark themes)](./mockup.png)

> Note: The mockup shows the phone Calendar screen (`src/screens/Calendar.tsx`) in both Light and Dark themes. The bottom floating `TabBar` is unchanged and out of scope for this spec.

## Problem Statement

The phone Calendar screen (`src/screens/Calendar.tsx`) works well as an Outlook-style day timeline, but five small daily frictions slow it down compared to the desktop week view (`src/desktop/CalendarDesktop.tsx`) and modern iOS calendars:

1. **Sync status is buried below 11 PM.** `SyncStatus` lives in `.cal-foot` at the bottom of a 1,344px 24-hour grid. Brandon cannot tell whether Google/Outlook synced recently or trigger a refresh without scrolling to midnight.
2. **No calendar filters on the phone.** Desktop lets Brandon toggle Work, Family, Personal, Birthdays, and Holidays; phone piles every calendar together with no way to focus on one (for example, Work-only during the day or Family-only on the weekend).
3. **Joining a call takes an extra tap.** Events with a `meetingUrl` hide their Join link inside `EventSheet`, even when the event block is tall enough to offer a direct one-tap `Join` link.
4. **Merged events and open focus blocks are hard to read at a glance.** Merged events only show a 3px split left border (easy to miss in peripheral vision), and free gaps between meetings require mental subtraction across hour lines.
5. **Scrolling away from now on Today has no quick return.** Checking an evening or early-morning block on Today requires manually scrolling back to the current-time line (`cal-now`).

## Solution

Tighten and enrich the phone Calendar screen in place without changing its underlying data model, backend, or desktop week view:

- **Header sync pill:** Replace the right-hand `"N events"` text in `.cal-day` with a compact tappable sync pill (`Synced 2m`, `Syncing…`, `Sync error`, `Demo`). Tapping it starts a manual sync through `useSyncNow`; the full `SyncStatus` and `Open in Google Calendar` link remain in `.cal-foot`.
- **Mobile calendar filter chips:** Add a single horizontal scrollable chip strip (`All · N`, plus each calendar with its dot from `CALENDAR_COLORS`) in `.cal-head`. Filtering updates the week-strip event dots, the all-day row, the timed blocks, and the focus gaps.
- **Inline `Join` link and merged-calendar badge on event blocks:** Timed blocks with enough room show a direct `Join ↗` link when `event.meetingUrl` is set, and a compact merged badge (e.g. `Work + Family`) when `event.copies` spans multiple calendars.
- **Free focus-gap indicators:** Quiet dashed boxes (`Free · 1h 55m`) fill empty stretches of `>= 60` minutes between consecutive visible timed events on the selected day.
- **Floating `Back to now` pill:** When viewing Today and `cal-now` is scrolled out of view, a small pill pinned above `--tabbar-clear` scrolls smoothly back to `scrollTarget` / now.

## User Stories

### Header & Sync

1. As Brandon, I want to see at a glance in the Calendar header whether Google and Outlook synced recently (or if sync is failing), so that I don't have to scroll past 11 PM to check.
2. As Brandon, I want to tap the sync pill in the header to trigger a refresh right away, so that a brand-new invite appears without scrolling to the bottom.
3. As Brandon, I want the header's top row (`December`, `Today`, week arrows, Search) to fit cleanly on a 375px phone without colliding, even in `"September"` or another year (`"Sep 2027"`).

### Calendar Filters

4. As Brandon, I want to filter the phone Calendar to one calendar (e.g. Work, Family, Personal) or return to All in one tap, so that I can cut out noise when scanning my day.
5. As Brandon, I want a merged event to stay visible whenever any of its calendars is active, matching how desktop Calendar filtering works.
6. As Brandon, I want the week strip's event dots and the `All` chip's count to reflect the active filter, so that I can see which days have matching events.
7. As Brandon, I want my calendar filter choice remembered for the current session while I switch days or weeks (and easy to reset via `All`), without altering Today or Search.

### Timeline, Badges & Focus Gaps

8. As Brandon, I want a direct `Join ↗` button on a meeting block that has a `meetingUrl`, so that I can jump into Meet/Zoom/Teams in one tap instead of opening the event sheet first.
9. As Brandon, I want tapping anywhere else on the event block to still open `EventSheet`, and tapping `Join ↗` not to open `EventSheet`.
10. As Brandon, I want merged events to show a subtle pill naming their calendars (e.g. `Work + Family`) alongside the split colour edge, so that I immediately recognize shared events.
11. As Brandon, I want `Join ↗` and the merged badge automatically hidden on short (`< 50 min`) or narrow (side-by-side overlapping) blocks, so that event titles never get crushed.
12. As Brandon, I want open gaps of at least 60 minutes between visible timed events labelled (`Free · 1h 55m`), so that I can spot real focus blocks without subtracting timestamps.

### Return to Now

13. As Brandon, when I'm viewing Today and scroll far up or down the timeline, I want a floating `↑ Back to now` (or `↓ Back to now`) pill above the tab bar so one tap brings me back to the current time.

## Implementation Decisions

### 1. Header layout (`.cal-head` in `src/screens/Calendar.tsx` and `src/index.css`)

Keep `.cal-head` sticky and frosted (`var(--bar-bg)`, `backdrop-filter: saturate(180%) blur(20px)`), organized into four tight rows (plus `.cal-allday` when present):

1. **`.cal-top` (unchanged structure):** Month (`December` / `Sep 2027`) on the left; optional `Today` pill (when `!isToday`), previous/next week arrows, and `<SearchButton />` on the right. Keeping the sync pill out of `.cal-top` preserves the existing 375px fit budget.
2. **`.week-strip` (unchanged gesture & layout):** 7 days, swipeable for previous/next week; `.day-dot` uses the filtered event set so dots match the active calendar filter. Slightly tighter vertical height (`height: 58px` instead of `64px`) to offset the filter strip's height.
3. **`.cal-day` (day title + sync pill):** Left side shows the selected day (`longDayTitle(selected)`, e.g. `Friday, December 5` — or short month if needed so it never wraps). Right side renders `<CalendarSyncPill sync={sync} />` instead of the redundant event count.
4. **`.cal-filters` (new):** Single-line horizontally scrollable pill strip (`overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch`), containing:
   - **`All`** chip first (`All · N` when `All` is selected and `N > 0`, else `All`).
   - One chip per calendar in `CALENDAR_NAMES` (`Work`, `Family`, `Personal`, `Birthdays`, `Holidays`) that either has at least one event in the loaded set or is currently selected — or all five in `CALENDAR_NAMES` order with `Work`, `Family`, `Personal` first so the common three always fit without scrolling on 375px. Each chip shows a 6px dot in `CALENDAR_COLORS[name]`.
   - **Selection model (single-pick toggle for phone speed):** Default is `null` (`All`). Tapping a calendar chip selects that calendar (`selectedCalendar = name`, showing `Work · N` where `N` is that day's matching event count); tapping the active calendar chip again or tapping `All` returns to `All`. Use `aria-pressed` on each chip inside `role="group" aria-label="Filter by calendar"`.
   - **Merged-event matching:** Reuse the same predicate as desktop (`(e.copies ?? [e]).some((c) => c.calendar === active)`), extracted into a shared pure helper `matchesCalendarFilter(event, filter)` in `src/lib/calendars.ts` so desktop and phone stay aligned.
   - **Empty filtered state:** When a day has events overall, but 0 matching the active calendar filter, show a compact inline note below `.cal-filters` (or at the top of the timeline) like `"No Work events this day · Show all"` with a button that resets the filter to `All`.
5. **`.cal-allday`:** Shown only when `allDay.length > 0` after filtering.

### 2. Header Sync Pill (`syncPillLabel` in `src/lib/events.ts`)

Add a pure helper `syncPillLabel(sync: SyncState, now: Date, press: { syncing: boolean; failed: boolean })` returning `{ text: string; tone: 'ok' | 'error' | 'idle'; label: string }` (where `label` is the full accessible `aria-label` / `title` from `syncNowLabel`):

| State | Pill `text` | `tone` | Visual treatment |
| --- | --- | --- | --- |
| `press.syncing` | `Syncing…` | `idle` | Neutral chip (`var(--chip)`), spinning refresh icon |
| `press.failed` | `Sync failed` | `error` | `var(--danger-bg)` / `var(--danger)` |
| `sync.kind === 'error'` | `Sync error` | `error` | `var(--danger-bg)` / `var(--danger)` |
| `sync.kind === 'ok'` | `Synced <shortAgo>` (e.g. `Synced now`, `Synced 2m`, `Synced 3h`, `Synced 2d`) | `ok` | Tinted `var(--ok)` surface + green dot |
| `sync.kind === 'waiting'` | `Waiting` | `idle` | Neutral chip |
| `sync.kind === 'demo'` | `Demo` | `idle` | Neutral chip |

- Clicking the pill calls `syncNow()` from `useSyncNow(sync)` (disabled while `syncing`).
- Lift `useSyncNow(sync)` once in `Calendar.tsx` (or share state) if both the header pill and bottom `SyncStatus` are rendered, or pass the hook result to `SyncStatus` so pressing either reflects `"Syncing…"` in both places.
- Keep `.cal-foot` at the bottom with the full `SyncStatus` text (including error details and which source failed) and `"Open in Google Calendar"`.

### 3. Event block enhancements (`src/screens/Calendar.tsx`, `src/lib/calendars.ts`)

Currently each timed block in `.cal-events` is a `<button className="cal-ev">`. Because HTML forbids interactive `<a>` inside `<button>`:

- Change `.cal-ev` to a `<div className="cal-ev">` (or wrap the block as a positioned container `.cal-ev-wrap` containing the full-bleed `<button className="cal-ev">` and an overlaid/sibling `<a className="cal-ev-join">` positioned at top-right). **Preferred for accessibility and keyboard nav:** use a positioned wrapper `<div className="cal-ev-wrap">` holding:
  1. `<button type="button" className="cal-ev" ...>` (full size of the slot, opens `EventSheet`)
  2. Optional `<a className="cal-ev-join" {...linkAttrs(e.meetingUrl, isAppleMobile())} aria-label={`Join ${e.title}`}>Join ↗</a>` as a sibling overlaid in the top-right corner (`position: absolute; top: 5px; right: 6px; z-index: 2`), with right padding added to `.cal-ev-title` when `data-has-join="true"` so the title truncates cleanly before the pill.
- **When to show `Join ↗`:**
  - `Boolean(e.meetingUrl)` AND `!isShort` (`e.end - e.start >= 50`) AND `!isNarrow` (`(slot?.cols ?? 1) === 1`).
  - Uses `linkAttrs(e.meetingUrl, isAppleMobile())` from `src/lib/links.ts` so web and iPhone handle external links consistently.
  - Minimum tap target: use CSS `::after` hit-area expansion (`inset: -6px`) so the visible pill stays compact (`~20px` tall) while remaining easy to tap on iPhone.
- **When to show the merged-calendar badge (`mergedLabel` in `src/lib/calendars.ts`):**
  - Only when `e.copies && e.copies.length > 1`, `!isShort`, `!isNarrow`, AND no `Join ↗` button is shown on that block (when both exist, `Join ↗` wins the top-right slot because it is actionable; the split left border still indicates merge, and `EventSheet` lists all copies).
  - Pure helper `mergedLabel(e)`: deduplicates `copies.map((c) => c.calendar)` in priority order and joins with ` + ` (e.g. `Work + Family`; if 3+, `Work + 2`).

### 4. Free focus-gap indicators (`freeGaps` in `src/lib/timeline.ts`)

Add a pure, tested helper `freeGaps(events: CalendarEvent[], minMinutes = 60): FreeGap[]` in `src/lib/timeline.ts`:

- Input: the day's visible **timed** events (`!e.allDay`), excluding `carriedOver(e)` blocks that only pad midnight-to-end unless they overlap into the day — actually better: merge all overlapping busy intervals `[Math.max(0, e.start), Math.min(1440, e.end)]` of the day's visible timed events sorted by `start`.
- A gap is emitted **strictly between** consecutive merged busy intervals `[prevEnd, nextStart]` whenever `nextStart - prevEnd >= minMinutes` (default `60` minutes).
  - Never emit gaps before the first event of the day or after the last event of the day (avoids giant noisy `"Free · 9h"` boxes at 2 AM or 10 PM).
  - Never emit gaps when the day has fewer than 2 timed events.
- Label helper `gapLabel(minutes: number)`: `"Free · 1h"`, `"Free · 1h 55m"`, `"Free · 2h 30m"` (`Math.floor(m / 60)` hours + remainder minutes when non-zero).
- Positioning: inset `4px` vertically from `prevEnd` and `nextStart` so the dashed box breathes cleanly between adjacent event blocks (`border: 1px dashed var(--border); border-radius: 8px; pointer-events: none; color: var(--text-muted)`). Rendered with `aria-hidden="true"` so screen readers stepping through events aren't cluttered.
- Respects `isOutOfOffice`? Keep `Calendar.tsx`'s existing rule: Calendar shows all events (including Work OOO), so gaps are computed from whatever visible timed events are on the timeline.

### 5. Floating `Back to now` pill (`src/screens/Calendar.tsx`)

- Only active when `isToday && nowAt !== null`.
- Track whether the `.cal-now` element is visible inside the `.screen` scroll container using `IntersectionObserver` (with `root: screenRef.current` and top rootMargin accounting for `headRef.current?.offsetHeight`, or a passive `scroll` listener comparing `nowY` against `scrollTop + headHeight` and `scrollTop + clientHeight - tabbarClear`).
- Also track direction (`'up' | 'down'`): show `↑ Back to now` when `now` is above the viewport, `↓ Back to now` when `now` is below.
- Positioned `fixed` / `sticky` inside `.cal-screen`, centered horizontally at `bottom: calc(var(--tabbar-clear) + 12px)`, `z-index: 3`, styled with `background: var(--ink); color: var(--on-ink)` and a subtle shadow.
- Tapping scrolls `screenRef.current` smoothly (`behavior: 'smooth'`) back to the `cal-now` target offset (`Math.max(0, gridTop + (nowMinutes / 60) * HOUR - headHeight - 60)`).

### 6. Web & iPhone Parity

- No `import.meta.env.MODE` checks needed; the screen is shared between the Web PWA and the iPhone Capacitor build.
- Keep `src/lib/timeline.ts`, `src/lib/events.ts`, and `src/lib/calendars.ts` pure (no DOM imports) so backend/shared callers stay unaffected.
- Verify no CSS tokens break either Light (`:root`) or Dark (`:root[data-theme='dark']`) themes, including high-contrast readability of `Join ↗`, sync pill tones, and dashed focus gaps.

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/timeline.test.ts`**:
   - `freeGaps`: empty list / single event returns `[]`; gap `< 60` min omitted; exact `60` min included; overlapping events merged before gap calculation (no bogus gaps inside overlapping clusters); back-to-back events produce no gap; multiple gaps sorted chronologically.
   - `gapLabel`: `60 → "Free · 1h"`, `90 → "Free · 1h 30m"`, `115 → "Free · 1h 55m"`, `120 → "Free · 2h"`.
2. **`src/lib/events.test.ts`**:
   - `syncPillLabel`: covers `syncing`, `failed`, `error`, `ok` (seconds / minutes / hours / days), `waiting`, `demo`, ensuring short text and full accessible label.
3. **`src/lib/calendars.test.ts`**:
   - `matchesCalendarFilter`: `null` matches everything; single calendar matches single-calendar event and matches merged event when *any* copy belongs to that calendar; excludes non-matching events.
   - `mergedLabel`: unmerged event returns `null`; 2-calendar merge returns `"Work + Family"` in priority order; 3-calendar merge returns `"Work + 2"`; duplicate calendar copies deduplicated.

### UI & Visual verification

- Run `npm test` and `npm run build` (plus `npm run build:iphone` to verify zero iPhone bundle issues).
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`) at **375×812** and **390×844** in **both Light and Dark themes**:
  - Verify `"September"` + `Today` + week arrows + Search fit on one row with zero overlap at 375px.
  - Verify tapping a calendar chip filters timeline blocks, all-day pills, week-strip dots, and focus gaps, and tapping `All` restores them.
  - Verify `Join ↗` opens the meeting URL without opening `EventSheet`, while tapping the block opens `EventSheet`.
  - Verify `↑ Back to now` / `↓ Back to now` appears only on Today when scrolled away from `cal-now` and scrolls back cleanly.

## Build Order

Three vertical issues under `issues/`, each independently deployable and verifiable:

1. **Header sync pill and mobile calendar filter chips** (`issues/01-header-sync-pill-and-calendar-filters.md`): `syncPillLabel`, `matchesCalendarFilter`, sticky header sync pill wired to shared `useSyncNow`, and mobile calendar filter chips.
2. **Inline Join link and merged-calendar badge on event blocks** (`issues/02-inline-join-and-merged-event-badges.md`, after 01): `mergedLabel`, `.cal-ev-wrap` accessible wrapper, direct `Join ↗` link, and merged-calendar pills.
3. **Free focus-gap indicators and floating Back to now pill** (`issues/03-focus-gaps-and-back-to-now-pill.md`, after 01): `freeGaps` / `gapLabel`, quiet dashed gap blocks reflecting active filters, and scroll-aware `Back to now` pill.

02 and 03 both depend only on 01 and can be built in either order (or in parallel).

## Out of Scope

- Changing the floating `TabBar` (7 tabs → 5 tabs is a separate shell decision).
- Modifying the desktop week grid (`src/desktop/CalendarDesktop.tsx`), aside from optionally reusing `matchesCalendarFilter`.
- Creating, editing, or deleting calendar events (Calendar remains read-only synced from Google & Outlook).
- Changing `EventSheet` / `EventMerge` behavior or any Amplify backend / Lambda code.
- Persisting calendar filter selection across app restarts (in-memory session state only; resets to `All` on reload so hidden calendars aren't forgotten).
