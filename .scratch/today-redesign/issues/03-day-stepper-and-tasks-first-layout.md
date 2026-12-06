# 03: Visible Day Stepper and Tasks-first day layout

**Spec:** `.scratch/today-redesign/spec.md` (section 4, stories 11 to 14). Visual reference: `.scratch/today-redesign/mockup.png` (Day Stepper + Tasks in Light, stepped Tomorrow + Schedule below in Dark, Legend #4).

**What to build:** Replace the passive day heading on phone Today (`src/screens/Today.tsx`) with a visible interactive Day Stepper bar synced with `DaySwipe`, move `+ Add task` onto the stepper row, and show the day's **Tasks** card above **Schedule** so Today's tasks appear above the fold.

- **Pure `dayStepperModel` helper (`src/lib/dayView.ts`):** Export `dayStepperModel(now: Date, offset: number)` returning `{ prevOffset, nextOffset, pills }` for every offset:
  - `offset === 0`: `[Today (active), Tomorrow · <Sun>]`, `prevOffset: null`, `nextOffset: 1`
  - `offset === 1`: `[Today, Tomorrow · <Sun> (active)]`, `prevOffset: null`, `nextOffset: 2`
  - `offset >= 2`: `[Today, <Mon · Dec 7> (active)]`, `prevOffset: offset - 1` (rendered between `Today` and active pill), `nextOffset: offset + 1`
  - `offset <= -1`: `[<Yesterday · Fri | Thu · Dec 3> (active), Today]`, `prevOffset: offset - 1` (before active pill), `nextOffset: offset < -1 ? offset + 1 : null`
- **Day Stepper UI (`.day-stepper`):** Replace `.section-head` with `.day-stepper` containing `role="group" aria-label="Choose day"` pill/arrow buttons on the left (active pill uses `var(--ink)` / `var(--on-ink)`, inactive `var(--chip)` / `var(--text-2)`, `aria-pressed` on day pills, `aria-label="Previous day"` / `"Next day"` on `‹` / `›`) and `+ Add task` (`var(--link)`, calling `onAdd(isToday ? undefined : dayKey)`) on the right. Keep `<DaySwipe onStep={(dir) => setOffset(offset + dir)}>` and `useDayOffset()` (reset to `0` on app resume) fully synchronized. Remove the redundant `"Back to today"` link since `Today` is always one tap away.
- **Tasks-first card order inside `<DaySwipe>`:**
  - Render the **Tasks** card directly under `.day-stepper` (no redundant `"Tasks"` heading above it; keep `aria-label={`Tasks ${dayPhrase(day, now)}`}` and `All tasks` footer). **Preserve swipe-only phone task rows (NO checkboxes)**, `ReorderList` drag-to-reorder, `SwipeRow` (Done / Tomorrow or Next day), overdue `TaskDueTag`, `dueTime`, `FollowUpTag`, `ReminderTag`, `RepeatTag`, `PriorityTag`, `NotesButton`, `TaskDoneUndo`, and empty states.
  - Render the **Schedule** card directly below Tasks inside `<DaySwipe>`, keeping its `Schedule` heading, `Calendar ›` button (`onNavigate('calendar', dayKey)`), and `.sched-row` list.
  - Keep `<LatestBriefing />` between Brief and Day Stepper whenever unread briefings exist.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `dayStepperModel(now, offset)` in `src/lib/dayView.ts` handles `offset = 0`, `1`, `>= 2`, `-1`, and `<= -2` with exact labels, active flags, and `prevOffset`/`nextOffset`, with unit tests in `src/lib/dayView.test.ts`
- [x] `.day-stepper` fits cleanly on 375px width across all offset states (`0`, `1`, `2`, `-1`, `-3`) alongside `+ Add task` with zero wrapping or overlap
- [x] Tapping stepper pills/arrows and swiping sideways via `DaySwipe` stay completely in sync, and returning from background still resets `offset` to `0` via `useDayOffset`
- [x] `+ Add task` opens the new-task sheet with no forced due override on Today (`onAdd(undefined)`) and with `dayKey` pre-filled on any other day (`onAdd(dayKey)`)
- [x] Tasks card appears above Schedule inside `<DaySwipe>`, preserves **no checkboxes** on phone task rows, swipe-to-complete + 8s Undo, swipe-to-reschedule, drag-to-reorder, all task tags, and `All tasks` footer
- [x] Schedule card appears below Tasks, updates with the selected day, opens `EventSheet` on row tap, and navigates to Calendar on `dayKey`
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/today-redesign/mockup.png`
- [x] `AGENTS.md` (Today section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments
- 2026-12-06: Built on t3/today-redesign, PR #93.
