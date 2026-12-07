# 01: Live header and Seasonal Rhythm hero with folded setup pill

**Spec:** `.scratch/house-redesign/spec.md` (sections 1 and 2, stories 1 and 2). Visual reference: `.scratch/house-redesign/mockup.png` (Light & Dark headers and `.house-hero` cards, Legends #1 and #2; original concept `.scratch/house-redesign/concept.png`). Target UI files: `src/screens/House.tsx`, `src/lib/houseView.ts` (new, pure), `src/lib/houseView.test.ts` (new), `src/house.css`.

**What to build:** Replace the static header copy and date-only hero in `src/screens/House.tsx` with a compact live-status header, a real Spring/Fall seasonal rhythm progress bar derived from the active maintenance groups, and a folded `"N jobs need a first date →"` pill inside `.house-hero` (removing the buried bottom `.house-setup` card).

- **Pure helpers (`src/lib/houseView.ts` — zero DOM / zero AWS imports):**
  - Export `houseSummary(groups: MaintenanceGroup[], sections: ReturnType<typeof maintenanceSections>): string`:
    - Empty (`!groups.length`): `'27-job home maintenance checklist'`.
    - Otherwise joins `${activeCount} active ${activeCount === 1 ? 'job' : 'jobs'}` with the highest-priority second part: `${needs} needs a date` / `${needs} need dates` (when `needsScheduling > 0`), else `${overdue} overdue`, else `${dueToday} due today`, else `'All scheduled'`.
  - Export `SeasonalRhythm` (`{ label: string; done: number; total: number; percent: number }`) and `seasonalRhythm(groups: MaintenanceGroup[], today: string): SeasonalRhythm | null`:
    - Spring cycle (months `03`–`08` of year `y`): active non-archived `Spring` jobs, counting each job done if `group.history` has a `doneAt` in `${y}-01-01`..`${y}-08-31` (matches `SEASON_LEAD_DAYS = 90` before Apr 1).
    - Fall cycle (months `09`–`12` → `fallYear = y`; months `01`–`02` → `fallYear = y - 1`): active non-archived `Fall` jobs, counting each job done if `group.history` has a `doneAt` in `${fallYear}-07-01`..`${fallYear + 1}-02-29`.
    - Honest counts from real data (the frozen checklist has **5** Spring and **5** Fall jobs—never hard-code `7`).
    - Fallback when 0 active jobs match the current season: return `{ label: 'Schedule coverage', done: scheduled, total: active.length, percent }` (or `null` when 0 active jobs exist).
- **Compact live header (`src/screens/House.tsx`, `src/house.css`):**
  - Keep existing phone `< More` back button (`.more-back`, `!desktop && onBack`) and do not modify `src/components/TabBar.tsx`.
  - Drop `<div className="house-eyebrow"><span />Your home</div>` and static `<p>A little upkeep. Fewer surprises.</p>`; render `<h1 ref={titleRef}>Home care</h1>` + `<p className="house-sub">{houseSummary(groups, sections)}</p>`.
  - Upgrade `.house-add` (`+` circle button beside `<SearchButton />`) to solid primary fill (`background: var(--ink); color: var(--on-ink); border-color: transparent;`, ≥ 44×44 touch area):
    - On `view === 'home'`: `aria-label="Add home fact"`, opens `setEditingFact('new')`.
    - On other views (when `groups.length > 0`): `aria-label="Schedule maintenance"`, switches to `checklist` with `filter = sections.needsScheduling.length > 0 ? 'needs' : 'active'`.
- **Seasonal Rhythm Hero + Folded Setup Pill (`src/screens/House.tsx`, `src/house.css`):**
  - Inside `.house-hero` (dark-radar surface `--brief-bg` / `--brief-border` / `--brief-text` / `--brief-label`):
    - Top rhythm row (when `rhythm !== null`): uppercase `{rhythm.label} · {rhythm.done} of {rhythm.total} done` + right `{rhythm.percent}%` in `var(--brief-clear-done)` (`tabular-nums`), followed by a `5px` rounded progress bar (`role="progressbar"`, fill in `var(--icon-green)`).
    - Attention headline (`h2`) and concise sub-line (`1 overdue · Also in Today and Tasks`, or `27 active jobs · Next up …` when caught up).
    - When `sections.needsScheduling.length > 0`, render a folded tappable `<button type="button" className="house-setup-pill">` (`<CalendarIcon size={14} /> {n} {n === 1 ? 'job needs' : 'jobs need'} a first date →`, ≥ 44px touch height via `::after`) inside `.house-hero` that jumps to `Checklist → Needs scheduling`.
    - Remove the separate bottom `.house-setup` button from `Upcoming` and clean up unused `.house-setup` CSS.
- **Scope guardrails:** Strictly House screen only (`src/screens/House.tsx`, `src/lib/houseView.ts`, `src/house.css`). Do not change `TabBar.tsx`, `More.tsx`, any sheet/modal, or any backend/MCP code.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `houseSummary` and `seasonalRhythm` in `src/lib/houseView.ts` cover empty, Spring/Fall cycles (including Jan–Feb trailing Fall and early completions within 90 days), 0%/60%/100% progress, archived-season fallback, and singular/plural copy, with unit tests in `src/lib/houseView.test.ts`
- [x] `src/screens/House.tsx` removes the static eyebrow/tagline, renders live `houseSummary`, keeps `< More` back nav on phone, and renders solid context-aware `+` beside `<SearchButton />`
- [x] `.house-hero` renders the accessible `role="progressbar"` seasonal rhythm bar, concise headline/sub-line, and folded `"N jobs need a first date →"` pill (≥ 44px touch height); the old bottom `.house-setup` card is removed
- [x] Checked visually in demo mode (`VITE_DEMO=1`, after checklist import) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/house-redesign/mockup.png`
- [x] `AGENTS.md` (House section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Done in PR #105 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/105), with the code review fixes.
