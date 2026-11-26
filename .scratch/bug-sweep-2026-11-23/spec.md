# Bug sweep, Nov 23, 2026: the seven high findings

**Status:** done

Terms in capitals (Job, Occurrence, Anchor, Booked, Vendor, Service history) are defined in `GLOSSARY.md`. The booking rules follow `docs/adr/0001-house-booking-reuses-due-date-and-waiting.md`.

This spec covers the seven findings ranked highest in the read-through of the whole repo on Nov 23, 2026. Each was found by reading the code; the ones marked "reproduced" also failed in a throwaway test. None has been fixed yet. The earlier sweep's tickets are in `.scratch/bug-sweep/` and are separate.

## Problem Statement

Seven things in the app do the wrong thing today:

1. **Holidays and contacts' birthdays act as one event.** (reproduced) Searching "christmas" with Christmas Eve and Christmas Day on the calendar returns only one of them. Choosing "Same as…" or "Not the same event" for one holiday applies to every holiday on that calendar: merging Christmas Eve with a family trip also merges Christmas Day into the trip. The same happens for birthdays that come from the older contacts Birthdays calendar.
2. **The sign-in screen can come up blank.** After a deploy, a device still running the previous version that signs out, or whose session runs out, shows an empty page instead of the sign-in screen. Reloading doesn't help; only force-closing the app does. The same blank page shows when signed out with no connection.
3. **"After completing" repeats aren't counted from completion.** (reproduced) A task set to repeat "Every 3 months on the 23rd, after completing" and completed on Dec 13 comes back on Dec 23, ten days later. A weekly Monday task set to "After completing" and done on the Saturday before comes back on that same Monday. Every repeat picked from the presets or built in the custom editor is affected; only rules typed as plain intervals ("every 3 months") work as described.
4. **Undo of "Make it a task" can lose the item.** On a slow connection, tapping Make it a task on a note and then Undo before the task has saved leaves the note hidden for good, with no task either. The same sequence on a brief item leaves it checked off with no task. In both cases the item is on neither screen.
5. **A seasonal Job done before its Anchor day comes back in the same season.** (reproduced) A Fall Job with Anchor Oct 1 that was Booked for Sep 20 and completed that day gets its next Occurrence due Oct 1, eleven days later, instead of next October. The same happens when the due date is edited to before the Anchor day, in the app or by an agent.
6. **One failed settings read sends pushes with the default settings.** If the notification settings can't be read during a run of the push sender, it carries on with the defaults: the morning brief goes out at 7:30 even when Brandon has it off or set for later, and event reminders go out even when they're off. Because that brief is then recorded as sent, the brief at his chosen time is skipped that day.
7. **The desktop stopwatch puts a Booked Job into Waiting.** On desktop Tasks, the stopwatch on a Booked Job's row moves it to Waiting. The job details refuse this ("Clear the booking first"), but the row's button skips that check. The Job then leaves Today and Upcoming and doesn't show on Today on its appointment day, while its details still say it is Booked.

## Solution

1. Each holiday and each contacts' birthday is its own event series. Search lists them separately, and a merge or split choice covers only the event it was made on (and its repeats).
2. When the sign-in screen can't load, the app looks for a newer version, switches to it and reloads by itself. If that doesn't fix it, Brandon sees a message with a Try again button, never a blank page.
3. "After completing" always means the interval counted from the day the task was completed: three months after Dec 13 is Mar 13. The label says what will happen ("Every 3 months after done").
4. Undo always wins. Whatever the connection is doing, tapping Undo after Make it a task leaves the note or brief item back where it was and no task.
5. A seasonal Job comes due once per season. Completing its Occurrence, early or late, moved or not, schedules the next one for the following year's Anchor.
6. The push sender never guesses the settings. If it can't read them, that run sends nothing and the next run tries again.
7. A Booked Job can't be moved to Waiting from anywhere. The desktop row doesn't offer it, and every route to Waiting for a Job goes through the same checks as the job details.

## User Stories

### 1. Holidays and birthdays as separate events

