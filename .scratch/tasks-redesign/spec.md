# Phone Tasks screen improvements

**Status:** draft

## Visual Reference

Implementing agents should inspect both screenshots below before changing UI code.

### Authoritative Visual Target (Light & Dark + Component States)

![Phone Tasks redesign visual reference (Light and Dark themes)](./mockup.png)

### Original Concept Screenshot

![Original Tasks improvement concept](./concept.png)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual target** for layout, spacing, Light/Dark theme tokens, and component states (segmented switch counts, quick filter chips, Overdue `Move to Today` + Undo banner, and high-priority bar on swipe-only rows).
> - Two intentional repository invariants where `./mockup.png` supersedes `./concept.png`:
>   1. **No checkboxes / check rings on phone task rows:** Phone task rows remain swipe-only to complete (swipe right = Done/Undo, swipe left = Tomorrow/Next day/Open, tap = open task sheet; see `AGENTS.md` and `src/screens/Tasks.tsx`). Instead of clickable check rings, open High-priority rows display a 3px left `--danger` accent bar for instant visual scanning without introducing accidental tap-to-complete targets.
>   2. **Existing 7-tab floating `TabBar` stays untouched:** Consolidating the bottom tab bar is out of scope for this spec.

## Problem Statement

The phone Tasks screen (`src/screens/Tasks.tsx`) already handles grouping, waiting tasks, swipe actions, and drag-to-reorder cleanly, but four daily frictions slow down triage on 375–390px phones:

1. **Duplicate search bar eats above-the-fold space.** Now that every phone screen has the global round `<SearchButton />` in `.screen-top-actions` (which already searches all tasks across title, notes, category, agent, priority, repeat, and due date), the dedicated `<TaskSearch />` input below the header duplicates search and burns ~52px of vertical space without offering one-tap category or priority filtering.
2. **No quick one-tap filter for High priority or Categories.** Finding all `High`-priority tasks or all `Home`/`Errands` tasks currently requires typing into a text box and opening the iOS keyboard.
3. **Rescuing overdue tasks requires one-by-one editing.** When several tasks slip past their due date, pulling them into Today requires opening or swiping each task individually instead of one-tap rescheduling from the `Overdue` group header.
4. **Counts and priority are slower to scan.** The `Upcoming` / `Waiting` / `Completed` segmented switch omits live counts (and `Completed` is wide at 375px), group headers omit per-group item counts, and High-priority rows blend into Normal rows until Brandon reads the small secondary `High` pill.

## Solution

Tighten and speed up triage on the phone Tasks screen in place without changing its data model, backend, desktop layout (`src/desktop/TasksDesktop.tsx`), or bottom tab bar:

- **Live counts on segmented switch + `Done` label:** Show inline counts on `Upcoming` and `Waiting` (`Upcoming 9`, `Waiting 2 •`) and shorten `Completed` → `Done` on phone so all three segments breathe comfortably at 375px.
- **Replace duplicate `<TaskSearch />` with quick Priority & Category filter chips:** Remove `<TaskSearch />` from phone `Tasks.tsx` (keeping `<TaskSearch />` on desktop `TasksDesktop.tsx` and keeping global `<SearchButton />` in the header) and replace it with a horizontally scrollable single-pick pill strip (`All`, optional `High`, plus sorted categories in use).
- **Group header counts + Overdue `"Move to Today"` rescue with 8s Undo:** Show `{group} · {count}` on every group header and add a one-tap `Move to Today` pill on the `Overdue` group header (Upcoming tab) that reschedules all visible non-booked overdue tasks (`!isBooked`) to today with an 8-second Undo banner restoring their previous due dates.
- **High-priority left accent bar on swipe-only rows:** Add a subtle 3px left `var(--danger)` bar on open High-priority task rows so urgent items pop out at a glance while keeping phone rows strictly swipe-only (no checkboxes).

## User Stories

### Segmented Switch & Header

1. As Brandon, I want the `Upcoming` and `Waiting` segments to show live counts (and keep the follow-up dot on `Waiting`) while fitting comfortably on a 375px phone, so that I see my workload across tabs without switching.
2. As Brandon, I want the header's `+` button, sticky floating `+` FAB, and global `<SearchButton />` to keep working identically.

### Quick Filter Chips

3. As Brandon, I want the duplicate inline search box removed from phone Tasks and replaced with one-tap `All`, `High`, and category filter chips, so that ~52px of vertical space is reclaimed and I can focus on `High` or a category without opening the keyboard.
4. As Brandon, I want tapping an active filter chip (or `All`) to clear the filter back to `All`, and the chip strip to stay hidden whenever the current tab has neither categories nor high-priority tasks.
5. As Brandon, I want drag-to-reorder (`ReorderList`) to work on Upcoming while `All` is selected and pause automatically while a filter chip is active, so that dragging in a partial list never scrambles saved task order.
6. As Brandon, I want switching between `Upcoming`, `Waiting`, and `Done` to reset any filter chip that isn't applicable to the newly selected tab, and if I complete or move the last task matching an active filter, to see a clear empty message with a one-tap `Show all` button.

