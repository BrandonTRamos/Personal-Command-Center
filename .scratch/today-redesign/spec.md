# Phone Today screen improvements

**Status:** draft

## Visual Reference

Implementing agents should inspect both screenshots below before changing UI code.

### Authoritative Visual Target (Light & Dark + Component States)

![Phone Today redesign visual reference (Light and Dark themes)](./mockup.png)

### Original Concept Screenshot

![Original Today improvement concept](./concept.png)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual reference** for layout, spacing, Light/Dark theme tokens, and interactive component states (Settings → Appearance, Up Next `Join` variants, Brief inline pills & snooze expansion, and Day Stepper states across offsets).
> - Two intentional repository invariants where `./mockup.png` supersedes `./concept.png`:
>   1. **No checkboxes on phone task rows:** Phone task rows remain swipe-only (swipe right = Done, swipe left = Tomorrow/Next day, tap = open task sheet; see `AGENTS.md` and `src/screens/Today.tsx`).
>   2. **Existing 7-tab floating `TabBar` stays untouched:** Consolidating the bottom tab bar is out of scope for this spec.

## Problem Statement

The phone Today screen (`src/screens/Today.tsx`) is the app's home screen, but four daily frictions add extra taps and push actionable content below the fold on 375–390px phones:

1. **Bloated top header crowds 375px screens and wastes above-the-fold space.** Today currently stacks a date eyebrow, a separate `"Good morning, Brandon"` line, the headline, and stat chips, while pinning a `<ThemeSelect />` `<select>` dropdown permanently next to Settings and Search even though theme preference is rarely changed.
2. **Joining an active or upcoming video call takes two taps.** The `Up next` card opens `EventSheet` even when the event has a `meetingUrl`, and lacks a left calendar-colour stripe for instant calendar recognition.
3. **Brief item actions hide behind a `⋯` modal sheet, and progress disappears until zero.** Turning a brief item into a task or snoozing it requires opening `BriefActionSheet`, oversized item numbers (`1`, `2`, `3`) narrow the text column on 375px phones, and `N done ✓` only shows in `BriefHead` once every item is cleared.
4. **Day switching is invisible and Tasks sit below the fold.** `DaySwipe` has no visible affordance showing Brandon he can view Tomorrow or step across days, and placing the full `Schedule` card above `Tasks` repeats `Up next` + `MiniDay` while pushing Today's tasks off-screen.

## Solution

Tighten and modernize the phone Today screen in place without changing its data model, backend, desktop layout, or bottom tab bar:

- **Tighter header + Theme in Settings:** Merge the date and greeting into one eyebrow (`SAT, DEC 5 · GOOD MORNING`), remove `<ThemeSelect />` from phone Today's header (leaving Settings + Search), and add an **Appearance** (`System` / `Light` / `Dark`) segmented control at the top of `SettingsSheet`.
- **Up Next accent edge + inline `Join` CTA:** Add a 4px calendar-colour left stripe (split gradient for `[data-merged]` events) and, whenever `next.event.meetingUrl` exists, overlay a direct one-tap `Join Meet ↗` / `Join Zoom ↗` / `Join Teams ↗` / `Join ↗` link in the top-right corner of the card without breaking card-tap to open `EventSheet`.
- **Direct Brief action pills + inline snooze + live cleared count:** Show `N done ✓` in `BriefHead` whenever `doneCount > 0`; drop `.brief-num` and the hidden `⋯` button on phone Today; render `Make task` (1-tap + 8s Undo) and `Snooze` (expands `snoozeOptions(now)` inline as `1h` / `6 PM` / `Tomorrow 8 AM` / `×` right on the row, zero modal sheet) alongside any agent `<BriefLinks />`.
- **Visible Day Stepper + Tasks-first day section:** Replace the passive day heading with a visible interactive pill bar (`Today`, `Tomorrow · Sun`, `›`, plus `+ Add task` on the right) synced with `DaySwipe`, and render the **Tasks** card directly beneath it with **Schedule** right below Tasks.

## User Stories

### Header & Appearance

1. As Brandon, I want Today's top header to combine the date and greeting into one compact eyebrow and keep only Settings and Search icons on the right, so that more of my day fits above the fold on a 375–390px phone.
2. As Brandon, I want to change Light / Dark / System theme from an **Appearance** segmented control inside `SettingsSheet`, so that theme switching is still one tap away inside Settings without cluttering Today's header.
3. As Brandon, I want Today's headline (`dayHeadline`) and stat chips (`events`, `tasks`, `overdue`, `Research ready`) to keep working identically and always reflect today regardless of the day selected below.