1. As Brandon, I want a search for "christmas" to list Christmas Eve and Christmas Day separately, so that I can open either one.
2. As Brandon, I want each holiday to count as its own event in search, so that one holiday doesn't hide the others.
3. As Brandon, I want "Same as…" on one holiday to merge only that holiday with the event I picked, so that other holidays don't get pulled into it.
4. As Brandon, I want "Not the same event" on one holiday to split only that holiday, so that other holidays can still merge with their matching events.
5. As Brandon, I want a holiday that repeats every year to keep one merge choice across the years, so that I don't have to make it again each year.
6. As Brandon, I want birthdays from the older contacts Birthdays calendar to be separate events too, so that a choice about one person's birthday doesn't apply to everyone's.
7. As Brandon, I want an all-day or multi-day event to still be one series across the days it covers, so that this fix doesn't split trips and all-day events into one event per day.
8. As Brandon, I want merge choices I've already made on ordinary events to keep working, so that nothing I set up is lost.

### 2. Sign-in screen that always loads

9. As Brandon, I want the sign-in screen to appear after I sign out even if a new version was deployed since I opened the app, so that I'm never left on a blank page.
10. As Brandon, I want the app to switch to the new version by itself when the sign-in screen can't load, so that I don't have to force-close it.
11. As Brandon, I want that automatic reload to happen at most once, so that a real outage doesn't make the app reload in a loop.
12. As Brandon, I want a clear message and a Try again button when the sign-in screen still can't load, so that I know what's wrong and can retry.
13. As Brandon, I want that same message when I'm signed out and offline, so that I see why I can't sign in instead of an empty screen.
14. As Brandon, I want signing in to work as before once the screen has loaded, so that this fix changes nothing in the normal case.
15. As Brandon, I want the sign-in screen to stay out of the files saved for offline use, so that installing and updating the app stays as small as it is now.

### 3. "After completing" repeats

16. As Brandon, I want a task set to repeat "Every 3 months, after completing" to come back three months after the day I completed it, so that the gap is what I asked for.
17. As Brandon, I want that to hold whichever way I made the rule (a preset, the custom editor or typed), so that the picker and typed rules agree.
18. As Brandon, I want a weekly "After completing" task done early to come back a week after I did it, so that it doesn't reappear on the date I just cleared.
19. As Brandon, I want a monthly "After completing" task completed on the 31st to come back on the last day of a shorter month, so that it doesn't skip a month.
20. As Brandon, I want a yearly "After completing" task to come back a year after I did it, so that it follows when the work was really done.
21. As Brandon, I want the repeat label to say "Every 3 months after done" rather than naming a day that no longer applies, so that the label matches what will happen.
22. As Brandon, I want "After completing" tasks I already have to follow this rule the next time I complete them, so that I don't have to edit each one.
23. As Brandon, I want an "After completing" rule that names a pattern (every weekday, the last Friday of the month) to give the next matching date after I complete it, so that those rules keep their meaning.
24. As Brandon, I want such a pattern rule completed early to skip the date I just completed, so that the same occurrence doesn't come straight back.
25. As Brandon, I want an end date or a remaining count on the rule to still end the series, so that a repeat I limited stops when I said.
26. As Brandon, I want "On a schedule" repeats to behave exactly as they do now, so that this fix doesn't move my fixed-day tasks.
27. As an agent, I want `add_task` with `repeat_from: done` to follow the same rule, so that tasks I add repeat the way Brandon's do.
28. As Brandon, I want House Jobs on monthly, quarterly and yearly intervals to keep counting from completion as they do now, so that the fix doesn't change my Service history schedule.

### 4. Undo of "Make it a task"

29. As Brandon, I want Undo after making a note into a task to always bring the note back, so that a slow connection can't hide it for good.
30. As Brandon, I want Undo after making a brief item into a task to always put the item back on the brief, so that it isn't left checked off with no task.
31. As Brandon, I want the task to be gone after that Undo, so that I'm not left with both the item and a task.
32. As Brandon, I want the note or brief item to reappear the moment I tap Undo, so that the app still feels instant.
33. As Brandon, I want no error message when my Undo simply arrives before the task had saved, so that I'm not told something failed when it worked.
34. As Brandon, I want the note or brief item to come back by itself when the task can't be saved, as it does today, so that a failed move loses nothing.
35. As Brandon, I want a snoozed brief item I made into a task and then undid to keep its earlier snooze time, as it does today, so that it stays on the right day's brief.
36. As Brandon, I want two quick changes to the same row to reach the server in the order I made them, so that the last thing I did is what sticks.

### 5. Seasonal Jobs done before the Anchor day

