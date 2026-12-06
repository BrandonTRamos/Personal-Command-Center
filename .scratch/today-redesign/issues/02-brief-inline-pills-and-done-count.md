# 02: Direct Brief inline pills, inline snooze, and live done count

**Spec:** `.scratch/today-redesign/spec.md` (section 3, stories 7 to 10). Visual reference: `.scratch/today-redesign/mockup.png` (Light default pills, Dark expanded snooze strip, Legend #3).

**What to build:** Surface `Make task` and `Snooze` directly on each phone brief item in `src/screens/Today.tsx`, expand snooze choices inline instead of opening `BriefActionSheet`, and show the live cleared count in `BriefHead`, matching `.scratch/today-redesign/mockup.png`.

- **Live `doneCount` in `BriefHead` (`src/components/BriefParts.tsx`):** Render the `N done ✓` indicator on the right of `.brief-head` whenever `doneCount > 0` (not only when `count === 0`). Keep the existing green-edged slim bar (`data-clear="true"`) and `--brief-clear-done` tint when all clear, and use `--brief-label` while items remain.
- **Compact snooze chip labels (`src/lib/briefActions.ts`):** Add `shortLabel` (`'1h'`, `'6 PM'`, `'Tomorrow 8 AM'`) to each option returned by `snoozeOptions(now)` while preserving existing `label` and `until` fields.
- **Phone Brief rows (`src/screens/Today.tsx` & `src/index.css`):**
  - Remove `.brief-num`, `<BriefMore />`, and `<BriefActionSheet />` from phone `Today.tsx` (keep `BriefMore` and `BriefActionSheet` exported from `BriefParts.tsx` for `src/desktop/TodayDesktop.tsx`).
  - Add subtle `var(--brief-rule)` dividers under `.brief-head` (when items exist) and between `.brief-list li` items, and style `.app .brief-check input` as a circle (`border-radius: 50%`) on the right.
  - Render a single wrapping `.brief-actions` row inside `.brief-body`:
    - **Default (`snoozeId !== b.id`):** agent `<BriefLinks links={b.links} />` (if any) + `Make task` button (1-tap immediate `makeTask(b.id)`, covered by existing 8s `BriefUndo`) + `Snooze` button (`aria-expanded={false}`, sets `snoozeId = b.id`, only one row open at a time).
    - **Expanded (`snoozeId === b.id`):** inline `role="group" aria-label={`Snooze: ${b.text}`}` strip rendering every entry from `snoozeOptions(now)` (visible `shortLabel`, accessible `aria-label={o.label}`) plus a cancel `×` button (`aria-label="Cancel snooze"`). Picking any option calls `snooze(b.id, o.until.toISOString())`, clears `snoozeId`, and triggers the 8s `BriefUndo` bar.
  - Give `.brief-pill` compact visual height (`~28px`) with `::after` vertical hit-area expansion (`inset: -8px 0`) so tap targets reach ≥ 44px without bloating rows.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `snoozeOptions(now)` in `src/lib/briefActions.ts` returns `shortLabel` (`'1h'`, `'6 PM'`, `'Tomorrow 8 AM'`) alongside existing `label` and `until`, with unit tests in `src/lib/brief.test.ts`
- [x] `BriefHead` shows `N done ✓` whenever `doneCount > 0` (both while items remain and when all clear), preserving the slim radar-green `data-clear="true"` state
- [x] Phone `Today.tsx` brief rows drop `.brief-num` and `⋯`, keep circular right-side `BriefCheck`, and render agent `<BriefLinks />` + `Make task` + `Snooze` in one clean wrapping `.brief-actions` row
- [x] Tapping `Make task` immediately creates a task due today and shows the 8-second `BriefUndo` bar; Undo restores the item as before
- [x] Tapping `Snooze` expands `snoozeOptions(now)` inline on that item only (`1h`, optional `6 PM`, `Tomorrow 8 AM`, `×`); picking an option snoozes the item with 8-second Undo, and tapping `×` or another item's `Snooze` collapses it cleanly
- [x] Desktop `TodayDesktop.tsx` continues working unchanged with `BriefMore` and `BriefActionSheet`
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/today-redesign/mockup.png`
- [x] `AGENTS.md` (Today section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments
- 2026-12-06: Built on t3/today-redesign, PR #93.