### Up Next & Inline Join

4. As Brandon, I want a direct `Join Meet ↗` / `Join Zoom ↗` / `Join Teams ↗` / `Join ↗` button on the `Up next` card whenever the active or next event has a `meetingUrl`, so that I can join a call in one tap instead of opening `EventSheet`.
5. As Brandon, I want tapping anywhere else on the `Up next` card to still open `EventSheet`, and tapping the `Join` link not to open `EventSheet`.
6. As Brandon, I want the `Up next` card to carry the event's calendar colour on its left edge (and split edge for merged events) plus the calendar name in its metadata, so that I can tell Work vs Family/Personal at a glance.

### Brief Inline Pills & Live Progress

7. As Brandon, I want `Your brief` to show how many items I have already cleared (`1 done ✓`) right in the header even while items remain, so that I see my progress immediately.
8. As Brandon, I want a direct `Make task` pill on each brief item on my phone that immediately moves the item to today's tasks with an 8-second Undo bar, without opening a `⋯` sheet.
9. As Brandon, I want a direct `Snooze` pill on each brief item that reveals the available snooze times (`1h`, `6 PM`, `Tomorrow 8 AM`, `×`) inline right inside the item, so that I keep all existing snooze options without a modal sheet.
10. As Brandon, I want agent-attached links (`Open Gmail ↗`, etc.) to sit cleanly in the same wrapping pill row alongside `Make task` and `Snooze`, with a circular check-off target on the right and no oversized item numbers eating text width.

### Day Stepper & Tasks-First Layout

