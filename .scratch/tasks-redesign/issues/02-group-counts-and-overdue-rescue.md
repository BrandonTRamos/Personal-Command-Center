# 02: Group counts and Overdue "Move to Today" rescue with Undo

**Spec:** `.scratch/tasks-redesign/spec.md` (section 3, stories 7 to 10). Visual reference: `.scratch/tasks-redesign/mockup.png` (Light `OVERDUE · 1` + `Move to Today`, Dark Undo banner, Legend #3).

**What to build:** Add item counts to every group header on phone Tasks (`src/screens/Tasks.tsx`) and a one-tap `Move to Today` rescue pill on the `Overdue` group header that safely reschedules visible non-booked overdue tasks to today with an 8-second Undo banner.

- **Pure helper (`movableOverdueTasks` in `src/lib/tasks.ts`):** Export `movableOverdueTasks(items: Task[]): Task[]` (pure, zero DOM, importing `isBooked` from `./booking`) returning open, non-waiting tasks with a `due` date that are NOT booked (`!isBooked(t)`), so bulk rescheduling never silently clears a Booked House job's vendor appointment.
- **Group header counts & layout (`.group-head-row`):** Render every group heading as `{g.name} · {g.items.length}` (e.g. `OVERDUE · 1`, `TODAY · 3`, `TOMORROW · 2`, `FOLLOW UP · 2`) inside a flex `.group-head-row`.
- **Overdue `"Move to Today"` rescue pill:** Shown on the right of `.group-head-row` only when `filter === 'upcoming' && g.name === 'Overdue'` and `movableOverdueTasks(g.items).length > 0` (respecting the active quick filter so hidden tasks are never moved). Styled with `color-mix(in srgb, var(--link) 12%, var(--card))` / `var(--link)` and `::after` hit-area expansion to ≥ 44px touch height.
- **Bulk move + 8-second Undo (`src/screens/Tasks.tsx`):** Tapping `Move to Today` snapshots `{ id, title, due }[]` for every moved task, calls `onReschedule(item.id, today)` for each, and displays an 8-second `role="status"` Undo bar (`Moved “<title>” to Today` for 1 item, `Moved <N> overdue tasks to Today` for 2+) using `.task-undo` styling. Tapping `Undo` restores every snapshotted task's previous `due` date via `onReschedule(item.id, item.due)` and clears the timer cleanly on unmount or re-trigger.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `movableOverdueTasks` in `src/lib/tasks.ts` includes ordinary overdue tasks and unbooked House jobs and excludes booked House jobs (`bookingState: 'booked'`), waiting, completed, and undated tasks, with unit tests in `src/lib/tasks.test.ts`
- [x] Every group header on phone Tasks renders `{g.name} · {g.items.length}` inside `.group-head-row`
- [x] `Move to Today` appears on the `Overdue` group header only when visible non-booked overdue tasks exist, moves only the visible non-booked overdue tasks to today, and never silently unbooks a Booked House job
- [x] Tapping `Move to Today` shows an 8-second `role="status"` Undo bar (`Moved “…” to Today` / `Moved N overdue tasks to Today`) whose `Undo` button restores every moved task's original `due` date
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/tasks-redesign/mockup.png`
- [x] `AGENTS.md` (Tasks section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Built on `t3/tasks-redesign` and shipped in PR #95 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/95).
