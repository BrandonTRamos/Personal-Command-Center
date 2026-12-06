# Phone More Command Hub & 5-Tab Bar improvements

**Status:** draft

## Visual Reference

Implementing agents should inspect both screenshots below before changing UI code.

### Authoritative Visual Target (Light & Dark + 5-Tab Bar States)

![More Command Hub and 5-tab bar visual reference (Light and Dark themes)](./mockup.png)

### Original Concept Screenshot

![Original More Hub and 5-tab bar concept](./concept.png)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual target** for layout, spacing, Light/Dark tokens, Bento tile states, bottom utility card, and the 5-tab floating `TabBar`.
> - **Critical product decision where `./mockup.png` intentionally overrides `./concept.png`:**
>   1. **Keep `Briefings` in the bottom `TabBar`, move `Notes` (and `House`) into `More`:** Per Brandon's explicit instruction, the 5 mobile tabs are **`Today | Calendar | Tasks | Briefings | More`** (NOT `Notes` in the bar / `Briefings` in More as drawn in `./concept.png`). `Briefings` keeps its unread dot in the bottom bar; `Notes` takes the top-left slot of More's 2×2 Bento grid, and the `More` tab shows the badge dot whenever Notes has unseen research/answers.
>   2. **Inline 1-tap `Appearance` toggle (`Auto | Light | Dark`):** Instead of having both `Notifications & Settings` and `Appearance` open `SettingsSheet`, `Appearance` renders a compact inline `Auto | Light | Dark` segmented control (directly wired to `useThemePref` / `setThemePref`), while `Notifications & Settings` opens `SettingsSheet` and shows live device push state (`Push on ›` / `Push off ›`).
>   3. **Honest `Calendar sync` row (no duplicate SW/build polling):** Row 3 shows live calendar sync status via `useSyncNow(sync)` + `syncNowLabel(sync, now, …)` and triggers `syncNow()` on tap. App version updates continue to be handled cleanly by `<UpdateBanner />` (Web PWA) and `<BuildBanner />` (iPhone Capacitor) without duplicating service-worker or native bridge polling.
>   4. **Strict privacy & cost invariants:**
>      - **Zero Net worth dollar amounts on `More`:** The Net worth Bento tile displays only account count and stale status (`9 accounts · Amounts hidden here`, `1 stale`), never any dollar figure.
>      - **Zero live AWS Cost Explorer calls on `More`:** The AWS Bento card reads ONLY the device's cached `dataCache` snapshots (`ec2`, `amplifyApps`, `awsCost`, or demo fixtures in demo mode) and never invokes `checkAws` ($0.01/call).
>   5. **Keep `.more-link` class on every destination tile/card:** Existing browser checks (e.g. `scripts/net-worth-browser-check.mjs`) locate Net worth via `.more-link`. Preserving `.more-link` on all five destination buttons keeps navigation checks working cleanly.

## Problem Statement

On 375–390px phones, two linked shell issues create daily friction:

1. **Seven tabs crowd the floating `TabBar`.** `MOBILE_TABS` currently packs `Today, Calendar, Tasks, Briefings, Notes, House, More` into one floating capsule (~49px per tap target at 10px font on a 375px iPhone), leaving tight touch targets and narrow labels (`Briefings`, `Calendar`) right against pill edges.
2. **`More` is a static 3-row menu with no live awareness or quick controls.** `src/screens/More.tsx` currently renders three generic white rows (`Orders`, `Net worth`, `AWS dashboard`) with static placeholder descriptions and zero live status, forces Brandon to bounce back to `Today` just to open Settings or switch Light/Dark appearance, and cannot surface live summaries for `Notes` or `House` once they move off the bottom bar.

## Solution

Upgrade the phone shell to a roomy 5-tab bar and turn `More` into a live Command Hub without changing the desktop sidebar (`TABS` in `src/components/tabs.ts`, `src/desktop/DesktopApp.tsx`), backend, or data schema:

