# Performance improvements

Ordered from biggest expected gain to smallest. Items 1, 2 and 3 are done (item 1 with the part of item 6 it needs); the rest are not implemented yet.

How this was measured: a production build (`vite build`) plus a source-map breakdown of each chunk, and a read of the data hooks, launch screen and Lambda handlers. Gains are estimates. The ones that depend on how much data is stored (number of tasks and events) can't be checked here because production data isn't available locally.

Current numbers for reference:

| Chunk | Minified | Gzip | Loaded |
|---|---|---|---|
| `index` (React, Amplify data/auth, GraphQL, all phone screens and sheets) | 530 KB | 163 KB | Always |
| `maintenance` (shared chunk: rrule, repeat, tasks, maintenance.json) | 82 KB | 27 KB | Always (pulled in by `useTasks`) |
| `SignInScreen` | 520 KB JS + 311 KB CSS | 131 KB + 30 KB | Only when signed out |
| `DesktopApp` | 25 KB | 7 KB | Desktop only |

---

## 1. Show the last-known data immediately on launch (largest perceived gain) — done

**Done:** `src/lib/dataCache.ts` and `src/lib/useSavedCopy.ts` save tasks, today's brief, events and event merge choices in localStorage and show them on a cold start. Partial observeQuery pages no longer replace a complete list (that part of item 6). The splash still keeps its fixed delays (item 5).

**Now:** A cold start of the home-screen app waits for three network round-trip chains (tasks, brief, events) before Today has content. The splash screen covers this for up to 5 s. Only the Briefings list is saved on the device (`briefingCache.ts`).

**Change:** Save the last tasks, today's brief items and events in `localStorage` or IndexedDB, as `useBriefings` already does for its list. Show that copy right away, then replace it when the live query syncs. Clear it on sign-out, following the `briefingCache` session-generation pattern.

**Gain:** Today shows real content as soon as the JS has parsed (well under a second) instead of after network round-trips. This also gives the app useful offline content.

**Files:** `src/lib/useTasks.ts`, `src/lib/useSummaries.ts`, `src/lib/useEvents.ts`, `src/lib/splash.ts`, `src/lib/signOutCleanup.ts`

## 2. Stop loading every task ever created — done

**Done:** `useTasks` no longer uses `observeQuery` for tasks. It lists open tasks, tasks completed in the last 30 days and every maintenance row (`liveTaskFilter` in `src/lib/taskFeed.ts`), 1000 rows per request, and keeps them live with unfiltered create/update/delete subscriptions, so editing or reopening an older task still shows. Opening the Completed tab (phone or desktop) loads every older completed task once (and again after a resume); "Delete all completed" waits until they're in. Only the 30-day window is saved on the device. Tested in `taskFeed.test.ts`.

**Not done:** the secondary index. DynamoDB index keys can't be booleans, so indexing open tasks needs a new string field (for example `status`) that every writer sets (app, MCP, task-repeat, maintenance) plus a backfill of existing rows. The server still scans the whole Task table with a filter, so read cost still grows with history, but only matching rows are sent to the phone. That belongs with item 9.


**Now:** `Task.observeQuery()` with no filter (`useTasks.ts:243`) downloads the whole Task table on every launch and every resume. Cleanup keeps all one-off completed tasks and all maintenance history permanently, so this list only grows. Every row then goes through `taskRecord` mapping, the optimistic merge, and every screen's filters, on every live update.

**Change:**
- Live-query only what the screens act on: open tasks, plus tasks completed in the last N days (for example 30), and maintenance rows.
- Load older completed tasks only when the Completed tab or House history is opened, as a one-time `list` that pages on demand.
- Add a secondary index (for example on `done` + `doneAt`) so the server reads only what it needs instead of scanning with a filter.

**Gain:** Load time and memory stay flat as history grows. Every re-render also gets cheaper, because the large derived lists (Tasks groups, search, `maintenanceGroups`) shrink.

**Files:** `src/lib/useTasks.ts`, `amplify/data/resource.ts`, `src/screens/Tasks.tsx`, `src/screens/House.tsx`

## 3. Fewer round-trips per live query (bigger pages) — done

**Done:** `PAGE_SIZE` (1000) in `src/lib/pageSize.ts` is used by every list loop: the app's `observeQuery` calls through `paged()` (the runtime passes `limit` to `list` and leaves it out of the subscriptions; the types don't include it, hence the helper), the task lists and maintenance store in `useTasks`, and the `listAll` helpers and list loops in notify, mcp, cleanup, task-repeat and calendar-sync. Not measured on production data. The one-off `PushDevice` lookups by endpoint in `src/lib/push.ts` still use the default page; there are only a few devices.

**Was:** `observeQuery` lists one page at a time, one request after another, using AppSync's default page size (100). Events cover two weeks back to three months ahead across every calendar, which can be several hundred rows. That means several back-to-back requests before the calendar is complete, repeated on every resume.

**Change:** (Tasks already list 1000 rows per request; see item 2.) Pass `limit: 1000` to each `observeQuery` (the runtime passes it through to `list`, though the TypeScript types may need a small cast). Do the same in the Lambdas' `listAll` helpers (notify, mcp, cleanup, task-repeat).

