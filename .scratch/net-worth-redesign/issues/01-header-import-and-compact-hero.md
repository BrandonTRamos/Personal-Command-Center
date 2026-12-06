# 01: Header CSV import promotion and compact unified hero card

**Spec:** `.scratch/net-worth-redesign/spec.md` (sections 1 and 2, stories 1 to 6). Visual reference: `.scratch/net-worth-redesign/mockup.png` (both phones, Legends #1 and #2; original concept `.scratch/net-worth-redesign/concept.png`).

**What to build:** Promote `"Import from Fidelity"` into the Net worth header, pair `< More` with `<SearchButton />` in a slim phone top bar so all 3 header icon buttons fit cleanly at 375px, and compact the Net worth figure, inline `3M | 1Y | All` switch, directional change line, area-filled chart, Assets/Debts tiles (with debt-to-assets ratio), merged Asset Allocation bar, and `History starts` footer into one hero card—pulling the first Account group above the fold on phone and refining desktop cleanly.

- **Upload icon & header layout (`src/components/Icons.tsx`, `src/screens/NetWorth.tsx`, `src/networth.css`):**
  - Export `UploadIcon` in `src/components/Icons.tsx`.
  - On phone (`!desktop`), render `<div className="nw-top-bar">` pairing `< More` (when `onBack` is passed) on the left with global `<SearchButton />` on the right (`44×44px`), keeping Search at the top right of the screen.
  - In `.nw-head-actions` (both phone and desktop), render left-to-right: **Import from Fidelity** (`icon-btn outline`, `aria-label="Import from Fidelity"`, `title="Import from Fidelity"`, available even when `count === 0`, wired to the hidden `<input data-testid="fidelity-file" />`), **Hide amounts** (when `count > 0`, adding `aria-pressed={hidden}` and `data-active={hidden || undefined}` active styling), and **New account** (`icon-btn solid` `+`). Use `gap: 6px` on phone so `3 × 44px + 12px` leaves ample room for `"Net worth"` without wrapping at 375px.
  - Remove the full-width `.nw-import-btn` block from `.nw-overview`, keeping `importNote` (error `role="alert"` / success `role="status"`) visible right below the hero card (or empty state when `count === 0`).
- **Pure helpers (`src/lib/netWorth.ts`, `src/lib/netWorthChart.ts` — zero DOM):**
  - In `src/lib/netWorth.ts`: export `KIND_SHORT_LABELS` / `kindShortLabel(kind)` (`Retire`, `Inv`, `Cash`, `Prop`, `Debt`) and `debtRatioLabel(assets, debts)` (returns `null` when `assets <= 0 || debts <= 0`, else `` `${Math.round((debts / assets) * 100)}% ratio` ``).
  - In `src/lib/netWorthChart.ts`: add `shortLabel` (`3M`, `1Y`, `All`) to `PERIODS`; keep `changeLine` intact for existing callers/tests and export `ChangeDirection`, `HeroChange`, and `heroChange(change, today, hidden)` producing compact directional text (`▲ $12,400 (+2.5%) · since Dec 1, 2025`, `▼ ...`, `No change · since ...`, masked to `••••` when `hidden = true`) with natural-word `ariaLabel` via `changeLine`.
- **Compact unified hero card (`src/screens/NetWorth.tsx`, `src/components/NetWorthChart.tsx`, `src/networth.css`):**
  - Drop the redundant `"Today"` eyebrow inside `.nw-figure`.
  - Render `.nw-hero-header`: `.nw-hero-top` places `<strong className="nw-figure-amount">` (`34px` phone / `40px` desktop) beside the compact `.nw-periods-mini` switch (`3M | 1Y | All`, `aria-label={p.label}`, `aria-pressed`, `::after` hit-area expansion to ≥ 44px; omitted when `points.length <= 1`); place `.nw-change` full-width directly underneath `.nw-hero-top` so it never wraps (`data-dir={hidden ? 'flat' : change.direction}`, using `--ok`, `--danger`, and `--text-2` for flat/hidden so negative changes never leak color when hidden).
  - In `NetWorthChart.tsx`: keep the line stroke in `var(--text)` (never green in dark mode), add a subtle vertical `<linearGradient>` SVG area fill below `.nw-line` (using `useId()`, tinted by `tone?: 'up' | 'down' | 'flat'`, neutral `--text` when hidden/flat), and tighten `.nw-plot` height to `110px` on phone (`136px` desktop) while keeping scrubbing, crosshair, right-gutter labels, start/end dates, and keyboard stepping intact.
  - In `.nw-totals`: show `Debts · 37% ratio` (via `debtRatioLabel`) when both Assets and Debts are positive; keep the ratio visible under `Hide amounts` (percentage only, zero `$`).
  - Merge `KindBar` inside `.nw-figure` directly below `.nw-totals` (`8px` rounded bar + compact wrapping legend using `kindShortLabel` on phone with full `aria-label` and `kindLabel` on desktop; keep `.nw-bar` and `.nw-key-share` classes intact), followed by the existing slim `History starts` footer button (`min-height: 44px`).
- **Scope guardrails:** Keep the existing 7-tab `TabBar`, Kind groups with subtotals, Closed list, and all sheets (`AccountSheet`, `FidelityReviewSheet`, `NetWorthStartDateSheet`) untouched. Never show dollar figures outside `NetWorth.tsx`.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `debtRatioLabel`, `kindShortLabel`, `PERIODS[].shortLabel`, and `heroChange` are implemented as pure helpers with unit tests in `src/lib/netWorth.test.ts` and `src/lib/netWorthChart.test.ts` (keeping `changeLine` backwards-compatible)
- [x] Phone `.nw-top-bar` pairs `< More` with `<SearchButton />`, and `.nw-head-actions` holds `Import from Fidelity` (`UploadIcon`, available even at 0 accounts), `Hide amounts` (with `aria-pressed` / active styling), and `+` at 44×44px without wrapping `"Net worth"` at 375px
- [x] Full-width `Import from Fidelity` button is removed from `.nw-overview`, while `importNote` success/error messages remain visible below the hero card (and empty state)
- [x] Unified hero card renders inline `3M | 1Y | All` beside the Net worth figure, full-width single-line directional `.nw-change` (neutral under `Hide amounts`), 110px phone / 136px desktop area-filled chart (`--text` stroke preserved), `Debts · N% ratio` tile, merged `KindBar`, and slim `History starts` footer—bringing the first Account group above the fold on 390×844
- [x] `Hide amounts` shows zero `$` characters anywhere on `.net-worth` (keeping ratios, Kind shares, chart line, and dates visible)
- [x] `scripts/net-worth-browser-check.mjs` is updated for the compact change line, debt ratio, and header CSV import button and passes at 390px and 1280px in Light & Dark themes
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/net-worth-redesign/mockup.png`
- [x] `AGENTS.md` (Net worth section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: Built in PR #97 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/97). Review fixes: the Hide amounts button no longer sets `aria-pressed` (its label already says what a tap will do), the period pills have 44×44 touch targets, and the change line gives screen readers words ("amount hidden" while amounts are hidden).
