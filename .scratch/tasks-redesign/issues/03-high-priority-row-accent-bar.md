# 03: High-priority left accent bar on swipe-only phone rows

**Spec:** `.scratch/tasks-redesign/spec.md` (section 4, stories 11 and 12). Visual reference: `.scratch/tasks-redesign/mockup.png` (High-priority rows in Light & Dark, Legend #4).

**What to build:** Give open High-priority task rows on phone Tasks (`src/screens/Tasks.tsx`) an instant scannable 3px left `--danger` accent bar while preserving swipe-only completion (no checkboxes) and smooth swipe/drag animations.

- **Preserve swipe-only phone rows (NO checkboxes):** Do not add `<input type="checkbox">` or clickable completion rings on phone `Tasks.tsx`. Keep `<SwipeRow>` (`right: Done/Undo`, `left: Tomorrow/Next day/Open`), `<RowOpen onOpen={() => onOpen(t.id)}>`, `<TaskRowDetails />`, and `<TaskDueTag />` intact.
- **High-priority left accent bar (`.task-row-high`):** Apply `task-row-high` on `<SwipeRow className={...}>` whenever `!t.done && priorityOf(t) === 'high'` (targeting `.swipe-content` directly so the accent bar slides cleanly with the row during swipes and drag-to-reorder). Render a 3px rounded vertical bar (`::before`, `background: var(--danger)`, inset vertically so it aligns cleanly with the row text inside `.card.list`). Keep `<PriorityTag task={t} />` inside `<TaskRowDetails />` as a redundant text cue.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] Open High-priority tasks on phone `Tasks.tsx` render the 3px left `var(--danger)` bar (`.task-row-high`), while Normal, Low, and Done tasks do not
- [x] The accent bar slides smoothly with the row during swipe-right (`Done`), swipe-left (`Tomorrow`/`Next day`/`Open`), and long-press drag-to-reorder without clipping card corners
- [x] Phone task rows have NO checkboxes or tappable completion rings; `<PriorityTag />` remains in `<TaskRowDetails />` for accessible redundancy
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/tasks-redesign/mockup.png`
- [x] `AGENTS.md` (Tasks section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Built on `t3/tasks-redesign` and shipped in PR #95 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/95).