37. As Brandon, I want a Fall Job I had Booked for Sep 20 and completed that day to come due next October, so that I'm not asked to do it again in eleven days.
38. As Brandon, I want a Spring Job whose due date I moved to before its Anchor day to come due next spring once I complete it, so that moving it earlier doesn't make it repeat in the same season.
39. As Brandon, I want a seasonal Job completed after a Postpone to still come back on its Anchor next year, as it does today, so that postponing never shifts the Anchor.
40. As Brandon, I want a seasonal Job completed early without moving its date to come back next year, as it does today.
41. As Brandon, I want a seasonal Job completed more than a year late to come due on the next Anchor that hasn't passed, so that the new Occurrence isn't overdue the day it's made.
42. As Brandon, I want the Anchor itself to stay the same through all of this, so that the Job keeps coming back on the day I chose.
43. As an agent, I want completing a Job through `house_action` to schedule the next Occurrence by the same rule, so that the app and I agree on when it's next due.
44. As Brandon, I want the server to make the same next Occurrence as the app when it finishes a completion for me, so that there is never a second, differently dated one.

### 6. Pushes when the settings can't be read

45. As Brandon, I want no morning brief at 7:30 when I've turned the brief off, even if the settings couldn't be read at that moment, so that my choice is respected.
46. As Brandon, I want my brief at the time I chose on a day when an earlier read failed, so that a glitch doesn't cost me that day's brief.
47. As Brandon, I want no event reminders when I've turned them off, even if the settings couldn't be read, so that a glitch doesn't notify me.
48. As Brandon, I want the sender to try again on its next run after a failed read, so that pushes resume without anyone stepping in.
49. As Brandon, I want the defaults used only when the settings really have never been saved, so that a new setup still gets notifications.
50. As Brandon, I want a failed read to send nothing and record nothing as sent, so that a later run can send what was due.
51. As Brandon, I want task reminders and follow-ups that fell due during a failed run to go out on the next run, so that they're a few minutes late rather than lost.

### 7. Booked Jobs and Waiting

52. As Brandon, I want the desktop stopwatch not to offer Move to Waiting on a Booked Job, so that I can't put it in a state the job details refuse.
53. As Brandon, I want a Booked Job to stay on Today on its appointment day, so that I don't miss the visit.
54. As Brandon, I want moving a Job to Waiting from a desktop row to follow the same rules as the job details, so that archived Jobs and Jobs waiting on a retry are refused there too.
55. As Brandon, I want a plain message when a Job can't be moved to Waiting, so that I know to clear the booking first.
56. As Brandon, I want putting a waiting Job back to open from the Waiting tab to go through the same checks, so that it can't overwrite a change an agent made a moment earlier.
57. As Brandon, I want the stopwatch to keep working as it does now for ordinary tasks and for Jobs that aren't Booked, so that nothing else changes.

## Implementation Decisions

### 1. Event series key

