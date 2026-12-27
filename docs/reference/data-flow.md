# Data flow in the app

## Live lists and resume

- `src/lib/useLiveList.ts` handles subscriptions, resume and saved copies for brief, events, notes, follow-ups, orders, Home facts, Vendors, Net worth and AWS. Tasks and Briefings have specialized feeds.
- Keep queries and converters at module scope. `src/lib/modelRows.ts` maps notes, answers, orders, facts and Vendors for app and MCP.
- Include `useResumeCount()` from `src/lib/resume.ts` in every live effect's dependencies. Reload after over 30 seconds away or on reconnect. Shorter switches keep queries. iOS suspension can drop the connection and missed messages never replay.

## Page size and pagination

- Request `PAGE_SIZE` (1000) instead of AppSync's default 100 (`src/lib/pageSize.ts`). For `observeQuery` use `paged(...)` because types omit the supported limit. Lambda loops send `limit: PAGE_SIZE`.
- MCP, notify and cleanup use `listAll`. Keep selection sets aligned with summaries, notifications, badges and retention rules.
- `get_today` reads Task pages once. Take categories from all rows, due and waiting tasks from open unarchived rows.

## Saved copies and launch

- See `PARTS` in `src/lib/dataCache.ts`. Store complete lists in localStorage (`cc-data-*`), today's brief by day and only the newest Holdings per Account. Bump `VERSION` on shape changes.
- Like `briefingCache`, bind to the session with `resumeDataCache` at sign-in and `clearDataCache` on sign-out or auth loss. Debounce writes and flush on hide.
- Render saved data immediately and count it as loaded for splash. `src/lib/useSavedCopy.ts` ignores partial `observeQuery` pages (`isSynced` false) once a complete list is visible.
- Read `saved.list` on first render only. `useSavedCopy` clears `saved` when live data completes. Isolate long-lived `useCallback` closures and effects so closures release old lists (see `useTimers` in `src/components/DaySwipe.tsx`).

## Optimistic writes and Undo

- Route new writes through `write`. `src/lib/useOptimistic.ts` overlays pending changes until `updatedAt` catches up. Generate new task IDs locally so rows match.
- Failure restores server state. Supply action wording for `src/lib/saveErrors.ts` and the red `src/components/SaveErrorToast.tsx`. Reserve `quiet: true` for background cleanup such as Holdings.
- `rowQueue` in `src/lib/writeOrder.ts` serializes each row across success and failure. Different rows proceed independently. Undo of a note or brief conversion cannot reach the server before the move or delete a task before creation.
- Set `creates: true` for new tasks, notes, follow-ups, orders, Home facts and Vendors. Silently drop a delete queued behind a failed creation. See `optimisticWriter` in `src/lib/optimistic.ts`.

## Cleanup

- `amplify/functions/cleanup/handler.ts` runs daily. `amplify/functions/cleanup/resource.ts` sets retention. Delete brief items and decisions after 90 days (`KEEP_BRIEF_DAYS`, decisions use server creation), briefings after three days and notification records after 14 days.
- Keep one-off tasks and all maintenance history. Remove ordinary completed repeating occurrences after 90 days. Repair missing successors (see Repeating tasks in `tasks.md`). Calendar sync handles old events.
