# Tasks

## Screens

- Phone and desktop share `taskList` in `src/lib/tasks.ts`.
- It groups open tasks by due date once and keeps the unfiltered tab counts.
- The desktop Quick add form and the Add task sheet share `src/components/AddTaskSheet.tsx`.
- Quick add owns its input state so typing leaves the list alone.
- The forms and task editor share `DueTimeFields` and pass the same repeat check to the picker and Save.
- Title with "N open · N overdue" and a + button.
- On the phone, once that + scrolls out of view a floating + appears at the bottom-right above the tab bar (`.fab`, sticky inside the screen's scroll area; `useInView` in `src/lib/useInView.ts`)
- Search box (`src/components/TaskSearch.tsx`, desktop only) filtering as you type: every word must appear somewhere in the task (title, notes, category, agent or "You", priority, repeat schedule, due date; `matchesSearch` in `src/lib/tasks.ts`).
- It sits above the grouped cards, and Escape clears it.
- The phone's Tasks screen has no search box of its own: the round search button in its header (global search) finds tasks
- Radar task cards and segmented Upcoming / Waiting / Completed views (`src/screens/tasks.css`, `src/desktop/desktop.css`).
- Waiting has a dot when a follow-up is due.
- Both layouts show open and waiting totals (the phone omits zero counts).
- The completed count only appears once all history is loaded, with the shorter label Done on the phone.
- The tab totals ignore filters and search.

### Filters and completed tasks

- Quick filter chips (phone Tasks, under the toggle): a sideways-scrolling single-pick strip (`.task-filters`) of All, High (red when selected, only when a task in the tab is High priority) and each category in use in that tab, sorted (`taskFilterChips`, `matchesTaskFilter`, `sameTaskFilter`, `TaskQuickFilter` in `src/lib/tasks.ts`; categories compared ignoring case and spacing; an empty category matches nothing).
- No strip when the tab has neither.
- The active chip stays in the strip, pressed, even once nothing is left under it (a task completed, moved to Waiting or re-categorised), so it can still be seen and cleared.
- Tapping the active chip or All goes back to All, and switching tabs resets it.
- Drag to reorder pauses while a chip other than All is on (the list is only part of each group).
- A chip with nothing left under it shows "No Home tasks here." with Show all (on Done, only once every completed task has loaded)
- Completed (phone and desktop, also while searching or filtering): latest completion day first, then the most recently changed (`doneAt` is a day only, so `updatedAt` orders a day's tasks), tasks with no completion day last, id as a final tie-break (`sortCompleted` in `src/lib/tasks.ts`).
- Older completed tasks that load later slot in by date.
- Each says when it was done: today, yesterday, the weekday for the six days before, then the date, with the year when it isn't this year ("Completed Oct 5"; `doneDay` behind `taskMeta` on the phone and `doneLabel` in the desktop column, so both switch at the same point)

### Waiting on and due dates

- Waiting on: a task can be open, waiting on someone else, or done (`src/lib/waiting.ts`, shared with the MCP tool and the notify function).
- The task sheet's Status switch (Open / Waiting on someone) sets it, with optional "Waiting on" (who) and "Follow up" (a date); saved as `waitingSince`/`waitingOn`/`followUp`.
- A stopwatch button on desktop task rows (Tasks, beside Edit; link-coloured while waiting; not on a Booked House Job, `canMoveToWaiting` in `src/lib/booking.ts`) opens just those fields: Move to Waiting, or Save / Back to open for a waiting task (`src/components/WaitingSheet.tsx`, whose `WaitingFields` the task sheet shares).
- Waiting tasks leave Upcoming and Today, never count as overdue, and their due-time reminder is paused.
- The Waiting tab groups them as Follow up (day reached) and Waiting (longest first); rows say "Waiting on Mike · 3 days", swipe right completes, swipe left ("Open") puts it back to open (`setWaiting` in `useTasks`; on a House Job's row, the stopwatch and this swipe go through the House waiting action, `maintenance.wait`, as completing and deleting a Job's row do, so its refusals and version check apply and a refusal shows its red message; ordinary tasks are written directly).
- On the follow-up day the task shows on Today again and a push goes out at the morning brief time.
- Going back to open clears the waiting fields; completing keeps them, so unchecking returns it to waiting.
- The next occurrence of a repeating task starts open
- Groups: Overdue, Today, Tomorrow, This week (weekdays before the coming weekend), This weekend (its Sat/Sun), Next week (Mon–Sun after it), Later (`groupOf` in `src/lib/tasks.ts`; on a Sunday the weekend ahead is the next one).
- Both layouts show a count badge in each card heading for the tasks left after filtering.
- Move to Today (phone, Upcoming): a text button on the Overdue heading (`.overdue-rescue`) moves every overdue task showing under the current chip to today in one tap, through the same `onReschedule` (`moveTask`) as the swipe.
- Booked House Jobs are left out (`movableOverdueTasks` in `src/lib/tasks.ts`: open, not waiting, dated, not `isBooked`), so it never clears an appointment or brings up the "Clear the booking?" sheet; the button shows only while there is something it can move.
- Then "Moved “…” to Today" / "Moved N overdue tasks to Today" with Undo for 8 seconds (`role="status"`, `.task-undo.rescue-undo`), which puts back each task's old due date, skipping any completed, moved again, set to waiting or Booked since (`restorableRescued` in `src/lib/tasks.ts`; the 8 seconds come from `useUndoWindow` in `src/lib/useJustDone.ts`).
- Undo doesn't restore a dragged place (`sortOrder`, cleared by any move)
- Due time and reminder: with a due date a task can have a time ("HH:MM", app timezone); with a time, a push reminder either some minutes/hours before (0 = at the time, up to the day before) or at a set time on the due date (`src/components/DueTimeFields.tsx`; rules and labels in `src/lib/taskTime.ts`, shared with the MCP tool and the notify function: no time without a date, no reminder without a time).
- Timed tasks sort first on their day; one due today whose time has passed shows red and counts as overdue but stays under Today.
- Rows show the time (Today: on the right) and a bell for a reminder (`src/components/ReminderTag.tsx`)

### Adding tasks and notes

- Desktop Quick add (Tasks sidebar): its Due field follows today, moving on at midnight while the tab stays open, until a date (or No date) is picked, which is then kept, even today's date (`quickAddDue`/`chooseDue` in `src/lib/quickAdd.ts`).
- The repeat picker's suggestions use that same date
- On the phone, New task focuses Due during the opening tap so the native date picker can appear (`AddTaskSheet`).
- It starts with today or the day selected on Today, and also opens Due when making a note into a task
- Notes: one "Notes" field per task (add sheet, task sheet, desktop Quick add), stored in `Task.description`.
- `Task.notes` is a House Job's own notes (its instructions are `description`); `taskNotes` (`src/lib/tasks.ts`) shows a Job's row with both, instructions first.
- Not to be confused with `note`, the short agent-set line under a title ("3 emails")
- Notes button: task rows with notes (Today on the phone; Today and Tasks on desktop) get a notes icon that pops up just the notes, with Close and Edit task (`src/components/TaskNotes.tsx`).
- Rows without notes show no button.
- On the phone's Tasks screen a small notes mark sits in the row's details instead, and the notes open with the task

### Rows and reordering

- Rows: title, due date (red if overdue), category, source for agent-created tasks, "↻ Every Mon" for repeating tasks.
- On the phone's Tasks screen each row is the title with a quiet details line under it (an agent's note, or a done/waiting status, then priority, repeat, reminder, category, source and a notes mark; left out when empty) and the due date in a chip on the right, red when overdue (`dueChip`/`TaskRowDetails` in `src/screens/Tasks.tsx`, `.task-row` in `src/index.css`);
  - an open High-priority task's row also has a 3px red (`--danger`) bar down its left edge (`.task-row-high`, a `::before` on the row's moving `.swipe-content`, so it slides with swipes and lifts with a drag; the High tag stays in the details as the text cue);
  - a task with an agent's note shows the note in the details instead of the chip.