- **7→5 mobile `TabBar` (`Today | Calendar | Tasks | Briefings | More`):** Keep `Briefings` in the bottom bar with its unread dot, move `Notes` and `House` into `More`, move the unseen-research dot onto `More`, increase tap targets by +44% (~71px at 375px), bump tab labels from `10px` to `11px`, and add `< More` back buttons (`onBack={() => goTo('more')}`) to phone `Notes` and `House` (keeping `More` selected in the `TabBar`, matching `Orders` and `Net worth`).
- **Live 2×2 Bento Grid + full-width AWS card in `More.tsx`:** Replace the static 3-row list with live status cards for **Notes**, **House**, **Orders**, **Net worth**, and **AWS dashboard** powered by a pure, tested `src/lib/moreHub.ts` summary module (reading live `App.tsx` state for Notes & House, and `dataCache` / demo snapshots for Orders, Net worth, & AWS—zero Net worth dollar figures, zero AWS `$0.01` live checks).
- **Bottom Utility Card (`Notifications & Settings`, `Appearance`, `Calendar sync`):** Give Brandon direct access to `SettingsSheet` (with live push status), 1-tap `Auto | Light | Dark` theme switching, and live calendar sync status + tap-to-sync right inside `More`.

## User Stories

### 5-Tab Bar & Navigation

