# Data flow in the app

## Live lists and saved copies

- `src/lib/useLiveList.ts` shares subscription, resume and saved-copy handling for the brief, events, notes and follow-ups, orders, Home facts, Vendors, Net worth and AWS.
  - Keep the queries and converters at module scope.
  - `src/lib/modelRows.ts` maps notes, answers, orders, facts and Vendors for both the app and MCP.
  - Tasks and Briefings keep their specialized feeds.
- MCP, notify and cleanup use `listAll` in `src/lib/pageSize.ts`.
  - Keep their selection sets in sync with the fields used for summaries, notifications, badges and cleanup.
  - `get_today` reads Task pages once, taking categories from all rows and due and waiting tasks from open, unarchived rows.
- Page size: list requests ask for `PAGE_SIZE` (1000, `src/lib/pageSize.ts`) rows at a time instead of AppSync's 100.
  - Wrap `observeQuery` options in `paged(...)` (its types leave out `limit`, though the runtime passes it to `list`); Lambda list loops pass `limit: PAGE_SIZE`.
- Live data: every live-query effect lists `useResumeCount()` (`src/lib/resume.ts`) in its deps, so it reloads after more than 30 seconds in the background or whenever the app comes back online.
  - Shorter app switches keep the existing queries.
  - iOS drops the live connection while a home-screen app is suspended and missed changes are never re-sent.
  - New live queries must do the same.
- Instant launch: see `PARTS` in `src/lib/dataCache.ts` for the cache inventory.
  Save complete lists in localStorage (`cc-data-*`), scoping today's brief by day and keeping only the newest Holdings per Account.
  Show saved lists immediately on cold start while live queries load.
  The launch screen counts a saved part as loaded.
  - `src/lib/dataCache.ts` (session-bound like `briefingCache`: `resumeDataCache` on sign-in, `clearDataCache` on sign-out or auth loss, debounced writes flushed when the app is hidden) and `useSavedCopy` (`src/lib/useSavedCopy.ts`), which also ignores observeQuery's partial pages (`isSynced` false) once a complete list is showing, so resumes don't flicker.
  - `useSavedCopy` empties `saved` once the complete live list arrives, so each list is in memory once. Read `saved.list` on the first render only.
  - A closure that lives as long as its component (an effect with no deps, a `useCallback`) keeps everything its render captured, lists included. Put such effects in their own small hook, as `useTimers` in `src/components/DaySwipe.tsx`.
  - Bump `VERSION` in `dataCache.ts` when a saved shape changes.
- Instant changes: tasks and brief items show the user's edits at once instead of waiting a few seconds for the live query to echo them.
  - `src/lib/useOptimistic.ts` keeps each pending change on top of the server list until the list catches up (matched by `updatedAt`), and drops it if the save fails, which puts the server's version back and shows a red message at the top ("Couldn't add “…” · You're offline. Your change was undone."; `src/components/SaveErrorToast.tsx`, `src/lib/saveErrors.ts`; `write` takes the action's wording).
  - New tasks get their id in the app so the shown row and the saved one match.
  - Saves to one row go out in the order they were made (`rowQueue` in `src/lib/writeOrder.ts`, pure, tested): a save waits for any earlier save to that row to settle, while the screen still changes at once; different rows don't wait on each other, and a failed save doesn't hold back the next.
  - So Undo of Make it a task (a note or brief item) can't reach the server before the move it undoes, and the task's delete can't go before its create.
  - `write`'s `{ creates: true }` marks a write that makes the row (task, note, follow-up, order, Home fact and Vendor adds); a delete queued behind a failed create is dropped with no message.
  - `{ quiet: true }` is for tidying the user didn't ask for (Net worth's Holdings): a failure puts the row back with no red message.
  - Logic: `optimisticWriter` in `src/lib/optimistic.ts`.
  - New write paths should go through `write`.

## Cleanup

- `amplify/functions/cleanup` runs daily: deletes brief items older than 90 days, decisions older than 90 days from server creation (the same `KEEP_BRIEF_DAYS` setting), briefings older than 3 days, notification records older than 14 days and ordinary completed occurrences of repeating tasks older than 90 days (one-off tasks and all maintenance history are kept).
  - It also repairs repeating series whose next occurrence was never made (see Repeating tasks in `tasks.md`).
  - Old events are already dropped by the calendar sync.
