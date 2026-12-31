# Today

Both layouts use `src/components/useToday.tsx` for selected day, task actions, Undo, event details and task notes sheets. Each owns its event display rules.

## Headers, counts and layout

- `PhoneHeader` (see `app-shell.md`) shows the title, one line like “Fri, Dec 11 · 3 tasks due · 2 late”, Search and +. Settings is in More and Search.
- Always summarize today, regardless of the selected card day. `dayProgress` keeps due and late separate and matches Tasks. Hide zero late counts. Otherwise make the late count a 44px link to Tasks (`.today-late`).
- `tasksDueLabel` in `src/lib/daySummary.ts` omits the due part when only late work remains and says “No tasks due” when neither remains.
- `src/desktop/TodayDesktop.tsx` shows a greeting and full date, timed event count (`eventsLabel`) and the same task counts and late button. Research and Add task sit on the right. Show N as an outlined key only on today because the shortcut always adds for today.
- At 1200px+ use two equal columns (`.today-columns` in `src/screens/today.css`). From 900px through 1199px stack Up next, Your brief, Tasks, Schedule and Briefings in order.
- `scripts/radar/today.mjs` checks that the first task fits at 1440×900. At 390×844 with three items needing Brandon, the first two tasks must clear the tab bar (about 64px spare in demo).

## Research updates in Notes

- `src/components/ResearchChip.tsx` appears below the phone's selected day or beside desktop Add task. Show “Research ready”, “Answer ready” or a count in link colour.
- `newResearch` and `newResearchLabel` in `src/lib/notes.ts` compare the latest `researchedAt` or `answeredAt` with `researchSeenAt`. Exclude notes made into tasks.
- One update opens its note sheet. Several open Notes with green “New findings” or “New answer” labels.
- On opening a note, `markSeen` writes only that latest timestamp once per note and time. This clears the indicator across devices without looping on offline failures. Later results bring it back.
- `useNotes` runs once in `App.tsx` and feeds Today, Notes and desktop.

## Up next and meeting Join links

- `src/components/UpNext.tsx` is a single line without a card, minimum 44px. Show a colour dot (split across the first two merged calendars), the current or next event with countdown and what follows with its time.
- See `upNext`, `countdown` and `startsAfter` in `src/lib/daySummary.ts`. With no following event, use the current event's time, calendar and place via `upNextMeta`.
- Tap for details. Announce Now or Up next and the start time. Ellipsize the following name first, protecting countdown and time.
- With a meeting link, show the video icon and `meetingJoinLabel` from `src/lib/links.ts`. Open directly via `linkAttrs`. The 38px pill has a 44px target and sits beside the event button in `.upnext-wrap`, like `.cal-ev-join`. Move what follows to line two (`data-has-join`).
- With nothing left show “Nothing else today” and tomorrow's first event and time. Enlarged text may wrap that event.

## Brief counts, updates and folded rows

- Both layouts place `TodayBrief` in `src/components/BriefParts.tsx` under Up next. Use `--radar-…` tokens in both themes, including focus, Undo, Snooze and saving. The fixed feedback bar uses page colours.
- `briefForToday` in `src/lib/briefDay.ts` splits `brief` (needs action) from `updates` (`kind` = update), each oldest first. Missing kind and every question require action.
- `BriefHead` shows Your brief above `briefCount` (“3 need you” or “All clear”, `src/lib/briefFold.ts`). Only screen readers get `doneCount` from `useSummaries` (`doneOnBriefDay` includes updates).
- With no action left shrink the panel and radar even if updates remain. Contacts exclude updates.
- Show update count only in the trailing Show/Hide row (46px phone, 54px desktop). Initially folded on every visit. Opening shows all updates with links, Make task, Snooze and check-off, preserving the open item. Push and badge count updates.
- Desktop expands everything. Phone `oneOpen` starts with the oldest actionable item. Other `BriefRow` entries show icon, one line and deadline or link count (`foldedNote`) at 48px.
- `foldBrief` opens the next item below a departing one, wrapping to the oldest. Refresh, new arrivals and Undo preserve selection.
- Tapping a row opens and reveals it, closing the previous item and any Snooze choices. The open item cannot collapse alone (`aria-expanded` and `aria-disabled`).
- Folded questions have no answer controls. Saving and expiry continue in `useDecisions.ts` with shared feedback. Undo stays at the panel bottom for eight seconds after the latest action.

## Agent questions, answers, Snooze and expiry

- `BriefQuestion` in `BriefParts.tsx` shows the agent and local deadline together, then the question and full ordered answers with equal emphasis. Reference links, Snooze and Dismiss follow in order.
- `briefForToday` interleaves pending questions and actionable summaries oldest first. A question counts once, with no check-off or Make task.
- `snoozeOptions` in `briefActions.ts` offers ordinary times strictly before expiry. Hide the picker with one hour or less left. Announce a confirmed wake time and omit the question from both counts until then.
- `useDecisions.ts` keeps a separate session-bound saved copy (`decisions`), read-only until refreshed. Direct conditional writes publish no model updates.
- While visible and online, list at launch, every 15 seconds, resume, reconnect and each new brief day. Include deadlines since local midnight. Merge by creation and revision, rejecting stale results.
- `submitDecision` in `backend.ts` sends one authenticated POST per tap to avoid generated mutation retries. First persist and verify a session-bound `decisionCheck` keyed by ID and creation time, with original question and action kind only. On storage failure send nothing and explain retry.
- Lock only the saving question. Never replay an uncertain response. Require a strong status read to unlock, even across reloads. Clear only the corresponding entry per result. Sign-out and confirmed session loss clear the list and checks.
- `decisionFeedback.ts` uses shared state rules and an explicit clock for retries and confirmation. Announce the saved label or dismissal below the scroll area on both layouts, keeping ordinary Undo independent and accessible.
- Pending questions cross midnight. One extra timer covers the next deadline, Snooze cutoff, wake time or midnight count change between minute ticks. Visibility changes refresh the clock too.
- Expiry removes both counts. An earlier answer or dismissal counts once as done on its local day.

