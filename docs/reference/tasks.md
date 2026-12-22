# Tasks

## Screens

- Phone and desktop share `taskList` in `src/lib/tasks.ts`.
- It groups open tasks by due date once and keeps the unfiltered tab counts.
- Late means one thing everywhere: `isOverdue` in `src/lib/tasks.ts` (due before today, or due today with its time passed, and neither done nor waiting; not late at the exact due time).
  The Late group holds exactly those tasks, so its count matches `late` in the header (`TaskCounts`) and the count on Today.
- `lateLabel` words it ("1 day late", "2 days late", "since 8 AM") and `lateDue` gives the full due date and time read out after it (`LateText` in `src/components/TaskDueTag.tsx`).
- Red is only for late or failed.
  High priority is the amber word "High" (`--high`) at the start of a row's second line. The High chip's word is the same amber until it is chosen, then it looks like any other chosen chip.
  Low is a plain word; Normal shows nothing.
- On both layouts a group's name and count stand on the page above its card (`.group-head-row` in `src/screens/tasks.css`). Late's name is red, its count isn't.
  Rows reach the card's edges, and the card (`.task-list`) clips them at its corners.
  On the phone, Late, Today and Tomorrow with two tasks each fit above the tab bar at 390×844 (`calendar-tasks.mjs` checks it).
- The one-line add on desktop (`src/desktop/AddLine.tsx`) owns its input state so typing leaves the list alone.
- The Add task sheet (`src/components/AddTaskSheet.tsx`) and task editor share `DueTimeFields` and pass the same repeat check to the picker and Save.
- A row's second line is `src/components/TaskRowDetails.tsx` in all four lists (phone and desktop, Today and Tasks): High or Low, category, waiting, repeat, reminder, note, agent, notes mark. See "One switch, one chip, one row" in `app-shell.md` for its look.
  Repeats, reminders and the agent are read out as "Repeats:", "Reminder:" and "from".
