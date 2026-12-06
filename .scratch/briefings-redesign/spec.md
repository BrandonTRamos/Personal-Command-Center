# Phone Briefings screen improvements

**Status:** draft

## Visual Reference & Target Files

Implementing agents should inspect both screenshots and the target UI/logic files below before changing code.

### Authoritative Visual Target (Light & Dark + Component States)

![Briefings redesign visual reference (Light and Dark themes)](./mockup.png)

### Original Concept Screenshot

![Original Briefings improvement concept](./concept.png)

### Primary Source Files to Build Towards

- **Phone screen:** `src/screens/Briefings.tsx`
- **Desktop counterpart:** `src/desktop/BriefingsDesktop.tsx` (gains `Mark all read` + optional row previews while preserving its split-pane `splitBriefings` sidebar)
- **Shared UI components:** `src/components/BriefingParts.tsx` (`BriefingRow`, `BriefingHero`, `BriefingCategoryPills`)
- **Pure rules & sync:** `src/lib/briefings.ts` (`briefingPreview`, `featuredBriefing`, `briefingCategoryTabs`, keeping `splitBriefings` intact), `src/lib/briefingSync.ts` (`readAllLocally`)
- **Data hook & cache:** `src/lib/useBriefings.ts` (`markAllRead`, `useBriefingPreviews` reading already-prefetched Cache Storage HTML via `api.load`)
- **Styles:** `src/index.css` (`.bf-*` rules under Briefings)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual target** for layout, spacing, Light/Dark theme tokens, and component states (editorial hero card, `All / News / Film / Social / Personal` category pills, preview rows, and `Mark all read`).
> - Three intentional repository invariants where `./mockup.png` supersedes `./concept.png`:
>   1. **Shipped 5-tab `TabBar` keeps `Briefings` in the bottom bar:** Briefings is a primary bottom tab (`Today | Calendar | Tasks | Briefings | More`, with `Briefings` active; see `more-and-tabbar-redesign`). Do not add a `< More` back button or modify `src/components/TabBar.tsx`.
>   2. **Honest retention label (`Kept for 3 days`):** Always read `KEEP_DAYS` from `src/lib/briefings.ts` (`3` days, matching `KEEP_BRIEFING_DAYS` in `amplify/functions/cleanup/resource.ts`). `"Kept 14 days"` in `./concept.png` was placeholder copy.
>   3. **Include `All` pill beside category pills:** Below the hero card, render `All` (default, showing all remaining briefings except the hero) plus `News`, `Film`, `Social`, `Personal` (and `Other` if present). Picking a specific category shows *every* briefing in that category (including the hero if it matches) so a category tab never appears spuriously empty when its only item is featured in the hero.

## Problem Statement

The Briefings screen (`src/screens/Briefings.tsx`) already delivers agent-published HTML briefings with offline caching, category tabs, and a full-screen reader (`src/components/BriefingReader.tsx`), but four frictions slow down morning triage on 375–390px phones:

1. **No editorial hierarchy for the lead unread briefing.** The newest unread briefing looks identical to a read list row under a generic `Latest` heading—forcing Brandon to tap in blindly to see what a digest actually covers or how long it will take to read.
2. **List rows show only title + source + time (zero preview).** Without a 1–2 line summary snippet or read-time estimate, Brandon cannot triage which briefings are worth reading now versus skipping.
3. **No one-tap way to clear stale unread badges.** Clearing 3–4 unread briefings currently requires opening each one individually into `BriefingReader` and tapping Back.
4. **The `Latest` vs. `rest` split creates empty category tabs.** Because `splitBriefings` slices the top 3 briefings out of the category tabs, tapping `News` or `Film` over a 3-day window often hits `"No other film briefings"` even though a Film briefing is sitting right above it.

## Solution

Elevate the phone Briefings screen into a scannable editorial digest without changing the Amplify backend, DynamoDB schema (`Briefing` / `BriefingBody`), MCP `publish_briefing` tool, or bottom `TabBar`:

- **Client-side preview snippet & read-time extraction (zero schema changes):** Because `src/lib/useBriefings.ts` already prefetches every kept briefing's HTML into `briefingCache` (`loadBriefingPage`), extract a clean plain-text `deck` and ~220 wpm `readMinutes` estimate purely on the client via `briefingPreview(html, title)` in `src/lib/briefings.ts`—gracefully omitted while a page is still loading.
- **Editorial Hero Card (`BriefingHero`):** Feature the newest unread briefing (or newest overall when all are read) on the app's signature dark-radar card surface (`--brief-bg`, `--brief-border`, `--brief-text`, `--brief-label`), displaying category + unread badge, read-time estimate, headline, 2-line deck, agent/timestamp, and `Read →` affordance.
- **Unified `All` + Category pill filter & preview rows:** Replace the `Latest` / `rest` split on phone with `All | News | Film | Social | Personal` (+ `Other` if present) pill filters with unread dots, and enhance `BriefingRow` with top-aligned unread dots, 1–2 line preview snippets, muted styling on read titles, and compact read-time in the meta line.
- **One-tap `"Mark all read"` (phone & desktop):** Add offline-safe `readAllLocally` in `src/lib/briefingSync.ts` and `markAllRead()` on `BriefingsApi`, surfacing a `"Mark all read"` pill beside `<SearchButton />` whenever `unread > 0` (and in `BriefingsDesktop.tsx`'s header).

## User Stories

### Editorial Hero Card & Previews

1. As Brandon, I want the newest unread briefing (or newest overall once caught up) elevated as an editorial dark hero card with its category, read-time estimate, 2-line preview deck, and `Read →` CTA, so that I immediately know what today's lead digest covers before tapping.
2. As Brandon, I want list rows below the hero to show a 1–2 line plain-text preview snippet and compact read-time (`· 2 min`) derived from the already-cached HTML, so that I can triage briefings quickly without extra network requests or backend changes.
3. As Brandon, I want read briefings to visually recede (lighter weight/opacity title, no unread dot) while unread briefings stay crisp and bold with top-aligned dots.

### Category Pills & Triage

4. As Brandon, I want `All` selected by default below the hero card (showing every other briefing grouped by `Today`, `Yesterday`, `Mon, Oct 19` without duplicating the hero), plus `News`, `Film`, `Social`, `Personal` (and `Other` if present) pills with unread dots.
5. As Brandon, I want tapping a specific category pill (e.g. `News`) to show every briefing in that category—even if one is featured in the hero—so that a category never looks empty while it has briefings.

### One-Tap "Mark all read"

6. As Brandon, I want a `"Mark all read"` button in the header whenever `unread > 0` (disappearing automatically at 0 unread), so that I can clear unread badges across the Briefings list and bottom tab bar in one tap—even while offline, syncing automatically when back online.

## Implementation Decisions

### 1. Client-Side Preview & Feed Helpers (`src/lib/briefings.ts` — zero DOM / zero AWS imports)

Reference: hero deck/read-time, category pills, and row previews in `./mockup.png`.

Keep all existing exports (including `splitBriefings`, `KEEP_DAYS`, `BRIEFING_CATEGORIES`, `prepareBriefing`, `groupBriefings`) intact for `BriefingsDesktop.tsx` and existing tests. Add:

```ts
export type BriefingPreview = {
  /** Clean plain-text snippet (~160 chars, trimmed on word boundary), empty if no prose. */
  deck: string
  /** Estimated read time at ~220 wpm (min 1), or null if fewer than 20 words. */
  readMinutes: number | null
}

export type BriefingCategoryFilter = 'all' | BriefingCategory | typeof OTHER.id

export type BriefingCategoryTab = {
  id: BriefingCategoryFilter
  label: string
  items: Briefing[]
  unread: number
}
```

- **`briefingPreview(html: string, title?: string): BriefingPreview`:**
  - Pure string extractor (zero DOM / `DOMParser` dependency so Vitest Node environment and SSR/shared contexts run cleanly without executing untrusted scripts):
    1. Strip `<head>...</head>`, `<style>...</style>`, `<script>...</script>`, `<noscript>...</noscript>`, `<svg>...</svg>`, and HTML comments (`<!-- ... -->`) case-insensitively.
    2. If `title` is provided, optionally strip a leading `<h1>`/`<h2>` block whose inner text matches `title` (ignoring case/whitespace/punctuation) so the deck never simply repeats the headline!
    3. Replace block-closing / line-break tags (`</p>`, `</div>`, `</li>`, `</h[1-6]>`, `<br\s*/?>`, `</tr>`) with spaces, strip all remaining `<...>` tags, decode common HTML entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;`, `&mdash;`, `&ndash;`, `&hellip;`, numeric `&#...;` / `&#x...;`), and collapse whitespace.
    4. Count words (`text.split(/\s+/).filter(Boolean).length`): `readMinutes = words >= 20 ? Math.max(1, Math.round(words / 220)) : null`.
    5. Build `deck`: if `text.length <= 160`, return `text`; else slice to 160, backtrack to the last space past index 100 (if any), strip trailing punctuation commas/semicolons, and append `'…'`.
- **`featuredBriefing(list: Briefing[]): Briefing | null`:**
  - Sorts `list` newest-first (`newestFirst`).
  - Returns the newest unread briefing (`!b.readAt`), else the newest briefing overall (`sorted[0]`), else `null` when empty.
- **`briefingCategoryTabs(list: Briefing[], heroId?: string): BriefingCategoryTab[]`:**
  - Sorts `list` newest-first.
  - First tab: `{ id: 'all', label: 'All', items: sorted.filter((b) => b.id !== heroId), unread: ... }`.
  - Next tabs: one per entry in `BRIEFING_CATEGORIES` (`News`, `Film`, `Social`, `Personal`), containing ALL matching briefings in `sorted` (does NOT exclude `heroId`, so tapping `News` always shows every News briefing!). For the unread dot on category pills when viewing `All`, compute `unread` from `items.filter((b) => !b.readAt && b.id !== heroId).length`? Wait: simpler and clearer — `unread` counts ALL unread briefings in that category (`items.filter((b) => !b.readAt).length`), OR excludes `heroId` so the dot on `News` doesn't duplicate the hero's own unread badge when only the hero is unread! Let's specify: `unread` = unread briefings in `items` **excluding `heroId`** when `heroId` is already prominently displayed unread in the hero above (look at the Light phone in `./mockup.png`: `Morning Tech & Markets Digest` is the unread `News` hero, while `Weekend Film & Streaming Picks` is an unread `Film` briefing below → `Film` gets the orange unread dot and `News` stays clean!). That's SO crisp!
  - Append `OTHER` (`Other`) tab only when at least one briefing has no known category (`!b.category || !isBriefingCategory(b.category)`).

### 2. Offline-Safe "Mark all read" (`src/lib/briefingSync.ts`, `src/lib/useBriefings.ts`)

Reference: `Mark all read` pill in Light phone (hidden in Dark phone at 0 unread) and Legend #4 in `./mockup.png`.

- **`readAllLocally(s: BriefingSync, readAt: string): BriefingSync` in `src/lib/briefingSync.ts`:**
  - Iterates over `s.base` (skipping any `id` in `s.deleting`, already `b.readAt`, or already having a matching `pendingRead(s, b)`).
  - Marks all remaining unread briefings as `{ readAt, publishedAt: b.publishedAt, status: 'waiting' }` in `s.reads` (returns `s` unchanged if none were unread).
  - Existing `writePendingReads` and `readsToSend` effects in `useBriefings.ts` automatically persist them to `localStorage` and dispatch `Briefing.update({ id, readAt })` for every newly read briefing—100% offline-safe!
- **`BriefingsApi.markAllRead: () => void` in `src/lib/useBriefings.ts`:**
  - In `useLocalBriefings`: stamps `readAt = new Date().toISOString()` on every unread briefing in `items`.
  - In `useBackendBriefings`: calls `setState((s) => readAllLocally(s, new Date().toISOString()))` when `isBriefingSession(session)`.
- **Preview loader hook (`useBriefingPreviews(briefings: Briefing[], load: (b: Briefing) => Promise<string>): ReadonlyMap<string, BriefingPreview>`):**
  - Lives in `src/lib/useBriefings.ts` (or a small `src/lib/useBriefingPreviews.ts`).
  - Keyed by `${b.id}@${b.publishedAt}`.
  - Loads each briefing's cached/prefetched HTML via `load(b)` (deduplicated by `loadBriefingPage`'s in-memory `pages` map & Cache Storage, so zero duplicate fetches!), extracts `briefingPreview(html, b.title)`, and updates state cleanly while ignoring unmounted/stale resolutions and silently skipping failed loads.