## Brief actions, links, Snooze and Undo

- `BriefInlineActions` in `BriefParts.tsx` follows the agent and text with one wrapping row of 44px actions. Fill only the first link or, if absent, Make task.
- Up to three agent links open in browser or app. On iOS, Gmail links in the brief and task notes open the inbox via `googlegmail://`. Direct `googlegmail:///cv=…` links fail. See `appHref` and `linkAttrs` in `src/lib/links.ts` and `isAppleMobile` in `src/lib/platform.ts`.
- Make task creates a task due today, retaining agent source and copying links into notes. Setting `taskId` removes the brief item.
- The final checkbox announces “Mark done” with the item. It is round on phone and says Done on desktop.
- Snooze swaps in inline choices and ×. `snoozeOptions` supplies `shortLabel` (1h, 6 PM when over an hour away, Tomorrow 8 AM) and accessible `label`. `snoozeId` in `TodayBrief` allows one open picker.
- Undo within eight seconds restores prior state, including an earlier snooze so a carried item stays on today's brief (`undoFields` and `undoneItem` in `src/lib/briefActions.ts`, shared with demo).
- Show a snoozed item on its wake day. `briefDayFilter`, `onBriefDay` and `showingNow` in `src/lib/briefDay.ts` serve the app, `get_today` and notify.

## Brief radar and motion

- `src/components/TodayDial.tsx` and `src/screens/today.css` draw a 5.2-second clockwise sweep on the document clock, fixed progress ticks and up to ten pulsing contacts. Reduce Motion keeps it still.
- Move each beam, echo and contact layer as a separate full-size `<svg>`. Animation inside a continually running SVG forces Safari to repaint it every frame.
- The dial overhangs the top right (230px desktop, 132px phone). The `.brief-radar` size container shrinks and then hides it before it touches text. All clear shows the whole dial at 45px.
- Place contacts only in the visible region. `litTick` fills visible ticks clockwise from the right edge.

## Day switcher and swipe

- `src/components/DayStep.tsx` flanks the name with arrows. Phone shares the row with the Tasks/Schedule switch and counts, wrapping for narrow widths or enlarged text. Desktop places it in the Tasks heading. Schedule names any other day.
- Both cards follow the same offset. `src/components/DaySwipe.tsx` moves between days except on task rows, which own their swipes.
- `dayTitle` in `src/lib/dayView.ts` gives Today, Tomorrow, Yesterday or a short date. Tap to return to today. Other days use link colour and announce “back to today”.
- Start on today or `initialDay` from desktop week's Tasks row. Reset on reopen or return from background (`src/lib/useDayOffset.ts` and `useResumeCount`).
- On another day + adds for that day, left swipe says Next day and Calendar opens there. On today + forces no date. The brief always stays today's.

## Schedule, events excluded from Up next and task counts

- Exclude Work out-of-office blocks from Today only, including merged events with a Work copy (`isOutOfOffice` in `src/lib/daySummary.ts` recognizes OOO, OOF, PTO and “out of (the) office”).
- Birthdays and holidays count in Schedule. No all-day event appears in Up next.
- Phone selects Tasks first and retains the chosen card across day changes. Desktop shows both. Link All tasks from Tasks and Calendar from Schedule.
- Phone lists time, colour bar, title and place. Tap for details. Desktop `daySchedule` in `src/lib/daySchedule.ts` lists the whole day including earlier events. Name all-day events beside the heading and show when ongoing trips end.
- Desktop rows show time, colour dot, title, place and end (`scheduleNote`). Show free intervals of at least an hour (`freeGaps` in `src/lib/timeline.ts`). Tint the current event and show “Now, ends in 4 min” via `nowNote`. Click for details and Google Calendar link.
- Desktop headings sit above cards. For “1 of 6 done”, `dayProgress` in `src/lib/dayView.ts` sorts `tasksOn`, counts late work via `isOverdue` and adds only loaded completions with `doneAt` on that day. Never fetch extra history for this.

## Briefings preview

- `LatestBriefing` in `src/components/BriefingParts.tsx` opens the newest unread issue. Show unread count and category art (newspaper fallback). Hide when all read.
- Place after research in `src/screens/Today.tsx` and after Schedule in `src/desktop/TodayDesktop.tsx`.

## Task checklist, late tasks and Undo

- Both layouts use `tasksOn` in `src/lib/dayView.ts` for the selected day's open tasks and waiting follow-ups (“Follow up”, left swipe advances it one day). Include late tasks only on today.
- Phone uses swipe right or Mark done in details. Desktop uses checkboxes. Remove completed tasks immediately and show Done with Undo for eight seconds (`src/lib/useJustDone.ts` and `src/components/TaskDoneUndo.tsx`).
- `src/components/TaskRowDetails.tsx` matches Tasks. Phone shows the agent note and notes mark. Desktop adds time or lateness and buttons for notes and moving one day.
- `src/components/TaskDueTag.tsx` replaces time with tappable red lateness even on agent tasks with a note. Announce the full date and time.
