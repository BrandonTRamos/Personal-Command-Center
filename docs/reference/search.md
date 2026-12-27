# Search

`src/components/SearchSheet.tsx` lazy-loads global search. `src/lib/search.ts` owns matching. Net worth appears only as a destination. Never index Accounts or amounts.

## Search button, shortcuts and keyboard

- Phone `src/components/SearchButton.tsx` reads `SearchContext` (`src/lib/searchContext.ts`) provided only by the phone layout in `AppLayout.tsx`. Hide on full-screen AWS.
- Place before + on Today, Tasks, Notes and Orders, after week arrows in Calendar, before Import on Net worth and alone on More and House. Use the desktop rail on every desktop page.
- `useSearchShortcut` handles Cmd/Ctrl+K anywhere and / outside text fields. Open a bottom sheet on phone or 450px centred dialog on desktop.
- On iOS focus the hidden `.keyboard-proxy` during the tap so the keyboard opens. Transfer focus when the lazy field mounts.
- Pin input above scrolling results. Arrows highlight, Enter opens, Escape clears then closes. Scrolling dismisses the phone keyboard.

## Local index and sources

- Reuse loaded tasks including completed window and Jobs, events, briefings and notes. Open `useOrders` for orders.
- Blank search lists `PAGES`. First nonblank query builds `prepareSearch`. Reuse sorted normalized text until inputs or clock change. Drop on close.

## Matching, ranking and grouping

- `searchAll` requires every word. `normalize` ignores accents, case and curly quotes. Single letters match only word starts. `matchRank` prioritizes title word starts, then title substrings, then other text.
- `sections` in `src/lib/search.ts` puts groups with title hits first. Show five each plus Show all (`SECTION_LIMIT`).
- Ordinary tasks use `searchText` in `tasks.ts`, open by due date then completed. Include category, `lateLabel` and `taskMeta`. Both “late” and “overdue” find late tasks, shown in red.
- Pick the next then latest event per `seriesKey`, one holiday series across years. Pick one occurrence per Job, open then latest.
- Search findings and use the first line for untitled notes. Sort outstanding orders first. `orderTiming` is red when late.

## Opening results

- `pickSearch` in `src/AppLayout.tsx` opens the page, Settings sheet, task or maintenance sheet, `EventSheet` or briefing reader (Briefings page on desktop).
- Notes uses `openNoteId` like Research ready notifications. Orders uses `open` once the list loads and selects Done for a completed order. Other navigation clears it.
