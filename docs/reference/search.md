# Search

`src/components/SearchSheet.tsx`, lazy-loaded; logic in `src/lib/search.ts`, tested

- Opened from the round search button in phone headers outside the full-screen AWS dialog (`src/components/SearchButton.tsx`: between Settings and Add task on Today, before Add task on Tasks, after the week arrows on Calendar, after New note on Notes and in the Back to More row on House, Net worth and Orders (above New order);
  - it reads `SearchContext` (`src/lib/searchContext.ts`), which only the phone layout in `AppLayout.tsx` provides, so shared screens show no button on desktop),
  - or from any screen with Search in the desktop rail (with its shortcut);
  - ⌘K / Ctrl+K anywhere and / outside a text field (`useSearchShortcut`).
  - Search opens as a bottom sheet on the phone and a centred 450px dialog on desktop.
  - The box stays pinned while results scroll.
  - Arrow keys highlight a result and Enter opens it.
  - Escape clears the box, then closes; scrolling the results puts the phone keyboard away.
- iOS only raises the keyboard for a field focused during the tap, so the search button first focuses a hidden `.keyboard-proxy` input in `AppLayout.tsx`, which hands focus to the sheet's box once it loads.
- Search shares tasks (including completed ones in the task window and House jobs), events, briefings and notes with the open app.
  - It opens `useOrders` for orders.
  - The first nonblank query builds a local index with `prepareSearch`.
  - Keystrokes reuse the sorted, normalized text until the inputs or the clock change.
  - Closing the sheet drops the index.
  - With nothing typed it lists the pages to go to (`PAGES`).
  - Net worth is there as a page only: its Accounts and amounts are never searched.
- `searchAll`: every word must appear (accents, case and curly quotes ignored, `normalize`; a one-letter word only at a word start); per result `matchRank` (title word starts, then title, then other text).
  - Sections Go to, Tasks, Events, Notes, Orders, House, Briefings, ones whose best result matches by title first; 5 each with Show all (`SECTION_LIMIT`).
  - Tasks: ordinary tasks (`searchText` in `tasks.ts`, as the Tasks search), open by due date then completed; meta = category + `taskMeta`, red when overdue.
  - Events: one per series (`seriesKey`; each holiday is its own, one across years), its next occurrence else its latest; "Today · 2:00 – 2:45 PM · Work".
  - Notes: title or first line, matched in text and findings, "Research ready/requested".
  - Orders: item; store, status, carrier, tracking, order number, notes; outstanding first; `orderTiming`, red when late.
  - House: one per job (open occurrence, else latest record); area, who, frequency, instructions, notes.
  - Briefings: title, agent, category.
- Picking: a page goes there (Settings opens the Settings sheet); a task or house job opens its task/maintenance sheet; an event opens `EventSheet`; a briefing opens the reader (desktop: the Briefings page); a note goes to Notes and opens there through `openNoteId`, the same path as a "Research ready" notification; an order goes to Orders and opens its sheet (`open` prop: opened once the list is ready, on the Done view for a done order; any other navigation clears it).
