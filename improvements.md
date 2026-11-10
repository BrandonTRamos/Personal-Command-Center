# Performance improvements

Ordered from most important (biggest expected gain) to least: number 1 matters most. Items 1–6 are done (item 1 with the part of item 7 it needs); the rest are not implemented yet, so the next one to do is the first not marked done. Items 6, 11, 15, 19 and 20 were added on Nov 9, 2026 from a second read of the code and placed by expected gain; the list was renumbered then.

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

**Done:** `src/lib/dataCache.ts` and `src/lib/useSavedCopy.ts` save tasks, today's brief, events and event merge choices in localStorage and show them on a cold start. Partial observeQuery pages no longer replace a complete list (that part of item 7). The splash still keeps its fixed delays (item 5).

**Now:** A cold start of the home-screen app waits for three network round-trip chains (tasks, brief, events) before Today has content. The splash screen covers this for up to 5 s. Only the Briefings list is saved on the device (`briefingCache.ts`).

**Change:** Save the last tasks, today's brief items and events in `localStorage` or IndexedDB, as `useBriefings` already does for its list. Show that copy right away, then replace it when the live query syncs. Clear it on sign-out, following the `briefingCache` session-generation pattern.

**Gain:** Today shows real content as soon as the JS has parsed (well under a second) instead of after network round-trips. This also gives the app useful offline content.

**Files:** `src/lib/useTasks.ts`, `src/lib/useSummaries.ts`, `src/lib/useEvents.ts`, `src/lib/splash.ts`, `src/lib/signOutCleanup.ts`

## 2. Stop loading every task ever created — done

**Done:** `useTasks` no longer uses `observeQuery` for tasks. It lists open tasks, tasks completed in the last 30 days and every maintenance row (`liveTaskFilter` in `src/lib/taskFeed.ts`), 1000 rows per request, and keeps them live with unfiltered create/update/delete subscriptions, so editing or reopening an older task still shows. Opening the Completed tab (phone or desktop) loads every older completed task once (and again after a resume); "Delete all completed" waits until they're in. Only the 30-day window is saved on the device. Tested in `taskFeed.test.ts`.

**Not done:** the secondary index. DynamoDB index keys can't be booleans, so indexing open tasks needs a new string field (for example `status`) that every writer sets (app, MCP, task-repeat, maintenance) plus a backfill of existing rows. The server still scans the whole Task table with a filter, so read cost still grows with history, but only matching rows are sent to the phone. That belongs with item 10.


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

## 4. Make resume cheaper — done

**Done:** `AWAY_MS` in `src/lib/resume.ts` is now 30 seconds instead of 5. Shorter app switches keep the existing queries; returning after more than 30 seconds or coming back online still reloads all live data. Items 2 and 3 already reduced each reload's cost. Timing checks covered short switches, the 30-second boundary, long suspensions and online recovery; tests, lint and the production build passed. The optional socket-state check was not added, so longer returns still reload unconditionally; actual iOS socket lifetime and production savings were not measured.

**Was:** Coming back after more than 5 s away (`resume.ts`) tears down and recreates all 6 live queries at once. That is 18 GraphQL subscriptions (create/update/delete per model) plus a full re-list of each model, every time you switch back to the app.