**Gain:** About 3–10× fewer sequential requests for events and tasks. On a phone network each request costs roughly 100–300 ms, so this could cut a second or more from launch and resume.

**Files:** `src/lib/useEvents.ts`, `src/lib/useTasks.ts`, `src/lib/useSummaries.ts`, `src/lib/useBriefings.ts`, `src/lib/useEventLinks.ts`, `amplify/functions/*/handler.ts`

## 4. Make resume cheaper

**Now:** Coming back after more than 5 s away (`resume.ts`) tears down and recreates all 6 live queries at once. That is 18 GraphQL subscriptions (create/update/delete per model) plus a full re-list of each model, every time you switch back to the app.

**Change:**
- Lower the cost of each re-list using items 2 and 3.
- Raise `AWAY_MS` (for example to 30–60 s). iOS usually keeps the socket alive for short trips, so a quick glance at another app wouldn't trigger a full reload.
- Optionally, after a resume, check whether the socket is still connected (Amplify's `CONNECTION_STATE_CHANGE` Hub event) and only resubscribe when it actually dropped.

**Gain:** Faster, cheaper return to the app, and less data and battery use on the phone.

**Files:** `src/lib/resume.ts`

## 5. Shorten the launch screen's fixed delays

**Now:** Even when data is ready immediately, the splash stays for at least 1.2 s (`MIN_MS`), then lingers 450 ms on "Locked on", then fades for 400 ms. That is about 2 s minimum on every cold start.

**Change:** Once item 1 exists, end the splash as soon as cached data has rendered. Also cut `MIN_MS` (for example to about 600 ms) and the linger. Keep the animation, but don't hold the app behind it.

**Gain:** About 1 s off every cold start, with no network changes needed.

**Files:** `src/lib/splash.ts`

## 6. Don't render partial task lists while pages are still loading

**Now:** `useTasks` and `useSummaries` take every page `observeQuery` emits, including partial ones (`isSynced: false`). Each page re-renders the whole app and re-runs all derived lists, and the splash can end on a half-loaded task list. Briefings already wait for `isSynced`.

**Change:** Ignore non-synced emissions after the first full load (or entirely, once item 1 provides cached data to show in the meantime).

**Gain:** Fewer full-app renders during load, and no flicker where tasks or groups appear in steps.

**Files:** `src/lib/useTasks.ts`, `src/lib/useSummaries.ts`, `src/lib/useEvents.ts`

## 7. Cut unnecessary re-renders across the app

**Now:**
- `useBackendTasks` callbacks (`toggle`, `update`, `remove`, …) depend on `tasks`, and the maintenance `store` and `maintenance` actions are rebuilt on every task change. Every live update therefore gives every screen new function props.
- No component uses `React.memo`, so any change re-renders every row on the screen.
- `useNow()` is called in about 20 components, each with its own 60 s timer. They tick at different moments, so a minute brings many separate re-renders, including the whole `App` tree.
- `App` recalculates `maintenanceGroups(allTasks)` and `clearableCompletedTasks(allTasks)` on every render, and Today and Tasks recalculate all their filters and groupings each time (`eventsOn` runs over every event several times per render).

**Change:**
- Read tasks through a ref inside callbacks, so callbacks stay stable.
- Use one shared clock (`useSyncExternalStore`), with a day-only variant for components that only need the date.
- Wrap task and event rows in `React.memo`.
- `useMemo` the heavy derivations.
- Simplest option: turn on the React Compiler (`babel-plugin-react-compiler` with `@vitejs/plugin-react`), which adds most of this memoization automatically.

**Gain:** Smoother swipes, drag-to-reorder and scrolling on the phone, especially as lists grow. Mostly a responsiveness gain, not a load-time gain.

**Files:** `src/lib/useTasks.ts`, `src/lib/now.ts`, `src/App.tsx`, `src/screens/Today.tsx`, `src/screens/Tasks.tsx`, `src/components/SwipeRow.tsx`

## 8. Smaller main bundle (lazy-load sheets and demo code)

**Now:** The always-loaded `index` chunk (163 KB gzip) includes things most launches never use:
- Demo data (`src/data/mock.ts`, about 10 KB of source) ships to production even though it only runs without a backend.
- Every sheet is bundled up front: Settings (about 14 KB of source, including agent keys and notification settings), the task sheet, the add-task sheet, the repeat editor (about 10 KB), and the briefing reader.
- `maintenance.json` (about 11 KB) is only needed for the first-time House import, but it sits in the shared chunk that always loads.

**Change:** `lazy()` the sheets (as is already done for `MaintenanceSheet` and `House`). Load `mock.ts` with a dynamic import only in demo mode. Load `maintenance.json` with a dynamic import inside the import action.

**Gain:** Roughly 20–40 KB less JS to parse at launch. A modest gain: React DOM and the Amplify data client make up most of the bundle and can't easily be dropped.

**Files:** `src/App.tsx`, `src/desktop/DesktopApp.tsx`, `src/lib/use*.ts` (mock imports), `src/lib/maintenanceStore.ts`

## 9. Backend: replace full-table scans with indexed reads

**Now:**
- The notify Lambda runs every 5 minutes and lists six tables in full each time. `Task.list({ filter: done = false })` is a scan of the whole Task table (including all history) with a filter applied afterwards. `NotificationLog` is listed in full just to build a "sent" set.
- task-repeat's `occurrencesOf` scans the whole Task table for `repeatOf = id` on every completion.
- The maintenance store's `list()` scans every task (on the client and in task-repeat).
- MCP `get_today` and the `taskCategories` lookup also scan all tasks.

**Change:**
- Add secondary indexes on `Task.repeatOf` and `Task.maintenanceId`, and query them.
- Query open tasks through an index instead of scanning with a filter. Booleans can't be index keys, so this needs a string field such as `status` set by every writer, plus a backfill (left over from item 2).
- In notify, read logs only for the keys this run might send (`get` per planned key), or only today's, instead of every log.

**Gain:** Faster completions of repeating and maintenance tasks (the next occurrence appears sooner), faster MCP responses for agents, and lower DynamoDB read cost as history grows. The DynamoDB cost is small today but grows with the number of stored tasks. Adding indexes is a schema change, so the deploy takes longer, as table changes do.

**Files:** `amplify/data/resource.ts`, `amplify/functions/notify/handler.ts`, `amplify/functions/task-repeat/handler.ts`, `amplify/functions/mcp/handler.ts`, `src/lib/maintenanceDataStore.ts`

## 10. Lambda cold starts and sizing

**Now:**
- task-repeat, cleanup and agent-keys use the default memory (128 MB). Lambda gives CPU in proportion to memory, so cold starts and Amplify client setup are slow at that size.
- The MCP Lambda, the one agents call directly, loads the full Amplify data client at cold start.

**Change:**
- Raise memory to 256–512 MB on task-repeat and agent-keys. Cost impact is likely negligible at this volume.
- Consider arm64 (Graviton), which is about 20% cheaper per ms and often faster to start. This would be set through a CDK override if `defineFunction` doesn't expose it in this version; that hasn't been checked.
- For MCP, measure cold-start time first (CloudWatch `Init Duration`) before considering direct DynamoDB access.

**Gain:** Faster next-occurrence creation after completing a repeating task, and faster first MCP calls.

**Files:** `amplify/functions/*/resource.ts`, `amplify/backend.ts`

## 11. Cap the Completed list and make search lighter

**Now:** The Completed tab renders every completed task at once (unbounded history; see item 2). Search re-filters every task on every keystroke (`matchesSearch` builds labels, repeat text and dates per task).

**Change:**
- Show the most recent completed tasks (for example 50) with a "Show more" button.
- Use `useDeferredValue` for the search query so typing stays responsive.
- Optionally pre-compute each task's search text once per task-list change.

**Gain:** Noticeable only once history is large. Prevents the Completed tab from slowing down over time.

**Files:** `src/screens/Tasks.tsx`, `src/desktop/TasksDesktop.tsx`, `src/lib/tasks.ts`

## 12. Calendar sync: incremental Google sync

**Now:** Every 10 minutes calendar-sync fetches the full window from every Google calendar, lists every stored event, diffs them, and writes changes in sequential batches of 10.

**Change:** Use Google's `syncToken` (incremental sync) per calendar, so most runs fetch only what changed. Optionally also send writes in larger parallel batches.

**Gain:** Shorter, cheaper sync runs, and "Sync now" finishes sooner. The user only sees this as a faster Sync now; the rest happens in the background.

**Files:** `amplify/functions/calendar-sync/handler.ts`, `amplify/functions/calendar-sync/google.ts`

## 13. Fewer task-repeat invocations

**Now:** The Task stream sends every MODIFY to task-repeat, including drag-to-reorder `sortOrder` writes, renames and waiting changes.

**Change:** Narrow the event filter to records whose new image has `repeat` or `maintenanceId` set. Old and new `done` values can't be compared in a filter, but this alone removes most ordinary-task edits.

**Gain:** Fewer Lambda runs and less cost. No user-visible speed change.

**Files:** `amplify/backend.ts`

## 14. Briefing prefetch loop

**Now:** The background prefetch in `useBriefings` re-runs over every kept briefing whenever the list changes, including when one is marked read, then prunes the cache.

**Change:** Depend on the list of IDs, not the full items, so marking a briefing read doesn't restart the loop.

**Gain:** Small: avoids repeated Cache Storage lookups.

**Files:** `src/lib/useBriefings.ts`

## 15. Deploy speed

**Now:** `amplify.yml` runs `npm ci` twice (backend and frontend phases). Tests run inside the backend phase before `pipeline-deploy`.

**Change:** Check whether the frontend phase can reuse the backend phase's `node_modules` (Amplify's build cache already lists it), so the second install becomes a quick check.

**Gain:** Possibly 30–60 s off each deploy. This needs a test build to confirm.

**Files:** `amplify.yml`