### 3. Editorial Hero, Category Pills, Preview Rows & Header (`src/screens/Briefings.tsx`, `src/components/BriefingParts.tsx`, `src/desktop/BriefingsDesktop.tsx`, `src/index.css`)

Reference: both phones and Legends #1–#4 in `./mockup.png`.

- **Header (`src/screens/Briefings.tsx`):**
  - Keep `<h1>Briefings</h1>` and `{unread ? \`\${unread} unread · \` : ''}Kept for {KEEP_DAYS} days`.
  - In `.screen-top-actions`: render `{unread > 0 && <button type="button" className="bf-mark-all" onClick={api.markAllRead}>Mark all read</button>}` beside `<SearchButton />`.
  - Style `.bf-mark-all` with `height: 32px; padding: 0 12px; border-radius: 999px; background: var(--chip); color: var(--text); font-size: 12px; font-weight: 700; position: relative;` with `::after { inset: -6px 0; }` for ≥ 44px touch height.
  - Also add the same `{unread > 0 && <button type="button" className="btn ghost bf-mark-all-dt" onClick={api.markAllRead}>Mark all read</button>}` to `src/desktop/BriefingsDesktop.tsx`'s `.dt-head`.
- **Editorial Hero Card (`BriefingHero` in `src/components/BriefingParts.tsx`):**
  - Rendered when `hero !== null` as `<button type="button" className="bf-hero" data-unread={!hero.readAt} onClick={() => onOpen(hero.id)}>`.
  - Uses existing dark-radar brief tokens (`background: var(--brief-bg); border: 1px solid var(--brief-border); color: var(--brief-text); border-radius: var(--radius); padding: 14px 16px;`).
  - Top bar:
    - Left badge: unread shows `<span className="bf-hero-dot" aria-hidden="true" />Unread{cat ? \` · \${cat}\` : ''}` in `var(--brief-action)`; read shows `Latest{cat ? \` · \${cat}\` : ''}` in `var(--brief-label)`.
    - Right: `{preview?.readMinutes && <span className="bf-hero-rt">{preview.readMinutes} min read</span>}`.
  - Headline: `<span className="bf-hero-title">{hero.title}</span>` (`18px`, `font-weight: 800`, `-0.02em`).
  - Deck (when `preview?.deck`): `<span className="bf-hero-deck">{preview.deck}</span>` (2-line clamp, `13px`, `var(--brief-label)`).
  - Footer (`.bf-hero-foot`, `border-top: 1px solid var(--brief-rule)`): `<span className="bf-hero-meta"><SparkIcon size={12} />{hero.source} · {day === 'Today' ? \`Today, \${time}\` : \`\${day}, \${time}\`}</span>` on left + `<span className="bf-hero-cta" aria-hidden="true">Read →</span>` on right.