**Change:**
- Lower the cost of each re-list using items 2 and 3.
- Raise `AWAY_MS` (for example to 30–60 s). iOS usually keeps the socket alive for short trips, so a quick glance at another app wouldn't trigger a full reload.
- Optionally, after a resume, check whether the socket is still connected (Amplify's `CONNECTION_STATE_CHANGE` Hub event) and only resubscribe when it actually dropped.

**Gain:** Faster, cheaper return to the app, and less data and battery use on the phone.

**Files:** `src/lib/resume.ts`

## 5. Shorten the launch screen's fixed delays — done

**Done:** Timings moved to `src/lib/splashTiming.ts` (`hideDelay`, tested). `MIN_MS` is 600 ms (was 1200). The "Locked on" pause is 250 ms (was 450) and is skipped when every part was shown from the saved copy (or demo data), so a start with saved data fades as soon as the copy has rendered and 0.6 s has passed. The fade is 250 ms (was 320 ms, removed after 400 ms) and the splash stops catching taps as it starts. In demo mode the fade now starts at about 0.6 s and the splash is gone by about 0.9 s, down from about 1.2 s and 1.6 s. The 5 s cap and the "Weak signal" pause are unchanged. Not measured on a phone.

**Was:** Even when data is ready immediately, the splash stays for at least 1.2 s (`MIN_MS`), then lingers 450 ms on "Locked on", then fades for 400 ms. That is about 2 s minimum on every cold start.

**Change:** Once item 1 exists, end the splash as soon as cached data has rendered. Also cut `MIN_MS` (for example to about 600 ms) and the linger. Keep the animation, but don't hold the app behind it.

**Gain:** About 1 s off every cold start, with no network changes needed.

**Files:** `src/lib/splash.ts`

## 6. Longer sign-in tokens, so cold starts skip a Cognito round-trip — done

**Done:** Access and ID tokens last 24 hours, set on the user pool client in `amplify/backend.ts`; the refresh token keeps its default 30 days. The trade-off is written up in `docs/security.md`. Checked by building the backend template locally (the client shows 24 hours for both tokens, and its sign-in flows are unchanged); not deployed or timed from here. Tokens issued before the deploy keep their 1-hour life, so the gain starts after the next refresh. Launches more than a day apart still refresh first.

**Not done:** a second sign-in round-trip remains on every cold start, whatever the token life. Amplify also fetches temporary AWS credentials from the Cognito identity pool before each first request (`fetchAuthSession` waits for `GetCredentialsForIdentity`, and those credentials are kept in memory only), though the app only ever uses the user pool token. Skipping it (for example by leaving the identity pool out of the config the app passes to `Amplify.configure`) would be a separate change with no security trade-off; not tried.

**Was:** The user pool client uses the default token lifetimes (`amplify/auth/resource.ts` sets none), so access and ID tokens last 1 hour. Any cold start more than an hour after the last one has to refresh the token with Cognito before the first data request or live connection can go out. The saved copy (item 1) still shows at once; this delays fresh data.

**Change:** Raise the access and ID token lifetime to 24 hours, the most Cognito allows, on the user pool client in `amplify/backend.ts` (`cfnUserPoolClient.accessTokenValidity`, `idTokenValidity`, `tokenValidityUnits`).

**Trade-off:** A stolen access token would work for up to a day instead of an hour, and signing out everywhere takes that long to cut off a token already issued. The refresh token is stored beside it on the device, so a thief with device storage already has longer access. Read `docs/security.md` first; this is Brandon's call.

**Gain:** Roughly 150–400 ms sooner fresh data on most cold starts (an estimate, not measured). No cost.

**Files:** `amplify/backend.ts`, `docs/security.md`

## 7. Don't render partial task lists while pages are still loading

**Now:** `useTasks` and `useSummaries` take every page `observeQuery` emits, including partial ones (`isSynced: false`). Each page re-renders the whole app and re-runs all derived lists, and the splash can end on a half-loaded task list. Briefings already wait for `isSynced`.

**Change:** Ignore non-synced emissions after the first full load (or entirely, once item 1 provides cached data to show in the meantime).

**Gain:** Fewer full-app renders during load, and no flicker where tasks or groups appear in steps.

**Files:** `src/lib/useTasks.ts`, `src/lib/useSummaries.ts`, `src/lib/useEvents.ts`

## 8. Cut unnecessary re-renders across the app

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

## 9. Smaller main bundle (lazy-load sheets and demo code)

**Now:** The always-loaded `index` chunk (163 KB gzip) includes things most launches never use:
- Demo data (`src/data/mock.ts`, about 10 KB of source) ships to production even though it only runs without a backend.
- Every sheet is bundled up front: Settings (about 14 KB of source, including agent keys and notification settings), the task sheet, the add-task sheet, the repeat editor (about 10 KB), and the briefing reader.
- `maintenance.json` (about 11 KB) is only needed for the first-time House import, but it sits in the shared chunk that always loads.

**Change:** `lazy()` the sheets (as is already done for `MaintenanceSheet` and `House`). Load `mock.ts` with a dynamic import only in demo mode. Load `maintenance.json` with a dynamic import inside the import action.

**Gain:** Roughly 20–40 KB less JS to parse at launch. A modest gain: React DOM and the Amplify data client make up most of the bundle and can't easily be dropped.

**Files:** `src/App.tsx`, `src/desktop/DesktopApp.tsx`, `src/lib/use*.ts` (mock imports), `src/lib/maintenanceStore.ts`

## 10. Backend: replace full-table scans with indexed reads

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

## 11. MCP: read the Task table once per call, not twice

**Now:** `get_today` lists open tasks (a filtered scan of the whole Task table) and, in parallel, calls `store.taskCategories()`, which lists every task again. `add_task` with a `category` also lists every task just to match the spelling.

**Change:** In `getToday`, list all tasks once and derive both the open tasks and the categories from that list. For `add_task`, keep the category list in the function's memory for a minute or so between calls. No schema change, unlike the index in item 10.

**Gain:** About half the DynamoDB read cost and one fewer round-trip chain for `get_today`, the call agents make most. Faster agent responses.

**Files:** `amplify/functions/mcp/handler.ts`

## 12. Lambda cold starts and sizing

**Now:**
- task-repeat, cleanup and agent-keys use the default memory (128 MB). Lambda gives CPU in proportion to memory, so cold starts and Amplify client setup are slow at that size.
- The MCP Lambda, the one agents call directly, loads the full Amplify data client at cold start.

**Change:**
- Raise memory to 256–512 MB on task-repeat and agent-keys. Cost impact is likely negligible at this volume.
- Consider arm64 (Graviton), which is about 20% cheaper per ms and often faster to start. `defineFunction` accepts `architecture: 'arm64'` in the installed version, so no CDK override is needed.
- For MCP, measure cold-start time first (CloudWatch `Init Duration`) before considering direct DynamoDB access.

**Gain:** Faster next-occurrence creation after completing a repeating task, and faster first MCP calls.

**Files:** `amplify/functions/*/resource.ts`, `amplify/backend.ts`

## 13. Cap the Completed list and make search lighter

**Now:** The Completed tab renders every completed task at once (unbounded history; see item 2). Search re-filters every task on every keystroke (`matchesSearch` builds labels, repeat text and dates per task).

**Change:**
- Show the most recent completed tasks (for example 50) with a "Show more" button.
- Use `useDeferredValue` for the search query so typing stays responsive.
- Optionally pre-compute each task's search text once per task-list change.

**Gain:** Noticeable only once history is large. Prevents the Completed tab from slowing down over time.

**Files:** `src/screens/Tasks.tsx`, `src/desktop/TasksDesktop.tsx`, `src/lib/tasks.ts`

## 14. Calendar sync: incremental Google sync

**Now:** Every 10 minutes calendar-sync fetches the full window from every Google calendar, lists every stored event, diffs them, and writes changes in sequential batches of 10.

**Change:** Use Google's `syncToken` (incremental sync) per calendar, so most runs fetch only what changed. Optionally also send writes in larger parallel batches.

**Gain:** Shorter, cheaper sync runs, and "Sync now" finishes sooner. The user only sees this as a faster Sync now; the rest happens in the background.

**Files:** `amplify/functions/calendar-sync/handler.ts`, `amplify/functions/calendar-sync/google.ts`

## 15. Notify: fetch only the fields and events it uses

**Now:** Every 5 minutes notify lists full rows. It only needs a few fields (`PlanEvent`, `PlanTask`, `PlanBriefing` and `BadgeItems` in `notify/plan.ts`), but it downloads every event's description (up to 2,000 characters each, for about 3.5 months of events), every open task's notes, and so on. It also lists every timed event when only the next day's can matter (reminders are at most 60 minutes ahead).

**Change:** Pass a `selectionSet` to each list with just the fields `plan` and `badgeCount` read, and add a `startsAt` range to the Event filter. The scan itself still reads the same rows (that part is item 10); this cuts what comes back and has to be parsed, 288 times a day.

**Gain:** Shorter, lighter notify runs. Small in money, and no user-visible change.

**Files:** `amplify/functions/notify/handler.ts`

## 16. Fewer task-repeat invocations

**Now:** The Task stream sends every MODIFY to task-repeat, including drag-to-reorder `sortOrder` writes, renames and waiting changes.

**Change:** Narrow the event filter to records whose new image has `repeat` or `maintenanceId` set. Old and new `done` values can't be compared in a filter, but this alone removes most ordinary-task edits.

**Gain:** Fewer Lambda runs and less cost. No user-visible speed change.

**Files:** `amplify/backend.ts`

## 17. Briefing prefetch loop

**Now:** The background prefetch in `useBriefings` re-runs over every kept briefing whenever the list changes, including when one is marked read, then prunes the cache.

**Change:** Depend on the list of IDs, not the full items, so marking a briefing read doesn't restart the loop.

**Gain:** Small: avoids repeated Cache Storage lookups.

**Files:** `src/lib/useBriefings.ts`

## 18. Deploy speed

**Now:** `amplify.yml` runs `npm ci` twice (backend and frontend phases). Tests run inside the backend phase before `pipeline-deploy`.

**Change:** Check whether the frontend phase can reuse the backend phase's `node_modules` (Amplify's build cache already lists it), so the second install becomes a quick check.