1. As Brandon, I want the phone bottom bar reduced from 7 tabs to 5 (`Today`, `Calendar`, `Tasks`, `Briefings`, `More`), keeping `Briefings` in the bar and moving `Notes` and `House` into `More`, so that every tab target is roomy (~71px at 375px) and labels never clip.
2. As Brandon, I want `Briefings` to keep its unread dot and `More` to show a dot whenever Notes has unseen research or follow-up answers, so that nothing in `More` goes unnoticed.
3. As Brandon, I want opening `Notes` or `House` (from `More`, a push notification, Today's research pill, or Search) to keep `More` highlighted in the tab bar, show a `< More` back button at the top-left of phone `Notes` and `House`, and return to the `More` hub when I tap `< More` or the `More` tab.
4. As Brandon, I want the desktop sidebar (`TABS`: `Today, Calendar, Tasks, House, Briefings` + `Notes, Orders, Net worth, AWS`) to remain completely unchanged.

### Live Bento Command Hub

5. As Brandon, I want `More` to show a 2×2 Bento grid for **Notes**, **House**, **Orders**, and **Net worth** plus a full-width **AWS dashboard** card, each displaying live counts/badges at a glance.
6. As Brandon, I want **Notes** to surface unseen research (`2 new`) or active research (`1 researching`) alongside note counts, and **House** to surface overdue (`1 overdue`) or booked (`1 booked`) status alongside due / unscheduled counts.
7. As Brandon, I want **Orders** to show active order counts and status color dots, **Net worth** to show open account count and stale count (`1 stale`) with **zero dollar figures** (`Amounts hidden here`), and **AWS dashboard** to show cached EC2 / deploy / MTD cost status without triggering a `$0.01` Cost Explorer API call.
8. As Brandon, I want every Bento card to fall back gracefully to clear descriptive copy when a lazy screen hasn't been cached on this device yet.

### Settings, Appearance & Sync Utility Card

9. As Brandon, I want `Notifications & Settings` in `More` to show whether push notifications are currently on for this device (`Push on ›` / `Push off ›`) and open `SettingsSheet`, so that I don't have to return to `Today` for settings.
10. As Brandon, I want a 1-tap `Auto | Light | Dark` control on the `Appearance` row in `More`, so that I can switch themes immediately without opening a sheet.
11. As Brandon, I want a `Calendar sync` row in `More` showing the live sync indicator (`Synced 2m ago` / `Syncing…` / `Up to date`) that triggers `syncNow()` on tap.

## Implementation Decisions

### 1. 5-Tab Bar & `< More` Back Navigation (`src/components/tabs.ts`, `src/App.tsx`, `src/screens/Notes.tsx`, `src/screens/House.tsx`, `src/index.css`)

Reference: 5-tab bar in both phones and Legends #1 & #2 in `./mockup.png`.

- **`src/components/tabs.ts`:**
  - Keep `Tab`, `Page`, and `TABS` (desktop sidebar) **unchanged**.
  - Update `MobileTab` and `MOBILE_TABS`:
    ```ts
    export type MobileTab = 'today' | 'calendar' | 'tasks' | 'briefings' | 'more'

    export const MOBILE_TABS = [
      ...PRIMARY_TABS,
      BRIEFINGS_TAB,
      { id: 'more', label: 'More', Icon: MoreIcon },
    ] as const
    ```
- **`src/index.css` (`.tab`):**
  - Update `.tab` typography for 5 comfortable tabs: `font-size: 11px; letter-spacing: 0;` (replacing the squeezed 7-tab `10px` / `-0.1px` rule and updating the comment above it).
  - Keep `.tabbar` floating capsule geometry (`height: var(--tabbar-h)`, `padding: 0 5px`, `border-radius: 999px`) and `.tab-dot` positioning crisp for 5 tabs.
- **`src/App.tsx`:**
  - Map all five More destinations to the `more` tab:
    ```ts
    const tab: MobileTab =
      page === 'aws' || page === 'orders' || page === 'netWorth' || page === 'notes' || page === 'house'
        ? 'more'
        : page
    ```
  - Pass `dots={{ briefings: unreadBriefings, more: research.length > 0 }}` to `<TabBar />` (removing the old `notes` dot key since `Notes` is now under `More`).
  - Pass `onBack={() => goTo('more')}` to phone `<Notes ... />` and phone `<House ... />` (desktop `DesktopApp.tsx` omits `onBack`).
  - Pass live hub props into `<More ... />` (`onNavigate={goTo}`, `onOpenSettings={() => setSettingsOpen(true)}`, `notes={notesApi.notes}`, `followUps={notesApi.followUps}`, `allTasks={allTasks}`, `sync={sync}`, `now={now}`).
- **`src/screens/Notes.tsx` and `src/screens/House.tsx`:**
  - Add optional `onBack?: () => void` to `Props`.
  - When `!desktop && onBack`, render the standard top `< More` button above the screen header (using `.more-back` with `<ChevronLeftIcon size={20} /> More`, `aria-label="Back to More"`, matching `Orders.tsx` and `NetWorth.tsx`; on `Notes.tsx` and `House.tsx`, keep `<SearchButton />` cleanly aligned at top-right, pairing `< More` + `<SearchButton />` in a top bar if needed so header titles and `+` buttons have full breathing room at 375px).
  - Verify `Notes` opened from Today's research pill (`openResearch`), push notifications (`targetFromUrl` / `useNotificationTaps`), or global Search (`pickSearch`), and `House` opened from a booked push or Search, all keep `More` highlighted and show `< More`.

### 2. Pure Command Hub Summary Logic (`src/lib/moreHub.ts` — zero DOM / zero AWS calls)

Reference: Bento tiles and AWS card in both phones and Legend #3 in `./mockup.png`.

Create `src/lib/moreHub.ts` exporting pure summary builders (unit-tested in `src/lib/moreHub.test.ts`):

```ts
export type HubBadgeTone = 'danger' | 'ok' | 'busy' | 'neutral'
export type HubBadge = { label: string; tone: HubBadgeTone }

export type NotesHubSummary = { subtitle: string; badge: HubBadge | null }
export type HouseHubSummary = { subtitle: string; badge: HubBadge | null }
export type OrdersHubSummary = {
  subtitle: string
  /** Up to 4 distinct active OrderStatus values in OPEN_ORDER priority (for status dots). */
  dots: OrderStatus[]
}
export type NetWorthHubSummary = {
  /** NEVER contains any dollar amount or `$` character. */
  subtitle: string
  badge: HubBadge | null
}
export type AwsHubSummary = {
  subtitle: string
  tone: 'ok' | 'busy' | 'danger' | 'muted'
}
```

- **`notesHubSummary(notes: Note[], followUps: NoteFollowUp[]): NotesHubSummary`:**
  - Uses existing `newResearch(notes, followUps)` for unseen research count (`unseen = research.length`) and counts `researching = notes.filter((n) => n.research && !n.findings).length`.
  - Badge priority:
    1. `unseen > 0` → `{ label: `${unseen} new`, tone: 'danger' }`
    2. Else `researching > 0` → `{ label: `${researching} researching`, tone: 'busy' }`
    3. Else `null`.
  - Subtitle:
    - If `notes.length === 0`: `'Capture ideas and research'`
    - Else base `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}` + suffix:
      - If `unseen > 0`: ` · ${unseen} research ready`
      - Else if `researching > 0`: ` · ${researching} waiting on research`
      - Else `''`.
- **`houseHubSummary(allTasks: Task[], today: string): HouseHubSummary`:**
  - Uses existing `maintenanceGroups(allTasks)`, `maintenanceSections(allTasks, today)`, and `isBooked` (`src/lib/booking.ts`).
  - If `groups.length === 0`: `{ subtitle: 'Import 27 maintenance jobs', badge: null }`.
  - Computes `overdue = sections.overdue.length`, `due = sections.overdue.length + sections.today.length`, `needsDates = sections.needsScheduling.length`, `booked = groups.filter((g) => !g.archived && g.current && isBooked(g.current)).length`.
  - Badge priority:
    1. `overdue > 0` → `{ label: `${overdue} overdue`, tone: 'danger' }`
    2. Else `booked > 0` → `{ label: `${booked} booked`, tone: 'ok' }`
    3. Else `null`.
  - Subtitle parts (joined by `' · '` up to 2–3 concise segments):
    - When `overdue > 0` and `due > overdue`: `${overdue} overdue`, `${due - overdue} due today` (or `${due} due` when `overdue === 0 && due > 0`).
    - When `needsDates > 0`: `${needsDates} ${needsDates === 1 ? 'needs date' : 'need dates'}`.
    - When `booked > 0` and badge didn't already show booked (i.e. `overdue > 0`): `${booked} booked`.
    - Fallback when all scheduled & nothing due today: `${groups.filter((g) => !g.archived).length} active jobs · All scheduled`.
- **`ordersHubSummary(orders: Order[] | null, today: string): OrdersHubSummary`:**
  - When `orders === null` (not yet cached on device): `{ subtitle: 'What’s on the way and when it arrives', dots: [] }`.
  - Uses existing `outstandingGroups(orders)` and `ordersSummary(orders, today)`.
  - `dots`: distinct `g.status` values from `outstandingGroups(orders)` in `OPEN_ORDER` order (at most 4).
  - `subtitle`: `ordersSummary(orders, today)` (e.g. `"5 on the way · 1 arriving today · 1 late"`, or `"Nothing on the way"`).
- **`netWorthHubSummary(accounts: Account[] | null, balances: Balance[] | null, today: string): NetWorthHubSummary`:**
  - **STRICT PRIVACY RULE:** Never reads `balance.amount`, never calls `netWorthOn` totals, and never formats currency.
  - When `accounts === null` (not yet cached on device): `{ subtitle: 'What you own and owe · Amounts hidden here', badge: null }`.
  - Counts open accounts (`open = accounts.filter((a) => !isClosed(a, today)).length`).
  - Uses `staleBanner(accounts, balances ?? [], today)` (pure helper in `src/lib/netWorth.ts`) for stale count (`stale?.count ?? 0`).
  - Badge: `staleCount > 0 ? { label: `${staleCount} stale`, tone: 'neutral' } : null`.
  - Subtitle: `open === 0 ? 'Add what you own and owe · Amounts hidden here' : `${open} ${open === 1 ? 'account' : 'accounts'} · Amounts hidden here``.
- **`awsHubSummary(instances: Instance[] | null, apps: AmplifyApp[] | null, cost: CostSnapshot | null): AwsHubSummary`:**
  - When all three are `null` (no AWS cache on device yet): `{ subtitle: 'Instances, apps and costs', tone: 'muted' }`.
  - Builds concise parts:
    - EC2 (when `instances !== null`): `${running}/${instances.length} EC2 up` (or `No EC2` if 0).
    - Deploys (when `apps !== null` and `apps.length > 0`): checks latest production deploy state across apps (`failed` → `${failed} deploy failed` / `danger`; `deploying` → `${deploying} deploying` / `busy`; else `Deploys OK`).
    - MTD cost (when `cost !== null`): `${money(sumDays(periodDays(cost, 'month')), cost.currency)} MTD`.
  - Tone priority:
    1. Any failed production deploy or EC2 `impaired`/`failed` health check → `'danger'`
    2. Any deploying Amplify app or changing EC2 instance (`isChanging`) → `'busy'`
    3. Otherwise `'ok'`.
- **Cache loading helper (`src/lib/useMoreCache.ts` or inside `More.tsx`):**
  - Reads `dataCache` (`readCached`) once on mount when `backendConfigured` is true (using `fromSavedCost` for `awsCost` just like `useAws.ts`), or reads lightweight demo snapshots (`mockOrders(now)`, `mockNetWorth(now)`, `mockInstances`/`mockApps`/`mockCosts`) when `!backendConfigured` (demo mode) so demo mode shows the full rich Bento hub immediately!
  - **Never calls `checkAws`**, **never creates new Amplify live subscriptions on app launch**, and never leaks any Net worth dollar amount into state rendered by `More.tsx`.

### 3. Live Bento Hub & Bottom Utility Card UI (`src/screens/More.tsx`, `src/index.css`)

Reference: both phones and Legend #4 in `./mockup.png`.

- **Header:**
  - `<NavTitle title="More" shown={!titleInView} />`
  - `<header className="screen-head">` with `<h1 ref={titleRef} className="title">More</h1>`, `<p className="muted-13">Everything else at a glance</p>`, and `<SearchButton />`.
- **Destinations (`<nav aria-label="More">`):**
  - **2×2 Bento grid (`.more-grid`):** `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;`
    - Four `<button type="button" className="card more-link more-tile">` cards in order: **Notes**, **House**, **Orders**, **Net worth**.
    - Top row of each tile: `34×34px` tinted icon container (`.more-tile-ico` with `data-hub="notes|house|orders|netWorth"`) on left + optional status pill (`.more-badge[data-tone="danger|ok|busy|neutral"]`) or Orders status dots (`.more-order-dots`) on right.
    - Body: `<strong>` title (`15px`, `font-weight: 800`) + `<span>` live subtitle (`12px`, `var(--text-2)`, 2-line clamp).
    - Minimum touch height ≥ 114px, subtle active press (`background: var(--press)` / `transform: scale(0.985)`).
  - **Full-width AWS card:** `<button type="button" className="card more-link more-aws">` below `.more-grid`: `ServerIcon` badge + `AWS dashboard` + live-cached subtitle + right health dot (`.more-aws-dot[data-tone="ok|busy|danger|muted"]`).
- **Bottom Utility Card (`.card.more-util`, 3 rows, each `min-height: 48px`):**
  1. **Notifications & Settings (`<button type="button" className="more-util-row" onClick={onOpenSettings}>`):**
     - Left: `Notifications & Settings`
     - Right: live device push summary (reads current push status when `More` mounts via existing `pushAvailable()` + `readPushState` / `onPushStateChange`: `'Push on'` when `state === 'on'`, `'Push off'` when `state === 'off'`, `'Settings'` while checking or unavailable) + `<ChevronRightIcon size={16} />`.
  2. **Appearance (`<div className="more-util-row">`):**
     - Left: `Appearance`
     - Right: compact inline `<div className="segmented three more-theme-seg" role="group" aria-label="Appearance">` with 3 buttons (`Auto`, `Light`, `Dark`) mapped to `THEME_OPTIONS` (`system`, `light`, `dark`) via `useThemePref()` and `setThemePref()`, with `::after` hit-area expansion to ≥ 44px touch height.
  3. **Calendar sync (`<button type="button" className="more-util-row" disabled={syncing} onClick={() => void syncNow()}>`):**
     - Left: `Calendar sync`
     - Right: `<span className="more-sync-status" data-tone={status.tone}><span className="sync-dot" data-tone={status.tone} aria-hidden="true" />{compactSyncText}</span>` using existing `useSyncNow(sync)` + `syncNowLabel(sync, now, { syncing, failed })`.

### 4. Web & iPhone Parity

- No `import.meta.env.MODE` branching needed in `More.tsx` or `moreHub.ts`: push status delegates cleanly through `src/lib/push.ts` (which already handles Web push and iPhone Apple push transparently), and app update banners stay in `App.tsx`'s existing literal `import.meta.env.MODE !== 'iphone' ? <UpdateBanner /> : <BuildBanner />` line so the Web build drops all iPhone native modules cleanly.
- All colors use CSS tokens in `src/index.css` (`:root` and `:root[data-theme='dark']`); never hard-code colors in rules.

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/moreHub.test.ts`:**
   - `notesHubSummary`: empty state, unseen research (`2 new` + `2 research ready`), researching (`1 researching` + `1 waiting on research`), plain notes count without research.
   - `houseHubSummary`: unimported empty state (`Import 27 maintenance jobs`), overdue priority over booked (`1 overdue`), booked badge (`1 booked`), due + needs dates, all scheduled fallback.
   - `ordersHubSummary`: `null` fallback, active orders with distinct status dots in `OPEN_ORDER` order, 0 open orders (`Nothing on the way`).
   - `netWorthHubSummary`: `null` fallback, open account count + stale count (`1 stale`), Closed accounts excluded from open & stale counts, **explicit assertion that output never contains `$` or any balance amount**.
   - `awsHubSummary`: all-null fallback (`muted`), healthy EC2 + deploys + MTD cost (`ok`), deploying (`busy`), failed deploy (`danger`), partial caches (e.g. EC2 cached, cost null).

### Browser checks & Visual verification

- Update any script or test that clicks `Notes` or `House` directly in the phone `TabBar` (now navigated via `More` → `Notes` / `House`), and verify `scripts/net-worth-browser-check.mjs` still passes unchanged because Net worth keeps `.more-link`.
- Run `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone`.
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`) at **375×812** and **390×844** in **both Light and Dark themes**, comparing directly against `./mockup.png`:
  - Verify the 5-tab bar (`Today`, `Calendar`, `Tasks`, `Briefings`, `More`) shows zero label clipping at 375px, `Briefings` keeps its unread dot, and `More` shows a dot while Notes has unseen research.
  - Verify opening `Notes` and `House` from `More` shows `< More` back navigation and keeps `More` highlighted; tapping `< More` or the `More` tab returns to the hub.
  - Verify `More` displays zero Net worth `$` figures, `Appearance` switches Light/Dark/Auto in 1 tap, `Notifications & Settings` opens `SettingsSheet`, and `Calendar sync` triggers `syncNow()`.
  - Verify desktop (`1280×900`) sidebar tabs (`Today, Calendar, Tasks, House, Briefings` + `Notes, Orders, Net worth, AWS`) are untouched.

