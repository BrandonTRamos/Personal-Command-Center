# 01: Segmented counts and quick Priority/Category filter chips

**Spec:** `.scratch/tasks-redesign/spec.md` (sections 1 and 2, stories 1 to 6). Visual reference: `.scratch/tasks-redesign/mockup.png` (and original concept `.scratch/tasks-redesign/concept.png`).

**What to build:** Add live counts and a compact `Done` label to the phone Tasks segmented switch, remove the duplicate `<TaskSearch />` input on phone Tasks (`src/screens/Tasks.tsx`), and add a scrollable single-pick Priority & Category filter chip bar, matching `.scratch/tasks-redesign/mockup.png`.

- **Segmented switch live counts (`src/screens/Tasks.tsx`, `src/index.css`):** Keep `<div className="segmented three" role="group" aria-label="Filter">` with inline muted counts (`.seg-count`, `font-variant-numeric: tabular-nums`) on `Upcoming` (`open.length` when `> 0`) and `Waiting` (`waiting.length` when `> 0`, keeping `.bf-tab-dot` and sr-only text when `followUps > 0`), and shorten `Completed` → `Done` on phone (still calling `onLoadCompleted()`) so all three segments fit cleanly on one line at 375px.
- **Remove duplicate `<TaskSearch />` on phone:** Remove `query` state and `<TaskSearch value={query} onChange={setQuery} />` from `src/screens/Tasks.tsx` (keep `src/components/TaskSearch.tsx` and desktop `src/desktop/TasksDesktop.tsx` untouched; global `<SearchButton />` remains in `.screen-top-actions`).
- **Pure filter helpers (`src/lib/tasks.ts`):** Export `TaskQuickFilter`, `TaskFilterChip`, `taskFilterChips(tasks)`, `matchesTaskFilter(task, filter)`, and `sameTaskFilter(a, b)` (pure, zero DOM). `taskFilterChips` inspects the active tab's tasks (`open` / `waiting` / completed), returns `[]` when there are neither categories nor High-priority tasks, else returns `All`, optional `High` (`tone: 'danger'`), and sorted unique categories from `taskCategories(tasks)`.
- **Quick filter chip strip (`.task-filters`):** Render horizontally scrollable single-pick chips (`role="group" aria-label="Filter tasks"`, `aria-pressed`, hidden scrollbar, `32px` visual height with `::after` vertical expansion to ≥ 44px touch target). Tapping an active chip or `All` clears back to `null`; switching tabs resets `quickFilter` to `null`. Active default/category chips use `var(--ink)` / `var(--on-ink)`; `High` uses `var(--danger-bg)` / `var(--danger)` inactive and `var(--danger)` / high-contrast `--on-danger` active (Light `#ffffff`, Dark `#1b0907`). Keep `ReorderList` enabled only when `filter === 'upcoming' && quickFilter === null`, and show a clean empty state with a `Show all` button if a filter yields 0 tasks.
- **Scope guardrails:** Keep the existing 7-tab `TabBar`, desktop `TasksDesktop.tsx`, and swipe-only phone task rows (no checkboxes) untouched.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `taskFilterChips`, `matchesTaskFilter`, and `sameTaskFilter` in `src/lib/tasks.ts` handle empty/no-metadata lists, `All`, `High`, and case-insensitive categories, with unit tests in `src/lib/tasks.test.ts`
- [x] Phone `Tasks.tsx` segmented switch shows `Upcoming <N>`, `Waiting <N>` (plus follow-up dot when `followUps > 0`), and `Done`, fitting cleanly with zero wrap at 375px width
- [x] Duplicate `<TaskSearch />` is removed from phone `Tasks.tsx` (still present in `src/desktop/TasksDesktop.tsx`), and global `<SearchButton />` stays working in `.screen-top-actions`
- [x] `.task-filters` renders `All`, optional `High`, and sorted categories, hides completely when a tab has no categories or High-priority tasks, toggles back to `All` on re-tap, and resets when switching tabs
- [x] Drag-to-reorder (`ReorderList`) works on unfiltered `Upcoming` and pauses automatically while a filter chip is active; an empty filtered result offers a working `Show all` button
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/tasks-redesign/mockup.png`
- [x] `AGENTS.md` (Tasks section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Built on `t3/tasks-redesign` and shipped in PR #95 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/95).