11. As Brandon, I want a visible Day Stepper (`Today`, `Tomorrow · Sun`, `›`) directly above the day's cards so that I can jump to Tomorrow or step through days in one tap without guessing that sideways swiping exists.
12. As Brandon, I want swiping sideways (`DaySwipe`) and tapping the Day Stepper to stay completely in sync, including a one-tap `Today` pill whenever I am on a past or future day (`offset !== 0`).
13. As Brandon, I want `+ Add task` right-aligned on the Day Stepper row (pre-filling the shown day's due date when not on Today), so adding a task is immediately obvious and reachable.
14. As Brandon, I want the day's **Tasks** card shown directly under the Day Stepper (above **Schedule**) so Today's tasks are visible on first glance, while keeping swipe-only completion (no checkboxes), drag-to-reorder, and the full **Schedule** card directly below.

## Implementation Decisions

### 1. Tighter Header & Settings Appearance (`src/screens/Today.tsx`, `src/components/SettingsSheet.tsx`, `src/index.css`)

Reference: top header of both phones and Legend #1 in `./mockup.png`.

- **Phone `Today.tsx` header:**
  - Replace the separate `.eyebrow-date` and `.greet` lines with a single `.eyebrow-date`:
    ```tsx
    <div className="eyebrow-date">
      {headerDate(now)} · {greeting(now)}
    </div>
    ```
    (`.eyebrow-date` already uppercases and styles this cleanly, e.g., `SAT, DEC 5 · GOOD MORNING`.)
  - Remove `<ThemeSelect />` from `.screen-top-actions` in `src/screens/Today.tsx`, leaving only the Settings `<button className="icon-btn outline">` and `<SearchButton />`.
  - Keep `<NavTitle title="Today" shown={!titleInView} />`, `<h1 ref={titleRef} className="title headline">{dayHeadline(stats, now)}</h1>`, and `.stat-chips` (`events`, `tasks`, `overdue`, `<ResearchChip />`).
  - Tighten phone Today's top stack vertical spacing (`.screen` gap and `.stat-chips` `margin-top: 8px`) so the Up Next card, Brief card, Day Stepper, and the first rows of Tasks fit above the fold on 390×844.
- **Appearance control in `SettingsSheet.tsx`:**
  - Add `<AppearanceSection />` above `<NotificationSection />` inside `SettingsSheet`.
  - Uses a `role="group" aria-label="Appearance"` `.segmented` control with three buttons (`System`, `Light`, `Dark`), `aria-pressed={pref === option.value}`, backed by `useThemePref()` and `setThemePref()` from `src/lib/theme.ts`.
  - Keep `<ThemeSelect className="dt-theme" />` in `src/desktop/DesktopApp.tsx` untouched so desktop sidebar behaviour does not regress.

### 2. Up Next Card: Accent Edge & Inline `Join` CTA (`src/screens/Today.tsx`, `src/lib/links.ts`, `src/index.css`)

Reference: Up Next card in both phones (`Join Meet ↗`, `Join Zoom ↗`) and Legend #2 in `./mockup.png`.

- **Pure meeting label helper (`meetingJoinLabel` in `src/lib/links.ts`):**
  - Export `meetingJoinLabel(url: string): string` (pure, no DOM). Parse `new URL(url)` inside a `try/catch` (returning `'Join'` on failure) and match lowercase hostname:
    - `meet.google.com` → `'Join Meet'`
    - `zoom.us`, `*.zoom.us`, `zoom.com`, `*.zoom.com` → `'Join Zoom'`
    - `teams.microsoft.com`, `teams.live.com` → `'Join Teams'`
    - `webex.com`, `*.webex.com` → `'Join Webex'`
    - `facetime.apple.com` → `'Join FaceTime'`
    - Any other host → `'Join'`
- **Accessible card + sibling link wrapper (`.upnext-wrap`):**
  - Never nest `<a>` inside `<button>`. Follow the same sibling pattern landed in Calendar (`src/screens/Calendar.tsx` `.cal-ev-wrap`):
    1. `<div className="upnext-wrap">` (`position: relative`)
    2. `<button type="button" className="card upnext" data-has-join={hasJoin || undefined} {...mergedAttr(next.event)} style={eventColors(next.event) as CSSProperties} onClick={() => setOpenEvent(next.event)}>`
    3. When `next.event.meetingUrl` is truthy, sibling `<a className="upnext-join" {...linkAttrs(next.event.meetingUrl, isAppleMobile())} aria-label={`${joinLabel}: ${next.event.title}`}>` rendering `${joinLabel} ↗` (or `<ArrowUpRightIcon size={12} />`).
  - **Styling & 375px fit:**
    - `.upnext`: add `border-left: 4px solid var(--c)` and add `.upnext` to the existing `[data-merged]` split-stripe rule in `src/index.css` (`background-size: 4px 100%` or matching `.cal-ev` split edge).
    - `.upnext-join`: positioned `top: 12px; right: 12px; z-index: 2`, `height: 28px; padding: 0 11px; border-radius: 999px; background: var(--swipe-later); color: var(--swipe-text); font-size: 12px; font-weight: 800; text-decoration: none; white-space: nowrap;`, with `::after { content: ''; position: absolute; inset: -8px -6px; }` so the tap target is ≥ 44px tall.
    - When `data-has-join="true"`, `.upnext-label` gets `padding-right: 112px` so `"NOW · ENDS IN 25 MIN"` or `"UP NEXT · IN 1H 56M"` never collides with the Join pill on a 375px phone.
    - `.upnext-meta`: `[next.event.time, next.event.calendar, next.event.where]` deduplicated (case-insensitive) when `where` equals `calendar`, joined by `' · '` (e.g., `9:15 – 10:05 AM · Work · Google Meet`).
    - `.mini-now`: uses `var(--accent)` so the live-time notch stands out crisply against both Light and Dark event bars.
  - Keep the `.upnext-free` empty state (`Nothing else on your calendar today` + tomorrow's first event) unchanged.

### 3. Dark Brief Card: Direct Pills, Inline Snooze & Live Cleared Count (`src/screens/Today.tsx`, `src/components/BriefParts.tsx`, `src/lib/briefActions.ts`, `src/index.css`)

Reference: Brief card in Light (default pills), Dark (inline snooze expanded), and Legend #3 in `./mockup.png`.

- **`BriefHead` live done count (`src/components/BriefParts.tsx`):**
  - Show `.brief-done` whenever `doneCount > 0`, not only when `clear` is true.
  - When `clear` (`count === 0`), keep the existing slim green-edged bar (`data-clear="true"`) with `var(--brief-clear-done)`.
  - When `!clear` (`count > 0`) and `doneCount > 0`, render `<span className="brief-done">{doneCount} done <CheckIcon size={13} strokeWidth={2.5} /></span>` (using `var(--brief-label)` so it reads cleanly without competing with open items).
- **Short snooze labels (`src/lib/briefActions.ts`):**
  - Extend each object returned by `snoozeOptions(now)` with `shortLabel: string` (keeping existing `label` and `until` intact so existing callers and tests keep working):
    - `'For an hour'` → `shortLabel: '1h'`
    - `'Until this evening (6 PM)'` → `shortLabel: '6 PM'`
    - `'Until tomorrow morning (8 AM)'` → `shortLabel: 'Tomorrow 8 AM'`
- **Phone Brief rows (`src/screens/Today.tsx` & `src/components/BriefParts.tsx`):**
  - Drop `.brief-num` and `<BriefMore />` on phone `Today.tsx`, and remove `<BriefActionSheet />` from phone `Today.tsx` (keep `BriefMore` and `BriefActionSheet` exported from `BriefParts.tsx` for `TodayDesktop.tsx`).
  - Add subtle dividers (`border-bottom: 1px solid var(--brief-rule)`) between items inside `.brief-list` and under `.brief-head` when open items exist, matching `./mockup.png`.
  - Keep `<BriefCheck />` on the right of each row; on phone Today (`.app .brief-check input`), style it as a circle (`border-radius: 50%`) for clear differentiation from square checkboxes elsewhere.
  - Render a unified wrapping `.brief-actions` row inside `.brief-body`:
    - **Default row (`snoozeId !== b.id`):**
      1. Any agent-attached `<BriefLinks links={b.links} />` (rendered inline as pills in the same flex-wrap row so links + action pills flow naturally on 375px).
      2. `<button type="button" className="brief-pill" onClick={() => { setSnoozeId(null); makeTask(b.id) }}>Make task</button>` — 1-tap immediate conversion (existing 8s `BriefUndo` handles accidental taps).
      3. `<button type="button" className="brief-pill" aria-expanded={false} onClick={() => setSnoozeId(b.id)}>Snooze</button>` — opens the inline snooze strip for this item only.
    - **Expanded snooze row (`snoozeId === b.id`):**
      - Replaces the action buttons on that item with a compact `role="group" aria-label={`Snooze: ${b.text}`}` strip rendering every entry from `snoozeOptions(now)` (`shortLabel` text, `aria-label={o.label}` for screen readers) plus a cancel button (`×`, `aria-label="Cancel snooze"`, sets `snoozeId(null)`).
      - Picking any snooze chip calls `snooze(b.id, o.until.toISOString())`, clears `snoozeId`, and shows the existing 8s `BriefUndo` bar.
    - **Touch targets:** `.brief-pill` keeps a compact visual height (`28px`, `border-radius: 999px`) with `::after { content: ''; position: absolute; inset: -8px 0; }` to guarantee ≥ 44px tap height without bloating row height.
  - Keep `<BriefUndo cleared={cleared} onUndo={undo} />` unchanged.

### 4. Visible Day Stepper & Tasks-First Day Section (`src/screens/Today.tsx`, `src/lib/dayView.ts`, `src/index.css`)

Reference: Day Stepper + Tasks card (Light), stepped Tomorrow + Schedule below (Dark), and Legend #4 in `./mockup.png`.

- **Pure stepper model (`dayStepperModel` in `src/lib/dayView.ts`):**
  - Export `dayStepperModel(now: Date, offset: number)` returning:
    ```ts
    export type DayStepperPill = {
      label: string
      offset: number
      active: boolean
    }
    export type DayStepperModel = {
      /** Show a previous-day `<` button before the active pill (when stepping beyond Today/Tomorrow). */
      prevOffset: number | null
      /** Show a next-day `>` button after the pills. */
      nextOffset: number | null
      pills: DayStepperPill[]
    }
    ```
  - Exact layout rules per `offset` (fits cleanly on 375px alongside `+ Add task`):
    - **`offset === 0` (Today):** `pills: [{ label: 'Today', offset: 0, active: true }, { label: \`Tomorrow · ${weekdayShort(tomorrow)}\`, offset: 1, active: false }]`, `prevOffset: null`, `nextOffset: 1` (so `›` consistently means `"Next day"`, stepping `offset + 1`).
    - **`offset === 1` (Tomorrow):** `pills: [{ label: 'Today', offset: 0, active: false }, { label: \`Tomorrow · ${weekdayShort(tomorrow)}\`, offset: 1, active: true }]`, `prevOffset: null`, `nextOffset: 2`.
    - **`offset >= 2` (Future day, e.g., Mon · Dec 7):** `pills: [{ label: 'Today', offset: 0, active: false }, { label: \`${weekdayShort(day)} · ${monthDay(day)}\`, offset, active: true }]`, `prevOffset: offset - 1` (rendered between `Today` and the active future pill, matching Legend #4!), `nextOffset: offset + 1`.
    - **`offset <= -1` (Past day, e.g., Yesterday · Fri or Thu · Dec 3):** `pills: [{ label: offset === -1 ? \`Yesterday · ${weekdayShort(day)}\` : \`${weekdayShort(day)} · ${monthDay(day)}\`, offset, active: true }, { label: 'Today', offset: 0, active: false }]`, `prevOffset: offset - 1` (rendered before the active past pill), `nextOffset: offset < -1 ? offset + 1 : null` (when `offset === -1`, `Today` already steps forward to `0`).
  - Keep all date formatting through existing helpers in `src/lib/dates.ts` (`weekdayShort`, `monthDay`, `addDays`).
- **Day Stepper UI (`.day-stepper`):**
  - Rendered above the cards (inside or paired with `<DaySwipe onStep={(dir) => setOffset(offset + dir)}>`, using `role="group" aria-label="Choose day"` for the stepper controls).
  - Left side: pill buttons (`.day-step-pill` with `aria-pressed={p.active}`, active uses `var(--ink)` / `var(--on-ink)`, inactive uses `var(--chip)` / `var(--text-2)`) and circular prev/next buttons (`‹` / `›`, `aria-label="Previous day"` / `"Next day"`).
  - Right side: `<button type="button" className="day-step-add" onClick={() => onAdd(isToday ? undefined : dayKey)}>+ Add task</button>` styled in `var(--link)` (`font-weight: 800`, 44px min tap height).
  - Because `Today` is always visible as a one-tap pill whenever `offset !== 0`, the old separate `"Back to today"` link is no longer needed.
  - Preserves `useDayOffset()` (resets to `0` on app reopen/resume) and `<DaySwipe>` horizontal touch swipe (still leaving task-row swipes untouched).
- **Tasks-first card order inside `<DaySwipe>`:**
  1. **Tasks card first** (`<section className="card home-card home-tasks" aria-label={`Tasks ${dayPhrase(day, now)}`}>`):
     - Sits immediately beneath `.day-stepper` (no redundant `"Tasks"` card header when `+ Add task` is already on the stepper row right above it).
     - Preserves every existing task interaction and tag: **no checkboxes on phone** (swipe right = Done + 8s `TaskDoneUndo`, swipe left = Tomorrow/Next day, tap = open task sheet, long-press drag = `ReorderList`), overdue `TaskDueTag`, `dueTime`, `FollowUpTag`, `ReminderTag`, `RepeatTag`, `PriorityTag`, `NotesButton`, empty state (`All clear for today.` / `Nothing due …`), and `All tasks` footer button.
  2. **Schedule card second** (`<section className="card home-card" aria-label={`Events ${dayPhrase(day, now)}`}>`):
     - Directly below Tasks inside `<DaySwipe>`, keeping its existing `Schedule` heading, `Calendar ›` button (`onNavigate('calendar', dayKey)`), `.sched-row` list, and empty state (`Nothing else scheduled today.` / `Nothing scheduled …`).
- **`<LatestBriefing />` placement:**
  - Remains between the Brief card and the Day Stepper whenever unread briefings exist (returns `null` when all briefings are read, so Day Stepper + Tasks sit immediately below Brief).

### 5. Web & iPhone Parity

- No `import.meta.env.MODE` checks needed: `Today.tsx`, `BriefParts.tsx`, and `SettingsSheet.tsx` are shared between the Web PWA and the iPhone Capacitor build.
- Keep `src/lib/links.ts`, `src/lib/briefActions.ts`, and `src/lib/dayView.ts` strictly pure (no DOM imports) so backend/shared imports stay unaffected.
- Verify contrast and tap targets in both Light (`:root`) and Dark (`:root[data-theme='dark']`) themes, including `Join` pill legibility, inline snooze pill focus/active states, and Day Stepper active pill contrast (`--ink` / `--on-ink`).

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/links.test.ts`**:
   - `meetingJoinLabel`: Google Meet (`https://meet.google.com/abc-defg-hij` → `'Join Meet'`), Zoom (`https://zoom.us/j/123` and `https://us06web.zoom.us/j/123` → `'Join Zoom'`), Teams (`https://teams.microsoft.com/l/meetup-join/...` and `https://teams.live.com/...` → `'Join Teams'`), Webex (`https://company.webex.com/...` → `'Join Webex'`), FaceTime (`https://facetime.apple.com/...` → `'Join FaceTime'`), unknown host (`https://meet.example.com/room` → `'Join'`), and invalid URL string (`'not a url'` → `'Join'`).
2. **`src/lib/brief.test.ts`**:
   - `snoozeOptions(now)`: verifies `shortLabel` values (`['1h', '6 PM', 'Tomorrow 8 AM']` in the morning, `['1h', 'Tomorrow 8 AM']` after 5 PM) while keeping all existing `label` and `until` assertions passing.
3. **`src/lib/dayView.test.ts`**:
   - `dayStepperModel(now, offset)`: covers `offset = 0` (Today active, Tomorrow pill, `nextOffset = 1`, `prevOffset = null`), `offset = 1` (Tomorrow active, Today pill, `nextOffset = 2`, `prevOffset = null`), `offset = 2` and `offset = 7` (Today pill + `prevOffset` + active `Mon · Dec 7` + `nextOffset`), `offset = -1` (`prevOffset = -2` + active `Yesterday · Fri` + Today pill + `nextOffset = null`), and `offset = -3` (`prevOffset = -4` + active `Wed · Dec 2` + Today pill + `nextOffset = -2`).

### UI & Visual verification

- Run `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone`.
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`) at **375×812** and **390×844** in **both Light and Dark themes**, comparing directly against `./mockup.png`:
  - Verify header eyebrow (`SAT, DEC 5 · GOOD MORNING`) + 2 right icons (Settings, Search) fit cleanly with zero wrap/collision at 375px.
  - Verify `SettingsSheet` opens with the new **Appearance** segmented control (`System` / `Light` / `Dark`) switching themes live.
  - Verify `Up next` shows the left calendar stripe and `Join … ↗` link when `meetingUrl` is present; tapping `Join` opens the URL without opening `EventSheet`, while tapping the card opens `EventSheet`.
  - Verify `Your brief` shows `N done ✓` while open items remain, `Make task` converts in 1 tap with 8s Undo, and `Snooze` expands inline options (`1h`, `6 PM`, `Tomorrow 8 AM`, `×`) with 8s Undo.
  - Verify Day Stepper taps and `DaySwipe` gestures stay in sync across `offset = 0, 1, 2, -1`, `+ Add task` targets the shown day, Tasks appear above Schedule with **no checkboxes** on phone rows, and Schedule still updates with the shown day.

## Build Order

Three vertical issues (to be broken out under `issues/`), each independently deployable and verifiable:

1. **Tighter Today header, Settings Appearance control, and Up Next inline Join CTA** (`issues/01-header-appearance-and-upnext-join.md`): combined eyebrow, Settings `Appearance` segmented control, `meetingJoinLabel`, `.upnext-wrap` with left calendar stripe and sibling `Join … ↗` link.
2. **Direct Brief inline pills, inline snooze, and live done count** (`issues/02-brief-inline-pills-and-done-count.md`, independent or after 01): `BriefHead` live `doneCount`, `snoozeOptions` `shortLabel`, phone brief direct `Make task` + inline `Snooze` strip replacing `⋯` and `.brief-num`.
3. **Visible Day Stepper and Tasks-first day layout** (`issues/03-day-stepper-and-tasks-first-layout.md`, after 01): `dayStepperModel`, `.day-stepper` pill bar with `+ Add task` synced to `DaySwipe`, and Tasks ordered above Schedule.

02 and 03 can be implemented in either order (or in parallel) once 01 lands.

## Out of Scope

- Changing the floating 7-tab `TabBar` (`src/components/TabBar.tsx`).
- Adding checkboxes to phone task rows (phone tasks remain swipe-only to complete).
- Changing desktop Today (`src/desktop/TodayDesktop.tsx`), desktop `BriefMore` / `BriefActionSheet`, or the desktop sidebar `<ThemeSelect />`.
- Modifying `EventSheet`, `TaskSheet`, `LatestBriefing` behavior, or any Amplify backend / Lambda / data schema.