**Gain:** Possibly 30–60 s off each deploy. This needs a test build to confirm.

**Files:** `amplify.yml`

## 19. Function logs: set a retention period

**Now:** No function sets log retention, so CloudWatch keeps every log line forever. Notify (every 5 minutes) and calendar-sync (every 10) write on every run.

**Change:** Add `logging: { retention: '1 month' }` to each `defineFunction` (supported in the installed version). This creates new log groups managed by the stack; the old auto-created ones keep their never-expire setting and need deleting once by hand.

**Gain:** Stops a cost that otherwise only grows. Pennies today.

**Files:** `amplify/functions/*/resource.ts`

## 20. Auto-expire notification records

**Now:** `NotificationLog` rows are removed by the daily cleanup function (a filtered scan, then one delete at a time), and notify lists the whole table on every run to build its "sent" set.

**Change:** Add a numeric expiry field (epoch seconds, 14 days after `sentAt`) and turn on DynamoDB time-to-live for the table (`amplifyDynamoDbTables['NotificationLog'].timeToLiveAttribute` in `amplify/backend.ts`; not tried here). DynamoDB then deletes old rows itself at no charge, and the cleanup step can go. The app doesn't show these rows, so it doesn't matter that these deletes send no live update.

**Gain:** Small: one less cleanup step, and the table notify reads every 5 minutes stays small without help. Enabling time-to-live is a table change, so that deploy takes longer.

**Files:** `amplify/data/resource.ts`, `amplify/backend.ts`, `amplify/functions/notify/handler.ts`, `amplify/functions/cleanup/handler.ts`