## Build Order

Three vertical issues under `issues/`, each independently deployable and verifiable:

1. **5-tab mobile `TabBar` and `< More` navigation for Notes & House** (`issues/01-five-tab-bar-and-back-nav.md`): narrow `MOBILE_TABS` to `Today, Calendar, Tasks, Briefings, More`, bump tab label sizing (`11px`), route `notes` & `house` under `more` in `App.tsx`, move the unseen-research dot to `More`, add phone `onBack` (`< More`) to `Notes.tsx` and `House.tsx`, and add `Notes` & `House` links into `More.tsx`.
2. **Live Bento Command Hub (`moreHub.ts` + Bento grid + AWS card)** (`issues/02-more-live-bento-hub.md`, after 01): pure `src/lib/moreHub.ts` summaries + unit tests, `dataCache`/demo cache reader (zero AWS live checks, zero Net worth `$` figures), 2×2 Bento grid (`Notes`, `House`, `Orders`, `Net worth`) + full-width `AWS dashboard` card keeping `.more-link` selectors.
3. **More utility card (`Notifications & Settings`, inline `Appearance`, `Calendar sync`)** (`issues/03-more-utility-card.md`, after 02): 3-row bottom card with live push status opening `SettingsSheet`, 1-tap `Auto | Light | Dark` segmented switch (`useThemePref`), and live `Calendar sync` tap-to-sync row (`useSyncNow`).

## Out of Scope

- Moving `Briefings` off the bottom tab bar (explicitly kept in `MOBILE_TABS` per Brandon's direction).
- Changing desktop navigation (`TABS` / `src/desktop/DesktopApp.tsx`) or removing the Settings gear button from phone `Today.tsx`.
- Redesigning the internal screens of `Notes`, `House`, `Orders`, `Briefings`, or `AWS` (other than adding phone `< More` back buttons to `Notes.tsx` and `House.tsx`).
- Displaying any Net worth dollar amount on `More`, or making live AWS Cost Explorer calls from `More`.
- Changing any Amplify backend, DynamoDB schema, or Lambda code.