- The rows have no buttons: tapping a row opens the task sheet, which has Status (waiting), Notes, the Added date and Delete.
- No checkbox on the phone (swipe right to complete; the task sheet's Mark done / Mark not done does it without swiping); checkboxes on desktop.
- Swipe left moves a task a day later: "Tomorrow" for one due today, overdue or undated, "Next day" (its own date + 1) for one due later (`oneDayLater` in `src/lib/tasks.ts`).
- Desktop has no swipe, so open rows on Today and Tasks get a calendar-arrow button that does the same (`src/components/LaterButton.tsx`; on Today it follows the day shown and moves a waiting task's follow-up, as the swipe does).
- The desktop Tasks cards put priority, source and the added date under each title so the date and action buttons fit alongside them.
- Quick add and Added by remain in the second column, below the list on narrow desktops
- Drag to reorder (phone, Today's task card and the Tasks tab's Upcoming groups): touch and hold a row (400 ms, without moving) and it lifts; drag it up or down and the others slide out of the way; let go to drop.
- Only within its list (Today, Tomorrow, …), not while a filter chip other than All is on, not on Waiting or Completed.
- The new order is saved as `Task.sortOrder` (0, 1, 2, … top to bottom; only changed rows are written, via `reorder` in `useTasks`) and `sortTasks` puts arranged tasks first in that order, then the rest (new ones, ones moved from another day) in the usual order, so Today, Tasks and desktop all show the same order.
- Moving a task to another day (swipe left, Later button, or a new date in the task sheet) clears its place; the next occurrence of a repeating task keeps it (`occurrenceAfter`).
- Gesture: `src/lib/useReorder.ts` (a non-passive touchmove listener on the list blocks scrolling during a drag; auto-scrolls near the screen's top and bottom edges; the release doesn't count as a tap), `src/components/ReorderList.tsx`, `reorder` prop on `SwipeRow` (which ignores a row being dragged); math in `src/lib/reorder.ts`.
- No dragging on desktop yet
- Categories: free-form, one per task, typed in the add/edit sheets and desktop quick add with the ones in use suggested (`src/components/CategoryField.tsx`).
- A category that matches an existing one apart from case takes the existing spelling (`cleanCategory`, `matchCategory`, `taskCategories` in `src/lib/tasks.ts`, shared with the MCP tool)

## Repeating tasks

- One open occurrence at a time: completing it creates the next (same title, notes, category, due time, reminder and schedule); unchecking removes that next one again if it hasn't been edited.
- The next one starts open, not waiting.
- Skip (task sheet) moves it to the next date without completing.
- Deleting the open occurrence doesn't end the series (Brandon's decision, 2026-11-15; Repeat: Never does that): the app doesn't remove it but turns it into the next occurrence in one write (`afterDelete` in `src/lib/tasks.ts`: the date Skip would give, open and not waiting; links unchanged), so no failure can leave the series without an open occurrence, and the delete confirmation says so ("…the next one will come up on Sat, Nov 21. To stop it repeating, set Repeat to Never instead.", `deleteTaskMessage`).
- Deleting a completed occurrence adds nothing.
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
- Rules are RFC 5545 RRULEs without DTSTART in `Task.repeat` (e.g.
- `FREQ=MONTHLY;BYDAY=-1FR`), parsed with the `rrule` library.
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
- The picker (`src/components/RepeatField.tsx`): presets for the due date, a custom editor (every N days/weeks/months/years; weekdays; days of the month incl. "last"; "the first/last Monday/day/weekday/weekend day"; months; ends never/on a date/after N times), or a typed rule in English or RRULE, with a preview of upcoming dates.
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