### Group Counts & Overdue Rescue

7. As Brandon, I want every task group header to display its count (`OVERDUE · 1`, `TODAY · 3`, `TOMORROW · 2`, `FOLLOW UP · 2`), so that I can gauge each bucket's size immediately.
8. As Brandon, I want a one-tap `Move to Today` button on the `Overdue` group header that pulls every visible overdue task into Today, so that I can clear backlog friction in a single tap.
9. As Brandon, I want `Move to Today` to never silently clear a Booked House job's vendor appointment (skipping booked jobs and leaving them in Overdue for explicit confirmation), and to only move tasks visible under the active filter chip.
10. As Brandon, I want an 8-second Undo bar after tapping `Move to Today` that restores every moved task back to its original due date in one tap.

### Priority Scanning on Swipe-Only Rows

11. As Brandon, I want open High-priority tasks to show a 3px red accent bar along the left edge of the row alongside the `High` tag, so that urgent items stand out instantly during a fast scroll.
12. As Brandon, I want phone task rows to stay swipe-only (no checkboxes), keeping swipe right for Done/Undo, swipe left for Tomorrow/Next day/Open, tap to open the task sheet, and long-press to reorder.

## Implementation Decisions

### 1. Segmented Switch Live Counts (`src/screens/Tasks.tsx`, `src/index.css`)

Reference: segmented control in both phones and Legend #1 in `./mockup.png`.

- Keep `<div className="segmented three" role="group" aria-label="Filter">` with three buttons:
  1. `Upcoming` + `{open.length > 0 && <span className="seg-count">{open.length}</span>}`
  2. `Waiting` + `{waiting.length > 0 && <span className="seg-count">{waiting.length}</span>}` + existing follow-up dot `.bf-tab-dot` when `followUps > 0`
  3. `Done` (shortened from `Completed` on phone so `Upcoming 9` / `Waiting 2 •` / `Done` fit cleanly on one line at 375px; still calls `onLoadCompleted()` when clicked).
- Style `.seg-count` with `font-size: 12px; font-weight: 700; color: var(--text-muted); font-variant-numeric: tabular-nums;`, and keep `.segmented button` gap tight (`gap: 5px; padding: 0 4px; white-space: nowrap;`) so labels never wrap at 375px.

### 2. Quick Priority & Category Filter Chips (`src/lib/tasks.ts`, `src/screens/Tasks.tsx`, `src/index.css`)

Reference: `.task-filters` strip in Light (`All` active), Dark (`High` active), and Legend #2 in `./mockup.png`.

- **Remove duplicate `<TaskSearch />` on phone `Tasks.tsx`:** Delete the `query` state and `<TaskSearch value={query} onChange={setQuery} />` from `src/screens/Tasks.tsx`. Keep `src/components/TaskSearch.tsx` and its usage in `src/desktop/TasksDesktop.tsx` untouched. Global `<SearchButton />` remains in `.screen-top-actions`.
- **Pure filter helpers in `src/lib/tasks.ts` (zero DOM imports):**
  ```ts
  export type TaskQuickFilter =
    | null
    | { kind: 'priority'; value: 'high' }
    | { kind: 'category'; value: string }

  export type TaskFilterChip = {
    id: string
    label: string
    filter: TaskQuickFilter
    tone?: 'danger'
  }
  ```
  - `taskFilterChips(tasks: Task[]): TaskFilterChip[]`:
    - Inspects the current tab's task list (`open` for Upcoming, `waiting` for Waiting, completed tasks for Done).
    - Checks `hasHigh = tasks.some((t) => priorityOf(t) === 'high')` and collects sorted unique categories with existing `taskCategories(tasks)`.
    - If `!hasHigh && categories.length === 0`, returns `[]` (the UI omits the strip completely).
    - Otherwise returns `[{ id: 'all', label: 'All', filter: null }]`, plus `{ id: 'priority:high', label: 'High', filter: { kind: 'priority', value: 'high' }, tone: 'danger' }` when `hasHigh`, plus one `{ id: \`cat:${c.toLowerCase()}\`, label: c, filter: { kind: 'category', value: c } }` per category.
  - `matchesTaskFilter(task: Task, filter: TaskQuickFilter): boolean`:
    - `null` → `true`
    - `{ kind: 'priority', value: 'high' }` → `priorityOf(task) === 'high'`
    - `{ kind: 'category', value }` → `cleanCategory(task.category)?.toLowerCase() === value.toLowerCase()`
  - `sameTaskFilter(a: TaskQuickFilter, b: TaskQuickFilter): boolean`: structural equality (case-insensitive for categories) for clean active-chip checks.
