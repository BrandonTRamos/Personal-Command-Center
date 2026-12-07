# 02: Unified All + Category pill filters and preview list rows

**Spec:** `.scratch/briefings-redesign/spec.md` (sections 1 and 3, stories 2 to 5). Visual reference: `.scratch/briefings-redesign/mockup.png` (category pill strip + Today/Yesterday preview rows in both phones, Legend #3). Target UI files: `src/screens/Briefings.tsx`, `src/components/BriefingParts.tsx`, `src/desktop/BriefingsDesktop.tsx`, `src/lib/briefings.ts`, `src/index.css`.

**What to build:** Replace phone `Briefings.tsx`'s `Latest` / `rest` split with a unified `All | News | Film | Social | Personal` (+ `Other` if present) pill strip below the hero card, and upgrade `BriefingRow` with 1–2 line plain-text previews, compact read-time, muted read titles, and top-aligned unread dots.

- **Pure category tab helper (`src/lib/briefings.ts` — zero DOM):**
  - Export `BriefingCategoryFilter`, `BriefingCategoryTab`, and `briefingCategoryTabs(list: Briefing[], heroId?: string): BriefingCategoryTab[]` (keeping `splitBriefings` intact for `BriefingsDesktop.tsx`).
  - `All` tab contains all briefings newest-first **excluding `heroId`** so the hero isn't duplicated right below itself.
  - Each category tab (`News`, `Film`, `Social`, `Personal`, plus `Other` only when uncategorized/unknown briefings exist) contains **all** matching briefings in that category (including `heroId` if it matches, so tapping a category never shows a spurious empty state when its only item is featured in the hero), while `unread` counts unread items excluding `heroId` so a category pill dot only fires when unread items sit below the hero.
- **Category pill strip (`BriefingCategoryPills` in `src/components/BriefingParts.tsx`, `src/screens/Briefings.tsx`, `src/index.css`):**
  - Shown below `BriefingHero` whenever `briefings.length > 1`.
  - Horizontally scrollable single-pick pill strip (`.bf-cats`, `role="group" aria-label="Category"`, `::after { inset: -6px 0; }` for ≥ 44px touch height), fitting `All | News | Film | Social | Personal` cleanly on one line at 375px.
  - Active pill (`aria-pressed="true"`): `var(--ink)` / `var(--on-ink)`; inactive pills with `t.unread > 0` show `.bf-tab-dot` + sr-only unread count.
  - Render day-grouped feed (`groupBriefings(activeTab.items, now)`) with `showCategory={activeTab.id === 'all'}`, and `<div className="empty">No {activeTab.label.toLowerCase()} briefings yet.</div>` when a picked category is empty.
- **Enhanced `BriefingRow` (`src/components/BriefingParts.tsx`, `src/index.css`, optional pass-through in `src/desktop/BriefingsDesktop.tsx`):**
  - Add optional `preview?: BriefingPreview` prop (leaving `LatestBriefing` on Today untouched).
  - Top-align `.bf-dot` (`align-self: flex-start; margin-top: 7px;`).
  - Soften read titles (`[data-unread='false'] .bf-title` at weight `600`, `var(--text-2)`) so unread titles stand out cleanly.
  - Render `{preview?.deck && <span className="bf-snippet">{preview.deck}</span>}` (2-line clamp, `13px`, `var(--text-2)`).
  - Include `<SparkIcon size={11} />` before `b.source` and `{preview?.readMinutes ? \` · \${preview.readMinutes} min\` : ''}` in `.bf-meta`.
  - Pass `useBriefingPreviews` into `BriefingsDesktop.tsx`'s `BriefingRow` items as well so desktop sidebar rows stay consistent.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `briefingCategoryTabs` in `src/lib/briefings.ts` excludes `heroId` from `All`, includes all matching briefings in specific category tabs, excludes `heroId` from pill unread counts, and only appends `Other` when needed, with unit tests in `src/lib/briefings.test.ts`
- [x] Phone `Briefings.tsx` renders `BriefingCategoryPills` below `BriefingHero` (omitted when only 1 briefing exists) and groups the active tab's items by day with zero hero duplication on `All`
- [x] `BriefingRow` renders top-aligned unread dots, softer read titles, 2-line preview snippets, spark source icon, and compact read-time when previews are available (gracefully omitted while loading)
- [x] `BriefingsDesktop.tsx` remains split-pane and renders cleanly with optional row previews
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/briefings-redesign/mockup.png`
- [x] `AGENTS.md` (Briefings section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: Done in PR #103 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/103).
