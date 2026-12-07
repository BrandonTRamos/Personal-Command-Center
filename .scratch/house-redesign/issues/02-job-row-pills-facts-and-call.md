# 02: Scannable job rows with pills, inline Home Fact hint, and 1-tap vendor Call

**Spec:** `.scratch/house-redesign/spec.md` (sections 1 and 2, stories 3, 4, and 5). Visual reference: `.scratch/house-redesign/mockup.png` (Light & Dark job rows, Overdue / Booked / Agent booking / Waiting / DIY-Pro pills, inline `Filter 16×25×1` & `Rheem 50 gal gas` hints, circular green Call button, Legend #3; original concept `.scratch/house-redesign/concept.png`). Target UI files: `src/screens/House.tsx`, `src/lib/houseView.ts`, `src/lib/houseView.test.ts`, `src/house.css`.

**What to build:** Upgrade House job rows across `Upcoming` and `Checklist` from plain stacked `<small>` lines into scannable rows with semantic status/booking/DIY-Pro pills, a concise inline Home Fact hint (or booked/usual vendor name) in the metadata line, and an accessible 1-tap `tel:` Call button for rows whose vendor has a phone number.

- **Pure row helpers (`src/lib/houseView.ts` — zero DOM / zero AWS imports):**
  - Export `rowCallVendor(group: MaintenanceGroup, vendors: Vendor[]): Vendor | null`:
    - Returns `null` if `group.archived || !group.current`.
    - Returns `null` if `isToBook(group.current) && group.current.booker === 'agent'` (agent is arranging it, so show chevron `›` instead of prompting Brandon to call).
    - Resolves `bookingVendorOf(group.current, vendors) ?? usualVendorOf(group, vendors)` and returns it only when `vendor.phone?.trim()` is non-empty.
  - Export `rowHomeFactHint(task: Task, facts: HomeFact[]): string | null`:
    - Reads `factsForArea(facts, task.maintenanceArea)`.
    - Skips bare boolean `'Yes'` / `'No'` values; prefers the fact whose `label` / `value` shares the most ≥ 4-char non-stopword keywords with `task.title`, falling back to `areaFacts[0]` only when the area has a single non-boolean fact (prevents unrelated facts in multi-fact areas from leaking onto other jobs).
    - Formats compactly (`"Furnace filter size"` + `"16×25×1"` → `"Filter 16×25×1"`; longer values like `"Rheem 50 gal gas, installed 2019"` capped cleanly on a word boundary to ≤ 28 chars).
  - Export `rowMetaLine(group: MaintenanceGroup, vendors: Vendor[], facts: HomeFact[]): { base: string; fact: string | null }`:
    - On rows with a booked/usual vendor name: `base` includes `area · frequency · vendorName` and `fact: null` so single-line metadata stays uncluttered at 375px.
    - Otherwise: `base` is `area · frequency` and `fact` is `rowHomeFactHint(task, facts)`.
  - Export `HousePillTone` (`'over' | 'booked' | 'agent' | 'wait' | 'neutral'`), `HousePill`, and `rowStatusPills(group: MaintenanceGroup, today: string, now: Date): HousePill[]`:
    - Produces crisp pills in priority order: `Archived` / `Scheduling next…`; `Overdue · <date>` (`over`, kept even if `To book` or `Booked` is also set so overdue urgency is never hidden); `Booked · <appointmentLabel>` (`booked`, check icon); `<bookingBy || 'Agent'> booking` (`agent`, spark icon) or `To book` (`wait`); `Due today` (`wait`) / `Due <date>` (`neutral`) / `Needs date` or `Needs interval` (`neutral`); `Waiting …` (`wait`, via `waitingLabel`/`followUpLabel`); and `task.maintenanceWho` (`DIY`, `Pro`, or mixed imported label, `neutral`).
- **Accessible split row & token-based pill styling (`src/screens/House.tsx`, `src/house.css`):**
  - Never nest `<a href>` inside `<button>`. Render each job row as `<div className="house-row" data-selected={selected?.id === task.id}>` containing:
    - `<button type="button" className="house-row-main" onClick={() => openGroup(group)}>` holding title, `.house-row-meta` (with emphasized `<em className="house-row-fact">`), `.house-pills`, and `{!callVendor && <ChevronRightIcon size={17} />}`.
    - Sibling `{callVendor && <a href={phoneHref(callVendor.phone!)} className="house-call-btn" aria-label={`Call ${callVendor.name}, ${callVendor.phone}`}><PhoneIcon size={16} /></a>}` (36px visual circle with ≥ 44×44 touch target).
  - Style pills strictly with CSS tokens from `src/index.css` (`--danger` / `--danger-bg`, `--ok` + `--status-tint` / `--badge-ink-share`, `--status-shipped` purple tint for `agent`, `--busy` amber/orange tint for `wait` / `To book`, `--chip` for `neutral`) so all four status tones remain distinct and ≥ 4.5:1 contrast in both Light and Dark themes.
- **Scope guardrails:** Keep `MaintenanceDetails.tsx`, `MaintenanceSheet.tsx`, `HomeFactSheet.tsx`, `VendorSheet.tsx`, and all backend/MCP files untouched.

**Infrastructure:** none.

**Blocked by:** 01 (`issues/01-header-and-seasonal-rhythm-hero.md`)

**Status:** done

- [x] `rowCallVendor`, `rowHomeFactHint`, `rowMetaLine`, and `rowStatusPills` in `src/lib/houseView.ts` handle all booking, overdue, waiting, DIY/Pro, vendor-phone, and Home Fact matching edge cases, with unit tests in `src/lib/houseView.test.ts`
- [x] `src/screens/House.tsx` renders accessible non-nested `.house-row` containers (`<button className="house-row-main">` + sibling `<a className="house-call-btn" href="tel:...">`) across `Upcoming` and `Checklist`
- [x] `src/house.css` styles `.house-pills`, `.house-pill[data-tone=...]`, `.house-row-fact`, and `.house-call-btn` (≥ 44×44 touch target) using only CSS tokens with distinct tones in both Light and Dark themes
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/house-redesign/mockup.png` (Booked + Call button on Chimney check, Agent booking + chevron on AC service, inline `Filter 16×25×1` on air filter)
- [x] `AGENTS.md` (House section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Done in PR #105 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/105), with the code review fixes.
