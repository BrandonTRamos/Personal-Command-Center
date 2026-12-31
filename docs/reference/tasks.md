# Tasks

`src/screens/Tasks.tsx` and `src/desktop/TasksDesktop.tsx` share `taskList` in `src/lib/tasks.ts`. It groups open tasks by due date once. Filters affect group counts but leave tab totals unchanged.

## Late tasks, priority and group counts

- Use `isOverdue` for the Late group, `TaskCounts`, Today and the desktop rail. An open, non-waiting task is late before today or after its due time today. The exact due time still counts as on time.
- `lateLabel` gives “1 day late”, “2 days late” or “since 8 AM”. `LateText` in `src/components/TaskDueTag.tsx` reads the full date and time from `lateDue` after it.
- Red marks late or failed items. Show High in amber (`--high`) at the start of the second line and on the unselected High chip. Low is plain. Omit Normal.
- Phone puts the group name and count above the card (`.group-head-row` in `src/screens/tasks.css`). Desktop puts them on a tinted band inside its one card. Only the Late name is red. Rows reach the card edges, clipped by `.task-list`.
- At 390×844, two tasks each in Late, Today and Tomorrow must fit above the tab bar (`calendar-tasks.mjs`).

## Task row details, due tags and swipe actions

- `src/components/TaskRowDetails.tsx` draws the second line for Today and Tasks on both layouts. Order priority, category, waiting, repeat, reminder, note, agent and notes mark. Announce “Repeats”, “Reminder” and “from”. See One switch, one chip, one row in `app-shell.md`.
- Desktop Tasks is one table with a line per task: title and details, then due (Follow up on Waiting, Completed on Completed), repeats, category and Added by. Details include who a task is waiting on and `rowNote` (first line of notes or the agent's short note). Leave Added by empty for your own tasks. Creation time belongs in the task's details.
- `--tb-columns` in `src/desktop/desktop.css` sets the columns for the heading and rows. Below a 1080px list (a narrow window or open details) only due keeps its column and `TaskRowDetails` shows the rest. Hide one copy with CSS so nothing shows or reads out twice. Details drop to a second line when the title leaves them too little room.
- The column headings are hidden from screen readers. Each cell carries its own `sr-only` label.
- Desktop later, waiting and delete buttons appear on hover or keyboard focus and always on devices without hover. In the wide table they take Added by's place (keep them above it and only the buttons pressable, so the rest of the line opens the task), so without hover the agent stays in the details. Complete with the round checkboxes, red when late.
- Phone rows have no buttons. Tap for the task sheet, which also offers completion. Swipe right to complete.
- `TaskDueTag` in `src/components/TaskDueTag.tsx` puts lateness on the right in red. Waiting leaves that space empty and ends the detail line with the unabridged follow-up day.
- Otherwise `rowDue` in `src/lib/tasks.ts` shows time only under Today and Tomorrow (announce the day too), day and time further ahead. An agent note takes the day's place, leaving only the time.
- Swipe left or use desktop `src/components/LaterButton.tsx` for `oneDayLater` (tomorrow at earliest, otherwise due date + 1). On Today use the selected day and move a waiting task's follow-up.

## Headers, search and Added by

- The phone's floating `+` (`.fab`) appears inside the scroll area when the header `+` leaves view (`useInView` in `src/lib/useInView.ts`). Phone uses global search only.
- Desktop places search, Added by and tabs in the header above a full-width list. See `src/screens/tasks.css` and `src/desktop/desktop.css`.
- `src/components/TaskSearch.tsx` filters live. `matchesSearch` requires every word. Both “late” and “overdue” match late tasks. Escape clears search.
- `src/desktop/AddedByMenu.tsx` filters by source. Highlight it with the visible count while active. When filters hide everything use `emptyTasksText` from `src/lib/taskEmpty.ts` instead of All clear.
- Waiting marks due follow-ups with a dot. Hide zero counts on phone and completed counts until all history loads.

## Desktop task details and editing sheet

- `src/desktop/TasksDesktop.tsx` selects the row. `src/AppLayout.tsx` chooses the frame for `src/components/TaskDetailSheet.tsx`. At 1200px+ on desktop Tasks, `useFitsPanel` in `src/lib/useIsDesktop.ts` opens a side panel. Use a sheet elsewhere. House Jobs have their own.
- Only `Sheet`'s `panel` frame changes with width. Keep typed edits during resize. Cancel, X, Escape and switching tasks discard unsaved edits without asking.
- Save, Mark done and Skip close a sheet. The panel stays open, shows Saving… then Saved on confirmation, and offers Mark not done. Filtering the row away keeps the panel. Deletion or leaving Tasks closes it.
- `followTask` in `src/lib/taskDraft.ts` updates untouched fields from the list and preserves edits. During save, `TaskForm` ignores optimistic updates and rollbacks. A failure retains unsaved edits and restores Save.
- Move focus in on open and back to the row on close. Keep Save visible below a one- or two-line header (below 1340px) with `.sheet-panel .sheet` in `src/desktop/desktop.css`. See `task-details.mjs`.

## Filters and completed tasks

- Phone `src/components/FilterChips.tsx` allows one selection. Show High when applicable and sorted categories from that tab. Hide the strip without choices.
- `taskFilterChips`, `matchesTaskFilter`, `sameTaskFilter` and `TaskQuickFilter` in `src/lib/tasks.ts` ignore case and spacing in categories. Empty matches nothing.
- Keep the active chip pressed if the last match vanishes. Tap it or All to reset. Changing tabs resets too. Offer Show all for empty results (on Done, wait for full history).
- Disable dragging unless All is selected. A filtered group is incomplete.
- Both layouts use `sortCompleted` even when filtered or late. `doneAt` lacks time, so order each day's tasks by `updatedAt`. Share label cutoffs through `doneDay` (phone `taskMeta`, desktop `doneLabel`).

## Waiting on and follow-ups

- `src/lib/waiting.ts` is shared with MCP and notify. Who and follow-up day are optional. The desktop stopwatch and task sheet share `WaitingFields` in `src/components/WaitingSheet.tsx`. Hide the stopwatch for Booked Jobs (`canMoveToWaiting` in `src/lib/booking.ts`).
- Waiting leaves Upcoming and Today, suspends due-time reminders and never counts as late. On the follow-up day show it on Today and push at the morning brief time.
- `taskList` puts due follow-ups first, then longest waiting. Swipe right to complete or left to reopen. Reopening clears waiting fields. Completion keeps them for Undo. A repeating successor starts open.
- `setWaiting` in `useTasks` writes ordinary tasks directly. Route every House action through maintenance (including stopwatch and swipe via `maintenance.wait`) for version checks. Show refusals in red.

## Due dates and Move to today

- `groupOf` in `src/lib/tasks.ts` treats the weekend ahead on Sunday as the next one.
- In Upcoming show Move to today (`.overdue-rescue`) on the Late heading only for visible tasks due before today, excluding Booked Jobs (`movableOverdueTasks`). Today's timed late tasks stay in Late.
- Both layouts use `useMoveToToday`, `onReschedule` (`moveTask`) and `MovedToTodayUndo`.
- Undo (`role="status"`, `.task-undo.rescue-undo`) lasts eight seconds via `useUndoWindow` in `src/lib/useJustDone.ts`. `restorableRescued` skips tasks since completed, moved, set to waiting or Booked. Moves clear `sortOrder` permanently.

## Due times and reminders

- `src/components/DueTimeFields.tsx` uses `src/lib/taskTime.ts`, shared by MCP and notify. A time requires a date. A reminder requires a time. The Add task sheet and editor use the same repeat check for picker and Save.
- Times are local HH:MM. Choose a lead time (zero means at the due time, up to the day before in the UI) or a specific time on the due day. `reminderMoment` feeds `amplify/functions/notify/plan.ts`.
- Timed tasks sort first on their day and move to Late past their time. Show time on the right and a bell with the reminder text.

## Adding tasks, one-line entry and shortcuts

- `src/desktop/AddLine.tsx` owns its input state to avoid redrawing the list. `parseTaskLine` in `src/lib/taskLine.ts` parses entries such as “Book dentist tomorrow 3pm #Health”.
- Dates include today, tomorrow, a full weekday (next occurrence, never today), “next” plus weekday (next Monday–Sunday week), month and day (“Dec 25”, “12/25”, next year if past). A following year leaves the date as text.
- Times include “3pm”, “3:30 pm” and “15:30”. Without AM/PM use 24-hour time. Bare numbers stay text. In “April 2 pm” the number is a time.
- Include preceding “on” for dates and “at” for times when highlighting, removing from the title or restoring as text.
- `#category` must be one word containing a letter. The last date, time and category win. Earlier ones stay in the title. Default to today at submission, even across midnight.
- Backspace immediately after a recognized part or click it to restore words until edited (`keepPlain`). Keep the highlighted copy aligned with transparent input by matching font, padding and scroll.
- `taskLineLabel` in `src/lib/taskLineLabel.ts` previews the save. Reject lines with no title left. More options pre-fills `src/components/AddTaskSheet.tsx`. Cancel retains the line. Adding clears it.
- Desktop N focuses the line on Tasks and opens the sheet elsewhere (`src/lib/useNewTaskShortcut.ts`). Ignore it while typing, with a modifier or with a sheet open.
- Phone New task and note conversion focus Due during the opening tap so the native picker can appear. Default to today or Today's selected day.

## Notes and categories

- The ordinary Notes field maps to `Task.description`. On House Jobs that field holds instructions and `Task.notes` holds notes. `taskNotes` in `src/lib/tasks.ts` shows both, instructions first. The separate `note` is an agent's short line.
- Desktop Today opens notes via `src/components/TaskNotes.tsx`. Phone rows show a mark and desktop Tasks the first line. Both open notes with the task.
- One free-form category per task. Suggest loaded categories in `src/components/CategoryField.tsx` or type `#category` on desktop. Reuse spelling ignoring case (`cleanCategory`, `matchCategory`, `taskCategories`, shared with MCP).

## Drag to reorder

- Phone only, within one group on Today's task card or Tasks > Upcoming. Hold still for 400 ms to lift, drag and release. Exclude Waiting, Completed and any active chip except All.
- `src/components/ReorderList.tsx` uses `src/lib/useReorder.ts` and `SwipeRow`'s `reorder` prop. Ignore swipes while dragging. Block scrolling with a non-passive touchmove listener, auto-scroll near the edges and suppress the release tap.
- `dragBounds` and `dropIndex` in `src/lib/reorder.ts` compare the leading edge (top moving up, bottom moving down) to each neighbor's midpoint so both end slots work across unequal heights.
- `reorder` in `useTasks` writes zero-based `Task.sortOrder` only on changed rows. `sortTasks` puts arranged tasks first, then others in normal order on every layout.
- Moving days by swipe, Later or editing clears the position. A repeat's next occurrence keeps it (`occurrenceAfter`).

## Repeating tasks, Undo and stream repair

- Keep one open occurrence. Completion creates the next open, non-waiting task (`occurrenceAfter` in `src/lib/tasks.ts`). Undo removes only an unedited successor.
- Skip moves to the next date without completing. When `afterDelete` finds a next date, deleting an open occurrence also advances it. `removeTask` in `src/lib/useTasks.ts` updates the same row in one write to preserve links and the series.
- Explain that advance in `deleteTaskMessage`. Set Repeat to Never to end the series. Deleting a completed task adds nothing.
- The app flips `done`. Demo handles the whole operation locally. In production `amplify/functions/task-repeat` listens to edits on the Task DynamoDB stream (`amplify/backend.ts`) for every writer. Deletes require no server action.
- Write through the data API for live updates. Record `nextId` on completion. Adopt any existing unrecorded successor after interrupted writes or an Undo that retained edits. If a completion references a missing successor, create one.
- Undo rereads the current task before clearing `nextId`. A fast Undo's stream image can predate the link.
- See `task-repeat/decide.ts`, `task-repeat/series.ts` and `dataSeriesStore` in `task-repeat/store.ts`. Tests use `testTable.ts`.
- After three stream retries a failed batch drops. Daily `cleanup` first runs `repairSeries` at midnight UTC (`task-repeat/repair.ts`, `repair.test.ts`).
- Reread completed ordinary repeats from `SERVER_REPEATS_SINCE` (2026-10-23) missing `nextId`. Earlier versions created successors locally. Skip recorded links even if the target was deleted. Maintenance has separate Retry.
- Stream and repair share `createNext` and deterministic `nextOccurrenceId`. Concurrent creates adopt the winner without waiting. Ended series get nothing. Undo during repair takes back the successor.

## Repeat rules, dates and editor

- `Task.repeat` stores RFC 5545 RRULEs without DTSTART (e.g. `FREQ=MONTHLY;BYDAY=-1FR`). `src/lib/repeat.ts` is pure and shared with MCP.
- With `repeatFrom: due`, daily completion before any series end advances from the due date even if that produces today or an overdue date. Other fixed completions, Skip and Delete advance past missed dates.
- Pin fixed rules to the due weekday or month day. For days past 28 use `BYMONTHDAY=28..N;BYSETPOS=-1` to clamp short months. Decrement `COUNT` per occurrence.
- With `repeatFrom: done`, `plainInterval` ignores a single weekday, month day (including the 29th–31st form) or yearly month/day. Use completion plus the interval. Clamp month ends (Aug 31 plus three months is Nov 30, Feb 29 plus a year is Feb 28).
- Multiple days or months, last Friday and last-day rules find the next match after the later of completion and due date. `STEP` treats only daily, weekly, monthly and yearly as plain intervals. Shorter rules use pattern matching.
- Skip and Delete use the later of today and due date (`skipNext` in `src/lib/tasks.ts`). They always move forward.
- `src/components/RepeatField.tsx` offers presets, a custom editor, English/RRULE input and preview. `parseRule` also serves `add_task`. It accepts daily, weekly, monthly, yearly, annually, “every other day/week/month/year”, “every fortnight” and “fortnightly”. Invalid English, including parser exceptions, gets a readable failure.
- `ruleLabel` omits ignored days without rewriting stored rules. The library's `toText` mislabels some patterns.
- Node's ESM loader picks the CommonJS build of `rrule`, missing named exports. Use Vite, configured Vitest or Lambda's esbuild. Avoid plain tsx.

## Task window and loading completed history

- `useTasks` lists open tasks, completions in the last `RECENT_DONE_DAYS` (30) days and every maintenance row (`liveTaskFilter`, 1000 rows per request). Save just this window on device. The server scan still reads the whole table (item 10 in `improvements.md`).
- `taskFeed` in `src/lib/taskFeed.ts` uses unfiltered create, update and delete subscriptions instead of `observeQuery` so reopening an old task works.
- Opening Completed calls `loadCompleted` for all history. Until `allCompleted` show the loading message and hide Delete all completed.
