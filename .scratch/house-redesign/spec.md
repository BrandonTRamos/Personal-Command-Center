# House (Home care) screen improvements

**Status:** draft

## Visual Reference & Target Files

Implementing agents should inspect both screenshots and the target UI/logic files below before changing code.

### Authoritative Visual Target (Light & Dark + Component States)

![House redesign visual reference (Light and Dark themes)](./mockup.png)

### Original Concept Screenshot

![Original House improvement concept](./concept.png)

### Primary Source Files to Build Towards

- **Screen (shared phone + desktop):** `src/screens/House.tsx`
- **Pure House presentation & rhythm helpers (new or in `src/lib/maintenance.ts`):** `src/lib/houseView.ts` (pure, zero DOM/AWS imports: `houseSummary`, `seasonalRhythm`, `rowCallVendor`, `rowHomeFactHint`, `rowStatusPills`) + `src/lib/houseView.test.ts`
- **Existing domain helpers (read-only reuse, keep exports intact):** `src/lib/maintenance.ts` (`maintenanceGroups`, `maintenanceSections`, `maintenanceHistory`, `maintenanceStatus`, `maintenanceDate`, `usualVendorOf`, `jobsUsingVendor`, `DEFAULT_ANCHORS`), `src/lib/booking.ts` (`isBooked`, `isToBook`, `appointmentLabel`, `bookingVendorOf`), `src/lib/homeFacts.ts` (`factsForArea`, `homeFactGroups`), `src/lib/vendors.ts` (`phoneHref`, `emailHref`, `sortVendors`), `src/lib/waiting.ts` (`isWaiting`, `waitingLabel`, `followUpLabel`), `src/lib/serviceDetails.ts` (`serviceSummary`)
- **Styles:** `src/house.css` (and reuse existing tokens in `src/index.css`; do not hard-code colors)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual target** for layout, spacing, Light/Dark theme tokens, and component states (live header, seasonal rhythm hero + folded setup pill, structured booking/status/DIY-Pro pills, inline Home Fact hint, 1-tap vendor Call button, and unified typography).
> - **Scope is strictly the House (`Home care`) screen** (`src/screens/House.tsx`, `src/house.css`, and pure helpers in `src/lib/`). Do not modify `TabBar.tsx`, `More.tsx`, `Notes.tsx`, `Orders.tsx`, `Aws.tsx`, `MaintenanceDetails.tsx`, `HomeFactSheet.tsx`, `VendorSheet.tsx`, or any Amplify backend / MCP tool.
> - Three intentional repository invariants where `./mockup.png` supersedes `./concept.png`:
>   1. **Shipped 5-tab `TabBar` + `< More` back nav:** House is reached from `More` on phone (`Today | Calendar | Tasks | Briefings | More`, with `More` active). Keep the existing `< More` (`.more-back`) button in `src/screens/House.tsx` and do not touch `src/components/TabBar.tsx`.
>   2. **Honest seasonal counts from real `maintenance.json` data:** The frozen 27-job checklist has **5 Spring jobs** and **5 Fall jobs** (not 7). Compute seasonal progress directly from active non-archived seasonal `MaintenanceGroup`s (`3 of 5 done · 60%`, `5 of 5 done · 100%`), never hard-coded numbers.
>   3. **Distinct semantic pill tones in both themes:** Use `--danger` / `--danger-bg` for Overdue, `--ok` tint for Booked and the 1-tap Call button, `--status-shipped` purple tint for Agent booking (`✦ House agent booking`), `--busy` amber/orange tint for Waiting and user-owned `To book`, and `--chip` for neutral due dates and `DIY` / `Pro` labels—so Booked (green) and Waiting (amber) never collide in Dark mode.

## Problem Statement

The House (`Home care`) screen (`src/screens/House.tsx`, `src/house.css`) already has a solid maintenance engine (27-job checklist, seasonal anchors, booking state, waiting state, Home profile facts, Vendors, and permanent service history), but four UI issues make it harder to scan and act on than the redesigned Tasks, Notes, Briefings, and Net Worth screens:

