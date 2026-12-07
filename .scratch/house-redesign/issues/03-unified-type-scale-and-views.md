# 03: Unified type scale across Upcoming, Checklist, History, Home, and Desktop

**Spec:** `.scratch/house-redesign/spec.md` (section 2, story 6). Visual reference: `.scratch/house-redesign/mockup.png` (Legend #4 and overall Light & Dark typography/spacing; original concept `.scratch/house-redesign/concept.png`). Target UI files: `src/screens/House.tsx`, `src/house.css`.

**What to build:** Bring all four House views (`Upcoming`, `Checklist`, `History`, `Home`) on both phone and desktop onto the app's unified 15px title / 12.5px metadata type scale, add uppercase tracked section headings (red `OVERDUE`), show live counts on `Checklist` filter chips, and polish `History` and `Home` rows while preserving desktop's sticky two-column `MaintenanceDetails` layout.

- **Unified type scale & section headers (`src/house.css`, `src/screens/House.tsx`):**
  - Raise row titles (`.house-row strong`, `.house-fact strong`, vendor names, `History` titles) from `13px` → **`15px`** (`font-weight: 700`, `line-height: 1.35`).
  - Raise row metadata (`.house-row-meta`, `.house-row-body > span`, `.house-fact-label`, vendor services/notes, `History` date/area line) from `11px` → **`12.5px`** (`line-height: 1.4`).
  - Upgrade `.house-tabs` segmented control buttons (`Home | Upcoming | Checklist | History`) from `12px` → `13px`, `font-weight: 700`, ensuring ≥ 44px touch height without clipping at 375px.
  - Style section headings on `Upcoming`, `Checklist`, and `History` (`.house-group > h2`) in the app's uppercase tracked style (`12px`, `font-weight: 800`, `text-transform: uppercase`, `letter-spacing: 0.06em`, `color: var(--text-2)`), adding `data-overdue="true"` on the `Overdue` section heading so it renders in `var(--danger)` matching `./mockup.png`.
  - Keep `Home` view's `Home profile` and `Vendors` section headings cleanly aligned with their right-aligned `Add fact` / `Add vendor` ghost pill buttons (≥ 44px touch height).
- **Checklist filter chips with live counts (`src/screens/House.tsx`, `src/house.css`):**
  - Upgrade `.house-filters` to compact pill chips matching `.task-filters` / `.note-filters` (`All active <n>`, `Needs dates <n>`, `Archived` or `Archived <n>` when > 0), active chip filled in `var(--ink)` / `var(--on-ink)`, with ≥ 44px touch height (`min-height` or `::after` hitbox).
- **History & Home view polish (`src/screens/House.tsx`, `src/house.css`):**
  - `History` rows: render the green checkmark inside a subtle circular `--ok`-tinted badge (`24px`), display `15px` title + `12.5px` completion date/area/who line, and render `serviceSummary(task)` (`Acme Heating · $120.00` or `You`) in a clean `.house-pill` chip.
  - `Home` view (`Home profile` + `Vendors`): apply the unified `15px` / `12.5px` scale to fact rows and vendor cards, keep `HomeFactSheet`, `VendorSheet`, `ConfirmDeleteSheet`, tap-to-call / tap-to-email pills, and `Usual vendor for` job buttons intact with ≥ 44px touch targets.
- **Desktop parity (`desktop = true`, `1280×900`):**
  - Verify `.house-desktop .house-layout` (`minmax(0, 1fr) 350px`) and sticky `.house-detail-panel` (`MaintenanceDetails`) align cleanly with the updated header, hero, section headings, and row heights (no clipping, no horizontal overflow at 1200px or 1280px, and clean single-column fallback below 1200px).
- **Scope guardrails:** House screen & `src/house.css` only. Do not alter `MaintenanceDetails.tsx` forms/controls, other screens, `TabBar.tsx`, or backend code.

**Infrastructure:** none.

**Blocked by:** 02 (`issues/02-job-row-pills-facts-and-call.md`)

**Status:** done

- [x] Row titles (`15px`), metadata (`12.5px`), and segmented tabs (`13px`) are unified across `Upcoming`, `Checklist`, `History`, and `Home` in `src/house.css` with zero hard-coded colors
- [x] Section headers on `Upcoming`, `Checklist`, and `History` use uppercase tracked styling with red `OVERDUE` (`data-overdue="true"`) matching `.scratch/house-redesign/mockup.png`
- [x] `Checklist` filter chips show live counts (`All active`, `Needs dates`, `Archived`) with `--ink`/`--on-ink` active styling and ≥ 44px touch height
- [x] `History` rows show circular `--ok` check badges and `.house-pill` service summaries; `Home` profile facts and Vendor cards use the unified type scale with all sheets and contact links intact
- [x] Checked visually in demo mode (`VITE_DEMO=1`) across all 4 views (`Home`, `Upcoming`, `Checklist`, `History`) at 375×812, 390×844, and 1280×900 in both Light & Dark themes against `.scratch/house-redesign/mockup.png`
- [x] `AGENTS.md` (House section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Done in PR #105 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/105), with the code review fixes.