- The series key of a displayed event removes only the per-day suffix the app itself adds to all-day and past-midnight events (a `#` followed by a date at the very end of the id). It no longer cuts at the first `#`.
- Everything that uses the series key (search's one result per series, saved merge choices, automatic merging) picks this up with no other change.
- Merge choices saved while the bug was live on holidays or contacts' birthdays were stored under the cut-off calendar name and will no longer match anything. They are left in place and do nothing. No migration: there is no way to tell which holiday each one was meant for. Brandon remakes any he still wants.

### 2. Sign-in screen load

- The sign-in screen stays out of the precache (the earlier size decision stands).
- A failed load of the sign-in screen is caught. The app then checks for a newer service worker; if one is waiting or arrives, it is told to take over and the page reloads. Being signed out, there is no unsaved work to protect, so this needs no prompt.
- The automatic reload happens at most once per page session, tracked so a reload can see it already happened.
- If no newer version is found, or the load still fails after the reload, a plain screen says the sign-in screen couldn't load and offers Try again, which repeats the load. This also covers being signed out and offline.
- The decision of what to do after a failed load is a small module with no browser or React imports, taking the load, the update check, the take-over and the reload as inputs, in the style of the push registration flows.
- The update banner and its Refresh button inside the app are unchanged.

### 3. "After completing" repeats

- In "After completing" mode, a part of the rule that only names one day is ignored when working out the next occurrence: a single weekday on a weekly rule, a single day of the month on a monthly rule (including the stored form for the 29th to 31st that falls back to the last day of short months), and a single month and day on a yearly rule. The next due date is the completion day plus the interval: days, weeks, or months and years with the day clamped to the month's length.
- A rule that describes a calendar pattern (several weekdays, a position such as "last Friday", the last day, several days of the month or several months) keeps its meaning: the next matching date after the later of the completion day and the completed occurrence's own due date.
- The fix lives in the shared next-occurrence logic, so it applies to the app, the server function that makes next occurrences, the daily repair and the MCP tools at once.
- Stored rules are not rewritten and the picker stores what it stores today. Existing tasks follow the new rule the next time they're completed.
- The rule label in "After completing" mode leaves out the ignored day ("Every week after done", "Every 3 months after done"). Labels for pattern rules and for "On a schedule" are unchanged.
- Skip and Delete of an open occurrence use the same next-occurrence logic and so follow the same rule.
- End dates and remaining counts apply as before. "On a schedule" mode is not touched.
- House interval Jobs already store plain interval rules, so their behaviour doesn't change. Seasonal Jobs use "On a schedule" and are covered by item 5.

### 4. Undo of "Make it a task"

- Writes to the same row are sent in the order they were made: a write waits for any earlier write to that row to settle before its own save runs. What's on screen still changes at once.
- This applies to the notes list, the brief list and tasks, since Undo touches two rows (the note or brief item, and the task). The move's save already waits for the task to be saved; Undo's writes now queue behind both.
- When the earlier write created the row and that create failed, a queued delete of the same row is dropped without an error message, since there is nothing to delete.
- The ordering rule is a small module with no React or backend imports, used by the shared instant-change layer, so the note, brief and task paths share one implementation.
- The brief's existing undo rules (restoring an earlier snooze time) are unchanged.

### 5. Seasonal Job successor

- A completed seasonal Occurrence belongs to the season whose Anchor date is nearest its due date. The next Occurrence is due on the first Anchor date that is after both that season's Anchor and the completion day.
- An Occurrence with no due date keeps today's behaviour (the next Anchor after the completion day).
- The rule lives where a Job's next Occurrence is worked out, so the app, the server function that reconciles completions and the agent tools all get the same date and the same deterministic successor id as today.
- The shared next-occurrence logic for ordinary tasks is not changed by this item.
- Recording Last done on a never-done Job, default Anchors and Postpone are unchanged.

### 6. Push sender settings

- The push sender applies the same rule Settings already uses when loading the settings row: saved values when the row is there, defaults only when the server answered cleanly with no row, and a failure otherwise.
- On a failure the run ends before anything is planned, sent or recorded as sent, and is reported as a failed run. The next scheduled run tries again; the morning brief's catch-up window and the reminder windows cover the gap.
- The rule is shared with the Settings screen rather than written twice.
- No change to the settings model, the schedule or permissions.

### 7. Booked Jobs and Waiting

- Setting or clearing Waiting on a row that is a Job's Occurrence goes through the House waiting action, wherever it is started (the desktop row stopwatch, the Waiting tab's swipe back to open). That action already refuses a Booked Job, an archived Job and one waiting on a retry, and is version-checked. This matches how completing and deleting a Job's row are already routed.
- The desktop row's stopwatch is not offered on a Booked Job. Whether a row may be moved to Waiting is one small rule beside the existing waiting and booking rules, used by the button.
- A refusal shows the House action's existing red message.
- Ordinary tasks keep the current direct write.
- Per the ADR, a Booked Occurrence's due date is the appointment; this item keeps Booked and Waiting from being set together and changes nothing else about booking.

### Across all seven

- Each fix ships with a line in `CHANGELOG.md` under Fixed, in plain language, and updates the matching section of `AGENTS.md` and the feature's entry in the interactive architecture page where behaviour is described there.
- No new infrastructure, tables, permissions or costs.
- The seven are independent and can be built in any order or in parallel. Items 3 and 5 both touch how next occurrences are worked out; expect a small merge conflict if done side by side.

## Testing Decisions

A good test here states the user-visible outcome (which date comes next, which events are one series, whether a push is planned) for given inputs, through a module's public functions, and would still pass if the internals were rewritten. Each fix starts with a test that reproduces the bug and fails before the change.