- **Filter strip UI (`.task-filters`):**
  - Single-line horizontally scrollable pill strip (`display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch;`, matching Calendar's `.cal-filters`) with `role="group" aria-label="Filter tasks"`.
  - Chip height `32px` visually with `::after { content: ''; position: absolute; inset: -6px 0; }` for ≥ 44px touch height.
  - Tapping a chip toggles it: if already active, resets to `null` (`All`); tapping `All` sets `null`.
  - Styling:
    - Default chip: `border: 1px solid var(--border); background: var(--card); color: var(--text-2)`.
    - Active default/category chip (`aria-pressed="true"`): `border-color: transparent; background: var(--ink); color: var(--on-ink)`.
    - `High` chip (`data-tone="danger"`): inactive uses `var(--danger-bg)` / `var(--danger)` (`border-color: transparent`); active (`aria-pressed="true"`) uses `background: var(--danger); color: var(--on-danger)` (white `#ffffff` in Light, high-contrast dark `#1b0907` in Dark so WCAG AA contrast passes in both themes).
  - Switching tabs (`Upcoming` / `Waiting` / `Done`) resets `quickFilter` to `null` so Brandon never switches into an unexpectedly empty tab.
  - Keep `ReorderList` `enabled={filter === 'upcoming' && quickFilter === null}` so drag-to-reorder only runs on unfiltered Upcoming groups.
  - **Empty filtered state:** If `quickFilter !== null` and `visible.length === 0`, show `<div className="empty">No {filterLabel} tasks here. <button type="button" className="link" onClick={() => setQuickFilter(null)}>Show all</button></div>`.

### 3. Group Header Counts & Overdue `"Move to Today"` Rescue (`src/lib/tasks.ts`, `src/screens/Tasks.tsx`, `src/index.css`)

Reference: `OVERDUE · 1` + `Move to Today` pill (Light), `Moved “...” to Today · Undo` banner (Dark), and Legend #3 in `./mockup.png`.

- **Pure rescue helper (`movableOverdueTasks` in `src/lib/tasks.ts`):**
  - Import `isBooked` from `./booking` (pure, zero DOM).
  - Export `movableOverdueTasks(items: Task[]): Task[]`: returns `items.filter((t) => !t.done && !isWaiting(t) && !!t.due && !isBooked(t))`.
  - Guarantees that:
    - Booked House maintenance jobs (`isBooked(t)`) are **never** silently unbooked by a bulk tap.
    - Tasks without a `due` date or already done/waiting are ignored.
- **Group header layout (`.group-head-row`):**
  - Wrap every group heading in `<div className="group-head-row">`:
    - `<h2 className="group-head" data-overdue={g.name === 'Overdue'} data-follow-up={g.name === 'Follow up'}>{g.name} · {g.items.length}</h2>`
    - When `filter === 'upcoming' && g.name === 'Overdue' && movableOverdue.length > 0`, render right-aligned:
      ```tsx
      <button type="button" className="overdue-rescue" onClick={() => rescueOverdue(movableOverdue)}>
        Move to Today
      </button>
      ```
    - Styled as a crisp warm/link pill (`height: 28px; padding: 0 10px; border-radius: 999px; background: color-mix(in srgb, var(--link) 12%, var(--card)); color: var(--link); font-size: 12px; font-weight: 800; position: relative;`) with `::after { inset: -8px -4px; }` for ≥ 44px touch height.
- **Bulk move + 8-second Undo (`src/screens/Tasks.tsx`):**
  - Tapping `Move to Today`:
    1. Snapshots `moved = movableOverdue.map((t) => ({ id: t.id, title: t.title, due: t.due! }))`.
    2. Calls `onReschedule(item.id, today)` for each item (uses existing `moveTask` → `reschedule`, preserving `dueTime`, reminders, repeat rules, and optimistic writes/error handling; because booked tasks were already excluded, `moveTask` never interrupts mid-loop with a booking sheet).
    3. Stores `rescued` in local state with an 8-second auto-clear timer (cleared on unmount or on a subsequent action).
  - Undo bar (`role="status"`, using existing `.task-undo` styling placed cleanly above the task groups):
    - 1 item: `Moved “${rescued[0].title}” to Today`
    - 2+ items: `Moved ${rescued.length} overdue tasks to Today`
    - Tapping `Undo` calls `onReschedule(item.id, item.due)` for every snapshotted item and clears `rescued`.

### 4. High-Priority Left Bar on Swipe-Only Rows (`src/screens/Tasks.tsx`, `src/index.css`)

Reference: High-priority rows in both phones and Legend #4 in `./mockup.png`.

- **Preserve swipe-only completion (NO checkboxes):** Do not add `<input type="checkbox">` or clickable circle rings to phone `Tasks.tsx`. Keep `<SwipeRow>` (`right: Done/Undo`, `left: Tomorrow/Next day/Open`), `<RowOpen onOpen={() => onOpen(t.id)}>`, `<TaskRowDetails />`, and `<TaskDueTag />`.
- **Left priority accent bar:**
  - Add `task-row-high` class to `<SwipeRow className={...}>` whenever `!t.done && priorityOf(t) === 'high'` (applied directly to `.swipe-content`, so it slides with the row during swipes and drags).
  - CSS:
    ```css
    .task-row-high { position: relative; padding-left: 14px; }
    .task-row-high::before {
      content: '';
      position: absolute;
      left: 0;
      top: 10px;
      bottom: 10px;
      width: 3px;
      border-radius: 2px;
      background: var(--danger);
    }
    ```
    (Keep `.task-row-high` indented cleanly inside `.list`'s existing horizontal padding so the 3px bar aligns flush with the left edge of row text without clipping card corners.)
  - Keep `<PriorityTag task={t} />` inside `<TaskRowDetails />` so colour is never the sole indicator of priority (WCAG accessibility + Low priority support).

### 5. Web & iPhone Parity

- No `import.meta.env.MODE` checks needed: `src/screens/Tasks.tsx` is shared between the Web PWA and the iPhone Capacitor build.
- Keep `src/lib/tasks.ts` pure (no DOM imports) so backend/MCP/shared callers remain unaffected.
- Verify Light (`:root`) and Dark (`:root[data-theme='dark']`) contrast for active `High` filter chip, `Move to Today` pill, Undo bar, segmented counts, and high-priority row bars.

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/tasks.test.ts`**:
   - `taskFilterChips`: returns `[]` when tasks have no categories and no high-priority items; includes `All` + `High` + sorted unique categories (case-deduplicated) when present; omits `High` when only categories exist; omits categories when only `High` exists.
   - `matchesTaskFilter` & `sameTaskFilter`: `null` matches everything; `{ kind: 'priority', value: 'high' }` matches only high-priority tasks; `{ kind: 'category', value: 'Home' }` matches `'Home'` and `'home'` (trimmed) and excludes other/uncategorized tasks.
   - `movableOverdueTasks`: includes ordinary overdue tasks and unbooked House maintenance jobs; excludes booked House jobs (`bookingState: 'booked'`), waiting tasks, completed tasks, and undated tasks.

### UI & Visual verification

- Run `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone`.
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`) at **375×812** and **390×844** in **both Light and Dark themes**, comparing directly against `./mockup.png`:
  - Verify `<TaskSearch />` is gone on phone Tasks (still present on desktop `TasksDesktop`), global `<SearchButton />` still works, and `Upcoming N` / `Waiting N •` / `Done` fit cleanly at 375px.
  - Verify tapping `High` or a category chip filters groups, updates group counts, disables drag-to-reorder while filtered, and tapping again or `All` restores all tasks + drag-to-reorder.
  - Verify `OVERDUE · N` displays `Move to Today`; tapping moves visible non-booked overdue tasks to `Today`, shows the 8-second Undo bar, and tapping `Undo` restores their original due dates.
  - Verify open High-priority rows show the 3px left red bar and NO checkboxes exist on phone task rows; swipe right (Done) and swipe left (Tomorrow/Next day) still work cleanly.

## Build Order

Three vertical issues (to be broken out under `issues/`), each independently deployable and verifiable:

1. **Segmented counts and quick Priority/Category filter chips** (`issues/01-segmented-counts-and-filter-chips.md`): `taskFilterChips`/`matchesTaskFilter`/`sameTaskFilter`, live counts + `Done` label in the segmented switch, remove duplicate `<TaskSearch />` on phone, add `.task-filters` strip and filtered empty state.
2. **Group counts and Overdue "Move to Today" rescue with Undo** (`issues/02-group-counts-and-overdue-rescue.md`, after 01): `movableOverdueTasks`, `{group} · {count}` headers, `Move to Today` pill on Overdue (excluding booked House jobs), and 8-second Undo banner.
3. **High-priority left accent bar on swipe-only phone rows** (`issues/03-high-priority-row-accent-bar.md`, after 01): `.task-row-high` 3px `--danger` accent bar in Light & Dark themes while preserving swipe-only completion (no checkboxes) and drag-to-reorder.

02 and 03 both depend only on 01 and can be built in either order (or in parallel).

## Out of Scope

- Changing the floating 7-tab `TabBar` (`src/components/TabBar.tsx`).
- Adding checkboxes or tappable completion rings to phone task rows (phone tasks stay swipe-only).
- Modifying desktop Tasks (`src/desktop/TasksDesktop.tsx`), desktop `<TaskSearch />`, or `TaskSheet` / `AddTaskSheet`.
- Changing any Amplify backend, DynamoDB schema, or Lambda code.