1. **Static header and buried setup callout.** The header spends vertical space on a decorative `"Your home"` eyebrow and static `"A little upkeep. Fewer surprises."` tagline instead of live counts, while the `"N Need a first date"` card (`.house-setup`) sits all the way at the bottom of `Upcoming` beneath every dated job.
2. **Hero gives no seasonal rhythm feedback.** `.house-hero` currently shows only today's calendar date and a generic headline, missing a tangible sense of how far along Brandon is in the current Spring or Fall home-care cycle.
3. **Dense, low-contrast job rows hide booking status, Home Facts, and vendor calling.** Every job row stacks up to four small `11px` text lines (`area · frequency · who`, due date, booking summary, waiting line) with no visual pills, never surfaces matching Home Facts (like `16×25×1` furnace filter size) on the row, and forces tapping into `MaintenanceSheet` just to call a booked or usual vendor.
4. **Undersized type scale.** `src/house.css` uses `13px` titles and `11px` metadata/status text across `Upcoming`, `Checklist`, `History`, and `Home`, making House look cramped compared to the `15px` titles and `12.5px`–`13px` metadata used across the rest of the app.

## Solution

Refresh `src/screens/House.tsx` and `src/house.css` (phone + desktop) backed by pure, unit-tested view helpers in `src/lib/houseView.ts` with zero backend, schema, or sheet/modal changes:

- **Compact live header:** Remove the `"Your home"` eyebrow and static tagline; render a live `houseSummary` subtitle (`"27 active jobs · 4 need dates"` / `"27 active jobs · All scheduled"`), keep `< More` back nav on phone, and upgrade the header `+` button to solid `--ink` (`aria-label="Add home fact"` on the `Home` view; `"Schedule maintenance"` jumping to `Checklist` → `needs` when undated jobs exist, else `active`, on other views).
- **Seasonal Rhythm Hero + Folded Setup Pill:** Add a pure `seasonalRhythm(groups, today)` calculation driving a Spring/Fall progress bar inside `.house-hero` (`FALL RHYTHM · 3 OF 5 DONE · 60%`), paired with a concise attention headline and a folded tappable `"N jobs need a first date →"` pill inside the hero (removing the buried bottom `.house-setup` card).
- **Scannable Job Rows (Pills, Inline Home Fact & 1-Tap Call):** Replace raw `<small>` lines with structured `.house-pills` (`Overdue`, `✓ Booked`, `✦ House agent booking`, `To book`, `Waiting`, `Due …`, and `DIY / Pro`), surface a concise matching Home Fact inline in the meta row when relevant (`Filter 16×25×1`, `Rheem 50 gal gas`), and render a direct circular `tel:` Call button on open rows whose booked or usual vendor has a phone number (excluding rows where an agent is currently arranging the booking).
- **Unified Type Scale (All 4 Views + Desktop):** Raise row titles to `15px`, metadata to `12.5px`, and section headers to the app's uppercase tracked `.group-head` style across `Upcoming`, `Checklist`, `History`, and `Home`, while adding live counts on `Checklist` filter chips and preserving `.house-desktop`'s two-column sticky `MaintenanceDetails` layout.

## User Stories

### Header & Seasonal Rhythm Hero

1. As Brandon, I want the `Home care` header to immediately tell me how many active jobs I have and how many still need dates (rather than a static tagline), with a clear solid `+` action and `< More` back link on phone.
2. As Brandon, I want the `Upcoming` hero card to show a real seasonal rhythm progress bar for the current Spring or Fall cycle (`FALL RHYTHM · 3 OF 5 DONE · 60%`) and fold the `"4 jobs need a first date →"` button directly inside the hero so I can jump straight to undated jobs without scrolling to the bottom.

### Scannable Job Rows, Inline Facts & 1-Tap Vendor Call