Seams, all at pure modules in the style the repo already uses (logic kept out of hooks and components; tests in America/New_York):

1. **Series key:** the event merge module's series key and the global search's event results. Prior art: the merge tests and the search tests ("one result per event series"). Cases: two holidays on a holiday calendar are different series; a contacts' birthday likewise; a per-day part of an all-day or past-midnight event still maps to its stored event; Google and Outlook repeats still share a series; a "same" choice on one holiday doesn't merge another.
2. **Sign-in load:** the new load-failure decision module, with its inputs faked. Prior art: the push registration and auth session tests. Cases: load succeeds; load fails and an update is found (take over, reload once); load fails after the one reload (show the message); load fails with no update or offline (show the message); Try again repeats the load.
3. **"After completing" repeats:** the repeat module's next-occurrence and label functions. Prior art: the repeat tests' completion-based cases and label table. Cases: each preset and a custom-editor rule in "After completing" mode, completed early, on time and late; month-end clamping; pattern rules skipping the just-completed date; end date and count; "On a schedule" results unchanged. One case through the server function's series tests to show a pinned rule saved earlier now counts from completion.
4. **Undo ordering:** the new per-row ordering module. Prior art: the pending-changes tests and the task feed's queueing tests. Cases: two writes to one row run in order even when the first is slow; writes to different rows don't wait on each other; a failed first write doesn't block the second; a delete queued behind a failed create is dropped quietly; the full sequence "move, then Undo before the task saves" ends with the note visible and no task.
5. **Seasonal successor:** the maintenance module's successor function and the store's completion path. Prior art: the maintenance and maintenance store tests (the postponed and booked-after-Anchor cases already there must keep passing). Cases: Booked before the Anchor and completed; due date edited to before the Anchor; unmoved and completed early; postponed and completed; completed over a year late; Spring and Fall.
6. **Push settings:** the shared settings-load rule, plus the sender's use of it. Prior art: the notification settings tests (`loadOutcome`) and the notification planning tests. Cases: a clean answer with no row gives defaults; a row gives its values with defaults for newer missing fields; errors, or no answer, give a failure and nothing is planned.
7. **Booked and Waiting:** the rule for whether a row can be moved to Waiting, and the House waiting action. Prior art: the waiting-on-in-House tests in the maintenance store tests (the Booked refusal is already covered there). Add a step to the House browser check: on desktop, a Booked Job's row has no stopwatch, and a non-Booked Job's row still moves to Waiting.

Before calling any of it done: `npm test`, `npm run lint`, `npm run build`, and a look in a browser in demo mode for items 2, 3 (the picker's label), 4 and 7.

## Out of Scope

- The other findings from the same sweep (about 33, medium and low). They are not recorded in the tracker yet. The ones nearest this work, so nobody folds them in by accident:
  - Typed repeat rules that silently drop a day or month ("every year on march 5").
  - Custom yearly rules with several months and the 29th to 31st firing only in the last month.
  - Yearly rules with only a month never being pinned to a day.
  - An ordinary fixed-schedule task moved earlier and completed coming back in the same period (the ordinary-task cousin of item 5).
  - The order sheet and the Job form saving every field from a stale draft.
  - "Make it a task" then Cancel still saving the note sheet's edits.
  - Outlook time zone and recurrence edge cases.
  - Today's "Done · Undo" completing a task again after a failed completion.
- Cleaning up merge choices saved under the cut-off calendar names.
- Showing the update banner on the sign-in screen, or precaching the sign-in screen.
- Rewriting stored repeat rules, or changing what the repeat picker stores.
- Any change to booking beyond keeping Booked and Waiting apart.

## Further Notes

- How sure each finding is: items 1, 3 and 5 were reproduced with throwaway tests during the sweep. Items 2, 4, 6 and 7 were confirmed by reading the code and have not been run; item 2 depends on how hosting answers a request for a chunk that no longer exists, and item 4 needs a slow connection inside the 8-second Undo window.
- Item 3 changes behaviour Brandon may have got used to: a weekly "After completing" task picked from a preset currently lands on the same weekday each time. After the fix it lands a week after the completion day, whatever weekday that is. That is what "After completing" is documented to mean; say so in the changelog line.
- Item 6 trades a wrong push for a late one. If the settings can't be read for longer than the brief's catch-up window, that day's brief is missed rather than sent at the wrong time.

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