- **Category Pill Strip (`BriefingCategoryPills` in `src/components/BriefingParts.tsx`):**
  - Shown below the hero whenever `briefings.length > 1` (if there's only 1 briefing total, the hero already shows it completely!).
  - Single-line horizontally scrollable pill strip (`.bf-cats`, matching `.task-filters` and `.note-filters`, `role="group" aria-label="Category"`, `::after { inset: -6px 0; }` for ≥ 44px touch height).
  - Each pill renders `t.label` plus `{t.unread > 0 && <><span className="bf-tab-dot" aria-hidden="true" /><span className="sr-only">, {t.unread} unread</span></>}`.
  - Active pill (`aria-pressed="true"`): `background: var(--ink); color: var(--on-ink); border-color: transparent;`.
- **Enhanced Preview Rows (`BriefingRow` in `src/components/BriefingParts.tsx`):**
  - Add optional `preview?: BriefingPreview` prop (so `Briefings.tsx` and `BriefingsDesktop.tsx` can both pass it cleanly; `LatestBriefing` on Today is unchanged).
  - Align `.bf-dot` to the top (`align-self: flex-start; margin-top: 7px;`).
  - Style read titles (`[data-unread='false'] .bf-title`) slightly softer (`font-weight: 600; color: var(--text-2);`) so unread titles stand out immediately.
  - Render `{preview?.deck && <span className="bf-snippet">{preview.deck}</span>}` (2-line clamp, `13px`, `var(--text-2)`).
  - Include `<SparkIcon size={11} />` before `b.source` and `{preview?.readMinutes ? \` · \${preview.readMinutes} min\` : ''}` at the end of `.bf-meta`.
- **Day-Grouped Feed (`src/screens/Briefings.tsx`):**
  - Renders `groupBriefings(activeTab.items, now)` under uppercase `.group-head` headings (`TODAY`, `YESTERDAY`, etc.) with `showCategory={activeTab.id === 'all'}`.
  - When a specific category has 0 items: `<div className="empty">No {activeTab.label.toLowerCase()} briefings yet.</div>`.
  - When `activeTab.id === 'all'` and `activeTab.items.length === 0` (exactly 1 briefing total, shown in hero): omit the pill strip and empty box cleanly.

### 4. Web & iPhone Parity

- No `import.meta.env.MODE` checks needed: `src/screens/Briefings.tsx`, `src/components/BriefingParts.tsx`, and `src/lib/briefings.ts` are shared identically between Web PWA and iPhone Capacitor builds.
- Keep `src/lib/briefings.ts` and `src/lib/briefingSync.ts` pure (zero DOM or AWS imports).
- All colors use CSS tokens in `src/index.css` (`:root` and `:root[data-theme='dark']`).

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/briefings.test.ts`:**
   - `briefingPreview`: strips `<head>`, `<style>`, `<script>`, HTML comments, tags; decodes entities (`&amp;`, `&#39;`, `&nbsp;`, `&mdash;`); omits a leading `<h1>` that duplicates `title`; trims long prose cleanly on word boundary with `'…'`; computes `readMinutes` at ~220 wpm (`null` under 20 words, `>= 1` at 20+ words); returns `{ deck: '', readMinutes: null }` for empty/style-only HTML.
   - `featuredBriefing`: picks newest unread over newer read; falls back to newest read when all are read; returns `null` on empty list.
   - `briefingCategoryTabs`: `All` excludes `heroId`; category tabs include all matching briefings (including `heroId`) while excluding `heroId` from the tab's `unread` dot count; `Other` tab appears only when an uncategorized/unknown briefing exists.
2. **`src/lib/briefingSync.test.ts`:**
   - `readAllLocally`: marks all unread non-deleting briefings as `'waiting'`, skips already-read and pending-read items, ignores deleting items, returns identical state reference when nothing is unread, and feeds `readsToSend` / `readsToSave` cleanly for offline sync.

### UI & Visual verification

- Run `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone`.
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`) at **375×812**, **390×844**, and **1280×900** in **both Light and Dark themes**, comparing directly against `./mockup.png`:
  - Verify `Briefings` stays active in the 5-tab bar (no `< More` button), subtitle reads `Kept for 3 days` (`KEEP_DAYS`), and `Mark all read` appears when `unread > 0` and disappears after tapping (also clearing the `Briefings` tab dot).
  - Verify the editorial hero card displays the newest unread briefing with dark-radar tokens, read-time estimate, 2-line deck, and opens `BriefingReader` on tap.
  - Verify `All` omits the hero duplicate, picking a category shows every briefing in that category, unread dots highlight categories with non-hero unread briefings, and list rows show 1–2 line previews + read-time.
  - Verify `BriefingsDesktop.tsx` still renders its split-pane reader cleanly and its `Mark all read` button works.

## Build Order

Three vertical issues under `issues/`, each independently deployable and verifiable:

1. **Client-side preview extraction & Editorial Hero card** (`issues/01-previews-and-editorial-hero.md`): pure `briefingPreview` and `featuredBriefing` helpers + unit tests, `useBriefingPreviews` hook over prefetched `api.load`, and `BriefingHero` card on `src/screens/Briefings.tsx`.
2. **Unified `All` + Category pill filters & preview list rows** (`issues/02-category-pills-and-preview-rows.md`, after 01): pure `briefingCategoryTabs` + unit tests, `BriefingCategoryPills` strip replacing the `Latest`/`rest` split on phone, and `BriefingRow` 1–2 line previews + read-time + top-aligned unread dots (shared cleanly with desktop).
3. **One-tap `"Mark all read"` (phone & desktop, offline-safe)** (`issues/03-mark-all-read.md`, after 01): pure `readAllLocally` in `src/lib/briefingSync.ts` + unit tests, `markAllRead()` on `BriefingsApi`, and `Mark all read` header action on `src/screens/Briefings.tsx` and `src/desktop/BriefingsDesktop.tsx`.

02 and 03 both depend only on 01 and can be built in either order (or in parallel).

## Out of Scope

- Changing the 5-tab `TabBar` (`src/components/TabBar.tsx`) or moving Briefings into `More` (Briefings explicitly remains in the bottom bar).
- Changing `BriefingReader.tsx`, `BriefingFrame.tsx`, or the iframe CSP/sandbox policy (`prepareBriefing`).
- Changing `KEEP_DAYS` (stays `3` days, matching `KEEP_BRIEFING_DAYS`).
- Changing any Amplify backend, DynamoDB schema (`Briefing` / `BriefingBody`), cleanup Lambda, or MCP `publish_briefing` tool.