3. As Brandon, I want each job row to display color-coded pills for booking state (`✓ Booked · Wed, Dec 9 · 9 AM`, `✦ House agent booking`, `To book`), overdue/due status, waiting state, and `DIY / Pro`, so I can scan `Upcoming` and `Checklist` in a glance.
4. As Brandon, I want a job row to surface a relevant Home Fact from its area (such as `16×25×1` on the air filter job or `Rheem 50 gal gas` on the water heater job) and its booked/usual vendor name right in the metadata line.
5. As Brandon, I want a 1-tap circular Call button directly on job rows that have a booked or usual vendor with a phone number (when I'm the one who may need to call, not while an agent is arranging it), without opening the details sheet first.

### Unified Typography & Multi-View Consistency

6. As Brandon, I want `Upcoming`, `Checklist`, `History`, and `Home` (on both phone and desktop) to use the same crisp `15px` title / `12.5px` meta type scale and uppercase tracked section headers as Tasks, Briefings, and Orders.

## Implementation Decisions

### 1. Pure House View Helpers (`src/lib/houseView.ts` — zero DOM / zero AWS imports)

Reference: Light & Dark phones and Legends #1–#3 in `./mockup.png`.

Create `src/lib/houseView.ts` with pure, thoroughly tested helpers consumed by `src/screens/House.tsx`:

```ts
export type SeasonalRhythm = {
  /** e.g. "Spring rhythm" or "Fall rhythm", or "Schedule coverage" if no active seasonal jobs exist. */
  label: string
  done: number
  total: number
  /** Integer 0–100. */
  percent: number
}

export type HousePillTone = 'over' | 'booked' | 'agent' | 'wait' | 'neutral'
export type HousePill = {
  id: string
  label: string
  tone: HousePillTone
  /** Optional leading icon hint for the UI ('check' | 'spark'). */
  icon?: 'check' | 'spark'
}
```

- **`houseSummary(groups: MaintenanceGroup[], sections: ReturnType<typeof maintenanceSections>): string`:**
  - If `!groups.length`, returns `'27-job home maintenance checklist'`.
  - Computes `activeCount = groups.filter((g) => !g.archived).length`, `needs = sections.needsScheduling.length`, `due = sections.overdue.length + sections.today.length`.
  - Part 1: `${activeCount} active ${activeCount === 1 ? 'job' : 'jobs'}`.
  - Part 2:
    - If `needs > 0`: `${needs} ${needs === 1 ? 'needs a date' : 'need dates'}`.
    - Else if `sections.overdue.length > 0`: `${sections.overdue.length} overdue`.
    - Else if `due > 0`: `${due} due today`.
    - Else: `'All scheduled'`.
  - Joins with `' · '` (e.g. `'27 active jobs · 4 need dates'`, `'27 active jobs · All scheduled'`).

- **`seasonalRhythm(groups: MaintenanceGroup[], today: string): SeasonalRhythm | null`:**
  - Determines the current seasonal half from `today` (`YYYY-MM-DD`, month `m = Number(today.slice(5, 7))`, year `y = Number(today.slice(0, 4))`):
    - **Spring cycle** (`m >= 3 && m <= 8`): `season = 'Spring'`, `label = 'Spring rhythm'`, completion window `start = '${y}-01-01'` (covers up to `SEASON_LEAD_DAYS = 90` before Apr 1) through `end = '${y}-08-31'`.
    - **Fall cycle** (`m >= 9` → `fallYear = y`; `m <= 2` → `fallYear = y - 1`): `season = 'Fall'`, `label = 'Fall rhythm'`, completion window `start = '${fallYear}-07-01'` (covers up to 90 days before Oct 1) through `end = '${fallYear + 1}-02-29'`.
  - Filters `seasonal = groups.filter((g) => !g.archived && (g.current ?? g.root).maintenanceFrequency === season)`.
  - If `seasonal.length > 0`:
    - Counts `done = seasonal.filter((g) => g.history.some((h) => !!h.doneAt && h.doneAt >= start && h.doneAt <= end)).length`.
    - Returns `{ label, done, total: seasonal.length, percent: Math.round((done / seasonal.length) * 100) }`.
  - Fallback if all seasonal jobs for this half were archived (`seasonal.length === 0`):
    - Let `active = groups.filter((g) => !g.archived)`. If `!active.length`, return `null`.
    - Count `scheduled = active.filter((g) => !!g.current?.due || g.pending).length`.
    - Return `{ label: 'Schedule coverage', done: scheduled, total: active.length, percent: Math.round((scheduled / active.length) * 100) }`.

- **`rowCallVendor(group: MaintenanceGroup, vendors: Vendor[]): Vendor | null`:**
  - Returns `null` if `group.archived || !group.current`.
  - If `isToBook(group.current) && group.current.booker === 'agent'`, returns `null` (an agent is currently arranging it, so the row shows `›` rather than prompting Brandon to call).
  - Resolves `vendor = bookingVendorOf(group.current, vendors) ?? usualVendorOf(group, vendors)`.
  - Returns `vendor && vendor.phone?.trim() ? vendor : null`.

- **`rowHomeFactHint(task: Task, facts: HomeFact[]): string | null`:**
  - Calls `areaFacts = factsForArea(facts, task.maintenanceArea)`. If `!areaFacts.length`, returns `null`.
  - Tokenizes `task.title` into lowercase alphanumeric words of length ≥ 4 (excluding common stop words: `the`, `and`, `for`, `with`, `your`, `from`, `that`, `this`, `check`, `test`, `clean`, `look`, `make`, `sure`, `around`, `when`, `have`, `into`, `every`, `about`, `most`, `more`).
  - Scores each fact by how many of those keywords appear in `${fact.label} ${fact.value}` (case-insensitive).
  - Picks the highest-scoring fact with score > 0; if none score > 0 and `areaFacts.length === 1` (e.g. a dedicated area like `Plumbing / water heater`), uses `areaFacts[0]`; otherwise returns `null` so unrelated facts in multi-fact areas never clutter the row.
  - Formats compactly:
    - If `fact.value` is short and self-explanatory (≥ 8 chars, e.g. `Rheem 50 gal gas, installed 2019` → trimmed before `, installed` or truncated to ≤ 28 chars) or `fact.label` starts with a clear noun (`Furnace filter size` + `16×25×1` → shortens `"Furnace filter size"` → `"Filter 16×25×1"` or keeps `${label}: ${value}` capped at 32 chars with `'…'`). Specifically:
      - If `fact.value.length <= 12` (e.g. `'16×25×1'`, `'Yes'`), ignore boolean `'Yes'`/`'No'` unless helpful — actually skip pure `'Yes'`/`'No'` values from row meta hints (those belong in details, not row meta!), and for short non-boolean values (like `'16×25×1'`), combine the last meaningful word before `'size'` or the trimmed label + value (e.g. if `label` ends with `'size'`, strip `'size'` and keep last word or whole label; simpler & deterministic: `${label.replace(/\s+size$/i, '').split(/\s+/).slice(-1)[0]} ${value}` when `label` ends with `size` → `"Filter 16×25×1"`, else `${label}: ${value}` capped at 32 chars with `'…'`).
      - If `fact.value.length > 12`, take `fact.value` (capped at 28 chars on a word boundary with `'…'`, e.g. `'Rheem 50 gal gas…'`).

- **`rowMetaLine(group: MaintenanceGroup, vendors: Vendor[], facts: HomeFact[]): { base: string; fact: string | null }`:**
  - `task = maintenanceOpenTask(group)`
  - Resolves vendor name (`!group.archived && group.current ? (bookingVendorOf(group.current, vendors) ?? usualVendorOf(group, vendors))?.name : undefined`).
  - Builds `parts = [task.maintenanceArea, task.maintenanceFrequency, vendorName].filter(Boolean)` (omitting `maintenanceFrequency` only if both `vendorName` and `fact` are present, or keeping `area · frequency` + either `vendorName` or `fact` so the single-line meta never crowds at 375px!). Specifically:
    - If `vendorName`: `base = [task.maintenanceArea, task.maintenanceFrequency, vendorName].filter(Boolean).join(' · ')`, `fact = null` (vendor context takes priority on vendor-backed rows, matching `./mockup.png`: `Fireplace / chimney · Fall · Chimney Sweeps` and `Heating & cooling · Spring · Pine State HVAC`).
    - Else: `base = [task.maintenanceArea, task.maintenanceFrequency].filter(Boolean).join(' · ')`, `fact = rowHomeFactHint(task, facts)` (matching `./mockup.png`: `Heating & cooling · Monthly · Filter 16×25×1` and `Plumbing / water heater · Yearly · Rheem 50 gal gas`).

- **`rowStatusPills(group: MaintenanceGroup, today: string, now: Date): HousePill[]`:**
  - `task = maintenanceOpenTask(group)`
  - `pills: HousePill[] = []`
  - **1. Archived / Pending:**
    - If `group.archived`: push `{ id: 'archived', label: 'Archived', tone: 'neutral' }`.
    - Else if `group.pending`: push `{ id: 'pending', label: 'Scheduling next…', tone: 'wait' }`.
  - **2. Open occurrence status & booking:**
    - `info = maintenanceStatus(group, today)`
    - Short date helper: `shortDate(due, today)` → `"Dec 1"` (or `"Dec 1, 2027"` if year ≠ `today`'s year).
    - If `info.status === 'overdue'`: push `{ id: 'overdue', label: 'Overdue · ' + shortDate(task.due!, today), tone: 'over' }`.
    - If `isBooked(task)`: push `{ id: 'booked', label: 'Booked · ' + appointmentLabel(task, today), tone: 'booked', icon: 'check' }`.
    - Else if `isToBook(task)`:
      - If `task.booker === 'agent'`: push `{ id: 'booking', label: (task.bookingBy || 'Agent') + ' booking', tone: 'agent', icon: 'spark' }`.
      - Else: push `{ id: 'booking', label: 'To book', tone: 'wait' }`.
    - Else if `info.status === 'due_today'`: push `{ id: 'due', label: 'Due today', tone: 'wait' }`.
    - Else if `info.status === 'due_soon'` || `info.status === 'later'`: push `{ id: 'due', label: 'Due ' + shortDate(task.due!, today), tone: 'neutral' }`.
    - Else if `info.status === 'needs_scheduling'`: push `{ id: 'due', label: task.maintenanceFrequency === 'Every few years' && !task.repeat ? 'Needs interval' : 'Needs date', tone: 'neutral' }`.
  - **3. Waiting pill (open, non-archived):**
    - If `!group.archived && group.current && isWaiting(group.current)`:
      - Label: `${waitingLabel(group.current, now)}${group.current.followUp ? ' · ' + followUpLabel(group.current.followUp, now) : ''}` (trimmed neatly, e.g. `Waiting on Plumber`).
      - Push `{ id: 'waiting', label, tone: 'wait' }`.
  - **4. DIY / Pro pill:**
    - If `task.maintenanceWho`: push `{ id: 'who', label: task.maintenanceWho, tone: 'neutral' }`.
  - Returns `pills`.

### 2. Header, Hero & View Polish (`src/screens/House.tsx`, `src/house.css`)

Reference: both phones and Legends #1–#4 in `./mockup.png`.

- **Header (`src/screens/House.tsx`):**
  - Keep `<button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}><ChevronLeftIcon size={20} />More</button>` on phone (`!desktop && onBack`).
  - Remove `<div className="house-eyebrow"><span />Your home</div>` and static `<p>A little upkeep. Fewer surprises.</p>`.
  - Render `<h1 ref={titleRef}>Home care</h1>` + `<p className="house-sub">{houseSummary(groups, sections)}</p>`.
  - Primary `+` circle button (`.house-add`, `background: var(--ink); color: var(--on-ink); border-color: transparent;`, 44×44 touch area via button dimensions or `::after`):
    - When `view === 'home'`: `aria-label="Add home fact"`, `onClick={() => setEditingFact('new')}`.
    - Otherwise (when `groups.length > 0`): `aria-label="Schedule maintenance"`, `onClick={() => { setView('checklist'); setFilter(sections.needsScheduling.length > 0 ? 'needs' : 'active') }}`.
  - Keep `<SearchButton />` beside `+`.

- **Seasonal Rhythm Hero (`src/screens/House.tsx`, `src/house.css`):**
  - Inside `view === 'upcoming'`, `.house-hero` uses `--brief-bg`, `--brief-border`, `--brief-text`, `--brief-label`, `--radius` (`16px`), `padding: 16px 18px`:
    1. When `rhythm = seasonalRhythm(groups, today)` is non-null:
       - Top row (`.house-rhythm-head`): uppercase tracked label `{rhythm.label} · {rhythm.done} of {rhythm.total} done` + right percentage `{rhythm.percent}%` in `var(--brief-clear-done)` (`#7fe3ae`, tabular numerals).
       - Progress bar (`.house-rhythm-track`, `height: 5px; border-radius: 999px; background: rgba(255,255,255,0.14);` with `.house-rhythm-fill` in `var(--icon-green)` `#34c77b` and `role="progressbar" aria-valuenow={rhythm.percent} aria-valuemin={0} aria-valuemax={100} aria-label={rhythm.label}`).
    2. Headline `<h2>`:
       - `dueCount > 0`: `${dueCount} ${dueCount === 1 ? 'job needs' : 'jobs need'} attention`
       - Else if `sections.coming.length > 0`: `'Your next jobs are lined up.'`
       - Else if `sections.needsScheduling.length > 0`: `'Start with a first date.'`
       - Else: `'Your home, on your schedule.'`
    3. Concise sub-line `<p>`:
       - `dueCount > 0`: `${[sections.overdue.length && `${sections.overdue.length} overdue`, sections.today.length && `${sections.today.length} due today`].filter(Boolean).join(' · ')} · Also in Today and Tasks`
       - Else if `sections.coming.length > 0`: `${active.length} active jobs · Next up ${appointmentLabel(sections.coming[0].current!, today).split(' · ')[0]}` (or `maintenanceDate`)
       - Else: `${active.length} active ${active.length === 1 ? 'job' : 'jobs'}`
    4. Folded setup pill inside `.house-hero` whenever `sections.needsScheduling.length > 0`:
       - `<button type="button" className="house-setup-pill" onClick={() => { setView('checklist'); setFilter('needs') }}><CalendarIcon size={14} />{sections.needsScheduling.length} {sections.needsScheduling.length === 1 ? 'job needs' : 'jobs need'} a first date →</button>`
       - Styled with translucent dark-surface pill (`background: rgba(255,255,255,0.12); color: var(--brief-text); border-radius: 999px; padding: 7px 12px; font-size: 12.5px; font-weight: 700; position: relative;` with `::after { inset: -6px 0; }` for ≥ 44px touch height).
       - **Remove** the old separate bottom `.house-setup` card completely.

- **Rich Job Row Accessibility & Layout (`src/screens/House.tsx`, `src/house.css`):**
  - Never nest `<a>` inside `<button>`. Render each row as `<div key={group.id} className="house-row" data-selected={selected?.id === task.id}>`:
    - `<button type="button" className="house-row-main" onClick={() => openGroup(group)}>` containing:
      - `<span className="house-row-body">`
        - `<strong>{task.title}</strong>` (`15px`, `font-weight: 700`, `line-height: 1.35`)
        - `<span className="house-row-meta">{meta.base}{meta.fact && <> · <em className="house-row-fact">{meta.fact}</em></>}</span>` (`12.5px`, `color: var(--text-2)`, single-line ellipsis on narrow viewports or clean wrap; `.house-row-fact` in `font-style: normal; font-weight: 650; color: var(--text)`)
        - `<span className="house-pills">{pills.map(...)}</span>`
      - `{!callVendor && <ChevronRightIcon size={17} />}`
    - `{callVendor && <a href={phoneHref(callVendor.phone!)} className="house-call-btn" aria-label={`Call ${callVendor.name}, ${callVendor.phone}`}><PhoneIcon size={16} /></a>}`
      - `.house-call-btn`: circular `36px` visual button inside a `44×44` tap target (via padding/pseudo-element), `background: color-mix(in srgb, var(--ok) var(--status-tint), var(--card))`, `color: color-mix(in srgb, var(--ok) var(--badge-ink-share), var(--text))` (or high-contrast `--ok` token blend matching `More` badges for ≥ 4.5:1 in Light & Dark!).
  - Semantic pill styles (all token-based, zero hard-coded hex colors):
    - `.house-pill`: `background: var(--chip); color: var(--text-2); font-size: 11.5px; font-weight: 700; padding: 3px 8px; border-radius: 7px;`
    - `[data-tone='over']`: `background: var(--danger-bg); color: var(--danger);`
    - `[data-tone='booked']`: `background: color-mix(in srgb, var(--ok) var(--status-tint), var(--card)); color: color-mix(in srgb, var(--ok) var(--badge-ink-share), var(--text));`
    - `[data-tone='agent']`: `background: color-mix(in srgb, var(--status-shipped) var(--status-tint), var(--card)); color: color-mix(in srgb, var(--status-shipped) var(--badge-ink-share), var(--text));`
    - `[data-tone='wait']`: `background: color-mix(in srgb, var(--busy) var(--status-tint), var(--card)); color: color-mix(in srgb, var(--busy) var(--badge-ink-share), var(--text));`

- **Section Headings, Checklist Chips, History, Home & Desktop Parity (`src/screens/House.tsx`, `src/house.css`):**
  - Uppercase tracked section headings on `Upcoming`, `Checklist`, and `History` (`.house-group > h2`: `font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-2);`; add `data-overdue="true"` on the `Overdue` heading so it renders in `var(--danger)`). Keep `Home` view's `Home profile` and `Vendors` headings clean with their right-aligned `Add fact` / `Add vendor` pill buttons.
  - `Checklist` filter buttons (`.house-filters`): pill chips with live counts (`All active 27`, `Needs dates 4`, `Archived 0` — or `Archived` when 0), active pill filled in `var(--ink)` / `var(--on-ink)`, min 44px touch height.
  - `History` rows: raise title to `15px`, meta to `12.5px`, service summary to a compact `.house-pill` (`Acme Heating · $120.00` or `You`), and put the checkmark inside a subtle green circular badge (`24px`, `--ok` tint).
  - `Home` view (`Home profile` & `Vendors`): raise `.house-fact strong` and vendor name to `15px`, `.house-fact-label` and vendor services to `12.5px`; preserve all existing `HomeFactSheet`, `VendorSheet`, `ConfirmDeleteSheet`, tap-to-call/email pills, and `Usual vendor for` job buttons unchanged.
  - Desktop (`desktop = true`): keep `.house-desktop .house-layout` (`minmax(0, 1fr) 350px`) and sticky `.house-detail-panel` (`MaintenanceDetails`); all new hero, row pill, inline fact, and Call button styles work cleanly inside `.house-feed`.

### 3. Web & iPhone Parity

- Zero `import.meta.env.MODE` branching needed: `src/screens/House.tsx`, `src/lib/houseView.ts`, and `src/house.css` are shared identically between Web PWA and iPhone Capacitor builds.
- Keep `src/lib/houseView.ts` pure (no DOM, no AWS imports).
- Use only CSS tokens in `src/index.css` / `src/house.css` (no hard-coded hex values).

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/houseView.test.ts`:**
   - `houseSummary`: empty checklist message; active + needs dates (singular/plural); overdue when 0 need dates; due today; all scheduled.
   - `seasonalRhythm`:
     - Spring window (Mar–Aug): counts only active Spring jobs completed in that Spring window (including early completions within 90 days before Apr 1, e.g. Feb); ignores archived Spring jobs and Fall jobs.
     - Fall window (Sep–Dec of year `Y`, and Jan–Feb of year `Y+1` tracking Fall `Y`): counts active Fall jobs completed from Jul 1 of `fallYear` onward; handles `0 of 5` (0%), `3 of 5` (60%), `5 of 5` (100%).
     - Fallback when all jobs for the active season are archived: returns `Schedule coverage` ratio; returns `null` when 0 active jobs exist.
   - `rowCallVendor`: returns booked vendor with phone; falls back to usual vendor with phone; returns `null` when archived, when vendor has no phone, or when `bookingState === 'to_book' && booker === 'agent'`.
   - `rowHomeFactHint` & `rowMetaLine`: matches `"Furnace filter size"` (`16×25×1`) onto `"Check the heating/cooling air filter"` → `"Filter 16×25×1"`; omits `"Furnace filter size"` on `"Air conditioning service"` when a vendor name is present or no keyword matches in a multi-fact area; surfaces single-fact area `"Rheem 50 gal gas"` on `"Flush the water heater"`; skips bare `"Yes"`/`"No"` values.
   - `rowStatusPills`: verifies Overdue, Booked (with appointment label & check icon), Agent booking (`✦ House agent booking`), User `To book`, Waiting (with follow-up), Due today / Due date, Needs date / Needs interval, Archived, Pending, and DIY/Pro/mixed labels—including combined Overdue + To book.

### UI & Visual verification

- Run `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone`.
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`, after importing the 27-job checklist) at **375×812**, **390×844**, and **1280×900** in **both Light and Dark themes**, comparing directly against `./mockup.png`:
  - Verify `< More` back button, `More` active in 5-tab bar, live header count (`27 active jobs · …`), and solid `+` button.
  - Verify `.house-hero` renders the real 5-job seasonal rhythm bar, attention headline, and folded `"N jobs need a first date →"` pill (no duplicate bottom `.house-setup` card), and tapping the pill opens `Checklist → Needs scheduling`.
  - Verify `Chimney check` shows `✓ Booked …` green pill + `Pro` + 1-tap circular Call button (`tel:` link, not nested inside `<button>`), `Air conditioning service` shows `✦ House agent booking` purple pill + `Pro` + chevron, and an air-filter row surfaces `Filter 16×25×1` inline.
  - Verify `Checklist` (filter chips with counts), `History` (15px titles, service pills), `Home` (15px Home profile facts & Vendors, `+` opens Add fact), and desktop split view (`1280×900`) all render cleanly with ≥ 44px touch targets and ≥ 4.5:1 text contrast in both themes.

## Build Order

Three vertical issues under `issues/`, each independently deployable and verifiable:

1. **Live header & Seasonal Rhythm hero with folded setup pill** (`issues/01-header-and-seasonal-rhythm-hero.md`): pure `houseSummary` and `seasonalRhythm` helpers + unit tests in `src/lib/houseView.ts`, compact live header (removing static eyebrow/tagline, solid context-aware `+`), and upgraded `.house-hero` progress bar + folded `"N jobs need a first date →"` pill (removing the bottom `.house-setup` card).
2. **Scannable job rows: pills, inline Home Fact hint & 1-tap vendor Call** (`issues/02-job-row-pills-facts-and-call.md`, after 01): pure `rowCallVendor`, `rowHomeFactHint`, `rowMetaLine`, and `rowStatusPills` helpers + unit tests, accessible split `.house-row` (`<button>` + sibling `<a href="tel:">`), color-coded semantic pills, and inline area Home Fact hints across `Upcoming` and `Checklist`.
3. **Unified type scale across Upcoming, Checklist, History, Home & Desktop** (`issues/03-unified-type-scale-and-views.md`, after 02): upgrade `src/house.css` to the 15px title / 12.5px meta scale, uppercase tracked section headers (red `OVERDUE`), live counts on `Checklist` filter chips, refreshed `History` checkmark/service pills, `Home` profile/vendor typography polish, and desktop 2-column visual QA in Light & Dark themes.

## Out of Scope

- Changing `TabBar.tsx`, `More.tsx`, `Notes.tsx`, `Orders.tsx`, `Aws.tsx`, or any other screen.
- Changing `MaintenanceDetails.tsx`, `MaintenanceSheet.tsx`, `MaintenanceBooking.tsx`, `MaintenancePostpone.tsx`, `MaintenanceWaiting.tsx`, `HomeFactSheet.tsx`, or `VendorSheet.tsx`.
- Adding a `"Create custom job"` flow in the app (jobs continue to come from the 27-job checklist import and MCP `add_house`).
- Changing any Amplify backend, DynamoDB schema (`Task`, `HomeFact`, `Vendor`), cleanup Lambda, or MCP house/home-profile tools.
