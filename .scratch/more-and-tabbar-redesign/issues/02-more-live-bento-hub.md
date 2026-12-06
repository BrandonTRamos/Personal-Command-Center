# 02: Live Bento Command Hub on More (Notes, House, Orders, Net worth, AWS)

**Spec:** `.scratch/more-and-tabbar-redesign/spec.md` (sections 2 and 3, stories 5 to 8). Visual reference: `.scratch/more-and-tabbar-redesign/mockup.png` (2×2 Bento grid and AWS card in both phones, Legend #3).

**What to build:** Replace the static list on `src/screens/More.tsx` with a live 2×2 Bento grid (**Notes**, **House**, **Orders**, **Net worth**) plus a full-width **AWS dashboard** card powered by a pure, tested `src/lib/moreHub.ts` summary module—enforcing zero Net worth dollar amounts and zero live AWS Cost Explorer calls.

- **Pure summary helpers (`src/lib/moreHub.ts` — zero DOM / zero AWS calls):**
  - Export `HubBadgeTone`, `HubBadge`, `NotesHubSummary`, `HouseHubSummary`, `OrdersHubSummary`, `NetWorthHubSummary`, `AwsHubSummary` and five builders:
    1. `notesHubSummary(notes, followUps)`: uses `newResearch(notes, followUps)` (`unseen`) and active researching count (`n.research && !n.findings`); badge priority `unseen > 0` → `"{N} new"` (`danger`), else `researching > 0` → `"{N} researching"` (`busy`), else `null`; subtitle shows note count + research status or `'Capture ideas and research'` when empty.
    2. `houseHubSummary(allTasks, today)`: uses `maintenanceGroups`, `maintenanceSections`, and `isBooked`; badge priority `overdue > 0` → `"{N} overdue"` (`danger`), else `booked > 0` → `"{N} booked"` (`ok`), else `null`; subtitle shows concise due / need-dates / booked counts, `'Import 27 maintenance jobs'` when unimported, or `"{N} active jobs · All scheduled"` when caught up.
    3. `ordersHubSummary(orders, today)`: returns fallback `'What’s on the way and when it arrives'` with `dots: []` when `orders === null`; else uses `ordersSummary(orders, today)` and up to 4 distinct active statuses from `outstandingGroups(orders)` in `OPEN_ORDER` priority for the colored status dots.
    4. `netWorthHubSummary(accounts, balances, today)`: **STRICT PRIVACY RULE**—never reads `balance.amount`, never computes dollar totals, and never includes `$`. Returns fallback `'What you own and owe · Amounts hidden here'` (`badge: null`) when `accounts === null`; else counts open accounts (`!isClosed`) and stale count via `staleBanner(accounts, balances ?? [], today)`, returning `"{N} accounts · Amounts hidden here"` and optional `{ label: "{N} stale", tone: "neutral" }`.
    5. `awsHubSummary(instances, apps, cost)`: returns fallback `'Instances, apps and costs'` (`tone: 'muted'`) when all three are `null`; else joins cached EC2 running count (`"{running}/{total} EC2 up"`), Amplify deploy state (`"Deploys OK"` / `"{N} deploying"` / `"{N} deploy failed"`), and cached MTD cost (`"{money} MTD"`), with tone priority `danger` (failed deploy or impaired EC2) → `busy` (deploying or changing EC2) → `ok`.
- **Safe cache reading (`src/screens/More.tsx` / `src/lib/useMoreCache.ts`):**
  - Receive live `notes`, `followUps`, and `allTasks` directly from `src/App.tsx` (already in memory, zero extra queries).
  - Read `orders`, `netWorthAccounts`, `netWorthBalances`, `ec2`, `amplifyApps`, and `awsCost` (via `fromSavedCost`) from `dataCache` (`readCached`) when `backendConfigured` is true, or from demo fixtures (`mockOrders`, `mockNetWorth`, `mockInstances`/`mockApps`/`mockCosts`) in demo mode (`!backendConfigured`).
  - **Never call `checkAws`** (avoids `$0.01` Cost Explorer requests) and never start extra cold-launch Amplify subscriptions in `App.tsx`.
- **Bento grid & AWS card UI (`src/screens/More.tsx`, `src/index.css`):**
  - Update subtitle under `<h1>More</h1>` to `Everything else at a glance`.
  - Render `<div className="more-grid">` (2-column CSS grid, `gap: 10px`) with 4 `<button type="button" className="card more-link more-tile">` tiles (**Notes**, **House**, **Orders**, **Net worth**), each with tinted `34×34px` icon badge, top-right status pill or Orders status dots, 15px bold title, and 12px 2-line subtitle (`min-height: 114px`).
  - Render full-width `<button type="button" className="card more-link more-aws">` below the grid with `ServerIcon`, `AWS dashboard`, cached summary subtitle, and health status dot (`.more-aws-dot[data-tone]`).
  - Keep `.more-link` on all 5 destination buttons so `scripts/net-worth-browser-check.mjs` keeps passing unchanged, and use CSS tokens in both `:root` and `:root[data-theme='dark']` (no hard-coded colors).

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `src/lib/moreHub.ts` implements all 5 pure summary functions with thorough unit tests in `src/lib/moreHub.test.ts` (including explicit assertions that `netWorthHubSummary` never outputs `$` or any balance amount)
- [x] `More.tsx` renders the 2×2 Bento grid (**Notes**, **House**, **Orders**, **Net worth**) and full-width **AWS dashboard** card using live `App.tsx` state for Notes/House and `dataCache`/demo snapshots for Orders/Net worth/AWS
- [x] Visiting `More` triggers zero `checkAws` calls and displays zero Net worth dollar amounts
- [x] Every destination card keeps `.more-link`, falls back cleanly when uncached, and `scripts/net-worth-browser-check.mjs` passes at 390px and 1280px
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in Light & Dark themes against `.scratch/more-and-tabbar-redesign/mockup.png`
- [x] `AGENTS.md` (More section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: done in PR #99 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/99).