- Desktop Tasks rows show who a task is waiting on, and the first line of the notes (`rowNote`, or an agent's short note without any). The due date is on the right.
  When it was added is only in the details.
- Desktop row buttons (later, waiting, delete) show on hover and keyboard focus, and always on screens without hover.
- See `src/screens/Tasks.tsx` and `src/desktop/TasksDesktop.tsx` for headers and tabs.
  The phone’s floating `+` appears only when the header `+` scrolls away (`.fab` sticky inside the scroll area, `useInView` in `src/lib/useInView.ts`).
- Desktop `src/components/TaskSearch.tsx` filters live.
  Every word must match (`matchesSearch` in `src/lib/tasks.ts`).
  Late tasks match both "late" and "overdue".
  Escape clears it.
  Phone uses global search only.
- Desktop search, the Added by menu (`src/desktop/AddedByMenu.tsx`) and the tabs sit in the page header, and the list uses the full width.
  Added by hides tasks by who added them. Its button is highlighted and counts what's shown ("Added by: 3 of 4") while a filter is on.
  When it hides everything in a tab, the list says so instead of "All clear" (`emptyTasksText` in `src/lib/taskEmpty.ts`).
- Tab totals ignore filters and search.
  Waiting marks due follow-ups with a dot.
  Phone hides zeroes.
  Hide completed counts until all history loads.
  See `src/screens/tasks.css` and `src/desktop/desktop.css` for styling.

### Details beside the list

- Selecting a task on desktop Tasks opens `TaskDetailSheet` beside the list at 1200px and wider (`useFitsPanel` in `src/lib/useIsDesktop.ts`). Narrower windows and other pages get the usual sheet, and House Jobs always open their own.
- It's one component either way: `panel` on `Sheet` changes only the frame, so resizing the window keeps what's typed.
- Cancel, the X, Escape or selecting another task drops unsaved edits without asking, as in the sheet.
- The sheet closes after Save, Mark done or Skip. The panel stays on its task: Save reads "Saving…", then "Saved" once the save has gone through, and Mark not done takes a completion back. It closes when the task is deleted or Tasks is left.
- When the task changes from the list, `followTask` in `src/lib/taskDraft.ts` gives untouched fields the new values and keeps edited ones, so a later Save can't put an old date back.
- A failed save keeps every edit in the panel, unsaved, and the button goes back to Save. The form ignores the task while a save is under way, because the list shows the edits before they're saved and may undo them (`TaskForm` in `src/lib/taskDraft.ts`).
- The panel doesn't depend on the tab, search or Added by, so it stays open when its row is filtered out.
- Opening moves focus into the panel, and closing returns it to the row.
- Its height allows for the page header, one line or two below 1340px (`.sheet-panel .sheet` in `src/desktop/desktop.css`), so Save is in view when it opens. `task-details.mjs` checks this.

### Filters and completed tasks

- The phone's filter chips (`src/components/FilterChips.tsx`) are single-select.
  Offer High only for High tasks, plus sorted categories in that tab.
  Hide when no choices remain.
  See `taskFilterChips`, `matchesTaskFilter`, `sameTaskFilter`, `TaskQuickFilter` in `src/lib/tasks.ts`.
  Categories ignore case and spacing.
  Empty matches nothing.
- The active chip stays in the strip, pressed, even once nothing is left under it (a task completed, moved to Waiting or re-categorised), so it can still be seen and cleared.
- Tapping the active chip or All goes back to All, and switching tabs resets it.
- Drag to reorder pauses while a chip other than All is on (the list is only part of each group).
- Offer Show all for empty results (on Done only after loading all history).
- Both layouts use `sortCompleted` in `src/lib/tasks.ts` even for filtered and late results.
  `doneAt` lacks time, so `updatedAt` orders each day.
  Keep label cutoffs identical via `doneDay` (phone `taskMeta`, desktop `doneLabel`).

### Waiting on and due dates

- Waiting state lives in `src/lib/waiting.ts` (also MCP and notify).
  Who and follow-up date are optional.
  Desktop stopwatch and task sheet share `WaitingFields` in `src/components/WaitingSheet.tsx`.
  Hide the stopwatch for Booked Jobs (`canMoveToWaiting` in `src/lib/booking.ts`).
- Waiting tasks leave Upcoming and Today, never count as late, and their due-time reminder is paused.
- See `taskList` for Waiting groups (due follow-ups, then longest waiting first).
  Swipe right to complete or left to reopen (`setWaiting` in `useTasks`).
  Like completion and deletion, stopwatch and swipe on House Jobs must use the House action (`maintenance.wait`) for version checks and refusals.
  Show refusals in red.
  Write ordinary tasks directly.
- On the follow-up day the task shows on Today again and a push goes out at the morning brief time.
- Going back to open clears the waiting fields; completing keeps them, so unchecking returns it to waiting.
- The next occurrence of a repeating task starts open
- See `groupOf` in `src/lib/tasks.ts`.
  On Sunday the weekend ahead is the next one.
  Counts beside group names reflect filtering.
- Move to today (`.overdue-rescue`, on the Late heading in Upcoming, phone and desktop) uses `onReschedule` (`moveTask`) for visible tasks due before today only. Both share `useMoveToToday` and `MovedToTodayUndo`.
  Tasks already due today (past their time) stay in Late.
  Exclude Booked Jobs to preserve appointments and avoid the clearing prompt.
  Hide if none qualify (`movableOverdueTasks` in `src/lib/tasks.ts`).
- Undo (`role="status"`, `.task-undo.rescue-undo`) lasts 8 seconds (`useUndoWindow` in `src/lib/useJustDone.ts`).
  Restore dates except for tasks since completed, moved, set to waiting or Booked (`restorableRescued` in `src/lib/tasks.ts`).
  Moves clear `sortOrder` permanently.
- Due time and reminder: with a due date a task can have a time ("HH:MM", app timezone); with a time, a push reminder either some minutes/hours before (0 = at the time, up to the day before) or at a set time on the due date (`src/components/DueTimeFields.tsx`; rules and labels in `src/lib/taskTime.ts`, shared with the MCP tool and the notify function: no time without a date, no reminder without a time).
- Timed tasks sort first on their day; one due today whose time has passed is late and moves to the Late group.
- Rows show the time on the right and a bell with the reminder's words

### Adding tasks and notes

- Desktop adds from one typed line above the list, such as "Book dentist tomorrow 3pm #Health". `parseTaskLine` in `src/lib/taskLine.ts` reads it.
  - Dates: today, tomorrow, a weekday's full name (the next one, never today), "next" plus a weekday (in the Monday-to-Sunday week after this one), and a month and day ("Dec 25", "12/25"; next year once past). One followed by a year is left as words.
  - Times: "3pm", "3:30 pm" and "15:30". A time without am or pm is on the 24-hour clock, so "3:30" is 3:30 AM. Bare numbers are never times. In "April 2 pm" the number is a time, not a day.
  - "on" right before a date and "at" right before a time belong to that part: highlighted, left out of the title, and given back when it's turned into words.
  - `#category` is one word with at least one letter. It takes an existing category's spelling (`matchCategory`), or makes a new one.
  - The last date, time and category win. Earlier ones stay in the title.
  - No date means today, with or without a time. It's worked out from the current time, so a line left open moves on at midnight.
  - Backspace right after a recognised part, or clicking it, turns it back into words until those words are edited (`keepPlain`).
  - `taskLineLabel` in `src/lib/taskLineLabel.ts` words what will be saved, shown beside the line.
  - A line with only recognised parts has no title and can't be added.
  - The highlights are a copy of the words drawn over the input, whose own text is transparent. Both must keep the same font, padding and scroll position.
  - More options opens the Add task sheet with everything recognised filled in. Cancel keeps the line; adding clears it.
- N on desktop focuses the line on Tasks and opens the Add task sheet elsewhere (`src/lib/useNewTaskShortcut.ts`).
  It does nothing while typing, with a modifier key or with a sheet open.
- On the phone, New task focuses Due during the opening tap so the native date picker can appear (`AddTaskSheet`).
- It starts with today or the day selected on Today, and also opens Due when making a note into a task
- Notes: one "Notes" field per task (add sheet, task sheet), stored in `Task.description`.
- `Task.notes` is a House Job's own notes (its instructions are `description`); `taskNotes` (`src/lib/tasks.ts`) shows a Job's row with both, instructions first.
- Not to be confused with `note`, the short agent-set line under a title ("3 emails")
- On desktop Today, rows with notes have a button that opens them (`src/components/TaskNotes.tsx`).
  Phone rows show a mark and desktop Tasks the first line. Both open notes with the task.

### Rows and reordering

- What's at the right of a phone row: `TaskDueTag` in `src/components/TaskDueTag.tsx`.
  - a late task always says how late it is, in red words;
  - an open task that isn't late shows when it's due (`rowDue` in `src/lib/tasks.ts`): only the time under Today and Tomorrow, where the day is read out but not drawn, and the day and time further ahead. An agent's note stands for the day, so then only the time shows, and a note that says no more than that ("Tonight" on a task due today at 6 PM) leaves the details and is read out with the time (`detailNote`);
  - a waiting task shows nothing there. Its details end with the day to follow up ("Follow up Mon, Oct 26"), which is never shortened.
- Phone rows have no buttons.
  Tap opens the task sheet, which must support completion without swiping.
  Swipe right completes.
  Desktop uses checkboxes.
- Swipe left uses `oneDayLater` in `src/lib/tasks.ts` (tomorrow at earliest, otherwise due date + 1).
- Desktop has no swipe, so open rows on Today and Tasks get a calendar-arrow button that does the same (`src/components/LaterButton.tsx`; on Today it follows the day shown and moves a waiting task's follow-up, as the swipe does).
- Drag to reorder (phone, Today's task card and the Tasks tab's Upcoming groups): touch and hold a row (400 ms, without moving) and it lifts; drag it up or down and the others slide out of the way; let go to drop.
- Only within its list (Late, Today, Tomorrow, …), not while a filter chip other than All is on, not on Waiting or Completed.
- The new order is saved as `Task.sortOrder` (0, 1, 2, … top to bottom; only changed rows are written, via `reorder` in `useTasks`) and `sortTasks` puts arranged tasks first in that order, then the rest (new ones, ones moved from another day) in the usual order, so Today, Tasks and desktop all show the same order.
- Moving a task to another day (swipe left, Later button, or a new date in the task sheet) clears its place; the next occurrence of a repeating task keeps it (`occurrenceAfter`).
- Gesture: `src/lib/useReorder.ts` (a non-passive touchmove listener on the list blocks scrolling during a drag; auto-scrolls near the screen's top and bottom edges; the release doesn't count as a tap), `src/components/ReorderList.tsx`, `reorder` prop on `SwipeRow` (which ignores a row being dragged); pure bounds and slot math in `src/lib/reorder.ts` (`dragBounds`, `dropIndex` compares the dragged row's leading edge—top when moving up, bottom when moving down—against each neighbor's midpoint so first and last positions stay reachable across equal and unequal row heights).
- No dragging on desktop yet
- Categories: free-form, one per task, typed in the add/edit sheets with the ones in use suggested (`src/components/CategoryField.tsx`), or as `#category` in the desktop line.
- A category that matches an existing one apart from case takes the existing spelling (`cleanCategory`, `matchCategory`, `taskCategories` in `src/lib/tasks.ts`, shared with the MCP tool)

## Repeating tasks

- Keep one open occurrence.
  Completion creates the next (`occurrenceAfter` in `src/lib/tasks.ts`), always open and never waiting.
  Unchecking removes it only if unedited.
- Skip (task sheet) moves it to the next date without completing.
- When `afterDelete` in `src/lib/tasks.ts` finds a next date, Delete advances the open occurrence like Skip.
  `removeTask` in `src/lib/useTasks.ts` updates the same row in one write.
  This preserves links and avoids losing the series if deletion succeeds but creating a replacement fails.
  Explain the advance in `deleteTaskMessage`.
  Set Repeat to Never to stop repetition (Brandon’s decision, 2026-11-15).
  Deleting completed tasks adds nothing.
- The server does this, not the app: `amplify/functions/task-repeat` runs on the Task table's DynamoDB stream (edits only, wired in `amplify/backend.ts`), so it works whichever device, app version or agent completes the task.
- It writes through the data API so open apps get live updates, records the new occurrence as `nextId` on the completed one, and adopts a next occurrence that exists unrecorded (made by a run that failed before recording it, or left by an Undo because it had been edited) instead of adding a second.
- Undo reads the task as it is now (a quick Undo's stream image can predate the recorded `nextId`) and clears `nextId`; a completion whose recorded `nextId` no longer exists gets a new next occurrence.
- The app only flips `done` (demo mode still does it all locally).
- Deletions need nothing from the server: the app moves a deleted open occurrence instead of removing it (above), and task-repeat's own Undo removals and deletions of completed rows don't continue a series.
- Decision logic: `task-repeat/decide.ts`; making and taking back occurrences: `task-repeat/series.ts` (behind a small store interface, `dataSeriesStore` in `task-repeat/store.ts`, tested with an in-memory table in `testTable.ts`).
- Safety net: the stream retries a failing batch three times and then drops it, so the daily `cleanup` function (midnight UTC) first runs `repairSeries` (`task-repeat/repair.ts`, tested in `repair.test.ts`): every completed ordinary repeating task that never recorded a `nextId` (completed from `SERVER_REPEATS_SINCE`, 2026-10-23, on; before that the app made next occurrences without recording them) is re-read and gets its next occurrence through the same `createNext` (adopting one made but never recorded; none for an ended series).
- No waiting period: the next occurrence's id is fixed per task (`nextOccurrenceId`), so when the stream and the repair make it at once the second create is refused and adopts the first; a task unchecked while the repair makes it has that occurrence taken back.
- A task whose recorded `nextId` was deleted is left alone: the series may carry on past a deleted completed occurrence, and a deleted open one is never actually removed (it moves to its next date).
- Maintenance is left alone too (it has its own Retry).
- Rules are RFC 5545 RRULEs without DTSTART in `Task.repeat` (e.g. `FREQ=MONTHLY;BYDAY=-1FR`), parsed with the `rrule` library.
- With `repeatFrom: due`, completing a daily task before its series end date (if set) advances from its due date, so the next scheduled day can be today or overdue.
- Other fixed-schedule completions, Skip and Delete advance past missed dates.
- With `repeatFrom: done`, a part of the rule that names just one day is ignored (one weekday on a weekly rule, one day of the month on a monthly rule incl. the 29th–31st form, one month and day on a yearly rule; `plainInterval`), so presets and custom-editor rules count from completion too: the next occurrence is the completion day + the interval, with months clamped (3 months after Aug 31 is Nov 30; a year after Feb 29 is Feb 28).
- A pattern rule (several weekdays, "last Friday", the last day, several days or months) gives its next matching date after the later of the completion day and the due date, so an early completion never brings the same date back.
- Skip and Delete count the same way from the later of today and the occurrence's due date (`skipNext` in `src/lib/tasks.ts`), so they always move it later.
- Only daily, weekly, monthly and yearly rules have a plain interval (`STEP`); a hand-edited hourly or shorter rule is treated as a pattern.
- Stored rules aren't rewritten; `ruleLabel` leaves the ignored day out ("Every week after done").
- Fixed-schedule rules are pinned to the due date's weekday/day so they don't drift; days past the 28th use `BYMONTHDAY=28..N;BYSETPOS=-1` to land on the last day of shorter months.
- `COUNT` counts down per occurrence.
- All logic is in `src/lib/repeat.ts` (no DOM or AWS imports; the MCP endpoint uses it too).
- See `src/components/RepeatField.tsx` for due-date presets, custom editor, English/RRULE input and preview.
- `parseRule` (shared by the picker and `add_task`) also accepts "daily/weekly/monthly/yearly/annually", "every other day/week/month/year" and "every fortnight"/"fortnightly", which rrule's English parser can't read; any English it can't understand (including phrases that make rrule throw) gets the readable "Couldn't understand …" message.
- Labels come from `ruleLabel` (rrule's own `toText` mislabels some rules).
- Node's ESM loader picks rrule's CommonJS build, which lacks named exports; Vite, Vitest (configured) and the Lambda bundler (esbuild) are fine.
- Don't run files that import it with plain tsx.

## Task window

- Task window: tasks don't use `observeQuery`.
- `useTasks` lists open tasks, tasks completed in the last `RECENT_DONE_DAYS` (30) days and every maintenance row (`liveTaskFilter`, 1000 rows per request) and keeps them live through unfiltered create/update/delete subscriptions, so a change to a task outside the window (an old one reopened) still shows (`taskFeed` in `src/lib/taskFeed.ts`).
- Opening the Completed tab (phone or desktop) calls `loadCompleted`, a one-off list of every completed task; until `allCompleted` the tab says older ones are loading and hides "Delete all completed".
- Only the window is saved on the device.
- Task categories are suggested from the loaded tasks.
- The scan itself still reads the whole table server-side (no index yet; see improvements.md item 10).
