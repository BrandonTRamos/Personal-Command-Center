# 03: Calendar and Tasks

**What to build:** Restyle the complete Calendar and Tasks destinations and their detail and edit flows. Keep the day and week views, task lists and keyboard and touch workflows intact. Exercise entry from Today using its existing actions even if ticket 02 is still in progress.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** done

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Reproduce the Radar day strip, colour-coded event layout and desktop week grid. Preserve the full phone 24-hour timeline, initial scroll, day swipe, week controls, filters, gaps, all-day rows, overlaps, carried-over events, now marker and selected event.
- [x] Open event details, copy notes, use meeting and calendar links, inspect a merged event and change a merge decision. Verify the same data and destinations, with no new calendar editing capability.
- [x] Match the segmented Task views, chips, group counts, row metadata and desktop secondary column. Preserve Upcoming, Waiting and completed work, grouping, ordering, category and High filters, desktop search, Quick add and phone floating add.
- [x] Exercise new and existing Tasks, including due picker and midnight defaults, time, reminders, categories, priority, notes, sources, repeat rules and validation. Test waiting follow-ups, roll-forward of a repeat, reopening and removal of an untouched next occurrence.
- [x] Verify row opening, swipe actions, press-and-hold reordering, desktop controls, Undo, overdue rescue and completed-work actions. Confirm the order on Today, follow-up versus due-date moves, and exclusions for Booked Jobs. Keep all confirmation and cancellation paths.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Implementation and verification

Started from `t3/implement-radar` at `6dfe4f9`. All captures and browser interactions used the local demo.

[Paired screenshots and reproduction commands](../evidence/03/README.md) · [Rendered Playwright checks](../../../scripts/radar/calendar-tasks.mjs)

### Behaviour

The earlier WebKit run was interrupted. The results below use complete reruns against `74bda09` and the redesigned app. The two versions start with the same demo data, clock, timezone and empty preferences. Run each named workflow with `node scripts/radar/calendar-tasks.mjs <name>`, adding `BROWSER=webkit` for WebKit.

- `phoneCalendar` and `desktopCalendar` checked initial scroll near Standup, 24 hour labels, Jake’s birthday, free time, the overnight migration, day and week swipes, week buttons, Today, Back to now, remembered and empty filters, the empty week, keyboard selection and the selected event after hiding and restoring its calendar.
- `phoneEvent` checked Sprint planning, its notes and Join action, the exact clipboard contents and denial message, and the Zoom, Docs and Google Calendar destinations. The Outlook meeting has no Google Calendar link. Separating the two kickoffs exposed both side by side. Cancelling, merging and separating again preserved the expected copies. Farmers market remained merged.
- `phoneTasks` and `desktopTasks` checked category and High filters, search and source filtering, empty results, group counts, filtered overdue rescue and Undo, row editing, notes, Enter to add, completion and reopening, waiting details, return to open, and cancellation and confirmation of deletion and clearing completed work. Moving groceries above the inbox task also changed Today. A swipe changed the fence follow-up without adding a due date, while groceries moved to tomorrow. Completing vitamins created tomorrow’s occurrence. Reopening today’s removed that untouched successor.
- `phoneEditor`, `phoneMidnight` and `desktopMidnight` checked Today’s Calendar and All tasks links, both phone add buttons, Due focus, blank and invalid drafts, saved title, notes, source, time, reminder offsets and exact time, category, priority, repeat and editing across appearance changes. The open phone draft retained its day across midnight. A new one used the new day. Desktop Quick add rolled only an untouched date forward and respected an explicit day and No date.
- `phoneBooked` imported the demo checklist, advanced to December 15 and rescued overdue tasks. The booked chimney check stayed overdue. An individual move still required the booking decision and supported cancellation.
- `responsive` and `desktopAppearance` checked the redesigned app in both engines at 375, 430, 899, 900, 901, 1216 and 1440 px for overflow, short meeting and day targets, the last task above the tab bar, long titles, the dark week palette and the visible Quick add submit button at the desktop reference size. The red/green slices covered missing Calendar headings, task segment counts, Join colour, editor heading size, a short meeting’s hit area, dark event colours and Quick add clipping.

### Visual comparison

Compared both appearances at 390 × 844 and 1216 × 844 with Radar C and the baseline. The stock schedule and task list differ from the prototype. The app uses real safe areas and omits simulated system chrome.

- Calendar keeps week arrows, three-letter weekdays, event dots, sync, Search, calendar filters and all-day events. The selected date replaces the sample Schedule label, the filter carries the count and Today appears when away from today. The pinned header and full 24-hour phone timeline take more space than the sample agenda. Free time, narrow overlaps, split calendar colours, direct Join where it fits and the current-time marker remain. The marker runs behind event text.
- The desktop week extends to midnight for overnight events, so later hours require scrolling. The month and date range follow the selected week. The real calendar uses local time without a fixed timezone label. The event and calendar panels retain merge controls, links, counts and independent checkboxes. This leaves narrower day columns. Short or overlapping events truncate text and open full details. The sample timed-tasks card has no equivalent Calendar data or controls. No calendar editing was added.
- Tasks keeps Search and Add on the phone, including floating Add after scrolling, and retains the existing filter choices, overdue rescue, completion controls, dates, priority, recurrence, reminders and notes. The header retains the open, overdue and waiting totals. Groups and rows grow with their metadata. Done on the phone and Completed on desktop show counts when completion history is available.
- Desktop keeps search, checkboxes, row actions, sources and added times. The second column contains the complete Quick add form and Added by filters. Prototype-only progress and duplicate shortcuts are omitted. Task and event content uses the existing shared sheet shell. Today and generic sheet work remain separate.

### Limits

Touch swipes and holds used dispatched touch events. Clipboard responses were simulated and external clicks stopped after checking their destinations. The browser verified date focus and values. Native pickers, physical devices, assistive technology, zoom, authenticated storage, live sync, save failures and actual reminders or pushes were not exercised. No backend, permission, native or deployment changes.

### Original repository checks

- `npm test -- --maxWorkers=3` passed all 1,718 tests in 100 files at the normal time limits. Earlier runs under load hit the five-second limit in iPhone session, backend runtime and agent-key tests and the 200 ms Briefings preview budget. The isolated preview test and final full run passed without changing the tests or implementation.
- `npm run lint` passed with the existing Date warnings in App and DesktopApp. `npm run build` passed with the chunk size warning. `npm run build:iphone`, `npx tsc --noEmit -p amplify/tsconfig.json` with ignored local env declarations, and `npm run test:browser` passed.
- Opened the interactive architecture diagram in Chromium. Calendar highlighted the app, AppSync, DynamoDB, calendar sync, scheduler, Google and Outlook. Tasks highlighted the app, AppSync and DynamoDB. No component boxes overlapped.

### Integration verification

- The interrupted run did not establish a WebKit pass. Reran the full script from the beginning with each browser, using only the local demo. Both commands exited successfully after Radar 06 (`7162934`), Radar 04 (`a02017d`) and Radar 05 (`b39f9e6`). Each run covered nine baseline workflows, the same nine current workflows, `responsive` and `desktopAppearance`.
- All three merges passed the Web and iPhone builds, lint, backend type-check and browser security checks, with the existing Date and Web chunk warnings. All 1,718 tests passed at normal time limits. On `a02017d`, the first three-worker run and an isolated retry hit the five-second timeout in the backend Node 22 upgrade test. The complete two-worker rerun passed without changes.
- Radar 02 (`9046774`) merged at `a605343`. Kept all changelog entries. The adjacent desktop CSS deletions both stand. Today now owns its brief styles in `today.css`, and Tasks uses `task-tabs` in place of the old fixed-width `dt-segmented`. Verified the combined changes in all five shared files against both parents and the merge base.
- Final verification on `a605343` passed all 20 checks in each engine with `BROWSER=webkit node scripts/radar/calendar-tasks.mjs` and `node scripts/radar/calendar-tasks.mjs`. Chromium also passed `node scripts/radar/today.mjs` and the architecture diagram check (Calendar and Tasks connections intact, 25 component boxes without overlaps). All 13 current screenshots match the merged app.
- `npm test -- --maxWorkers=2` passed 1,718 tests in 100 files at the normal time limits. Lint, Web and iPhone builds, backend type-check with local declarations and browser security checks passed with the same lint and Web build warnings.

## Comments

2026-12-11 — Implemented locally for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `11745e4` and `956e2eb`. The coordinator owns integration and release.

2026-12-11 — Follow-up to [the integrated review](../evidence/08/README.md) for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). Move to Today now has a 46 px button in the heading. The first overdue task starts four pixels lower and the card keeps its height. The [paired Tasks views](../evidence/03/README.md) include new 390 px Light and Dark captures. In both engines the original lower-edge tap now shows Undo and tapping the top of the first task opens its details. [Full-square checks](../../../scripts/radar/phone-targets.mjs) cover both targets at 375, 390, 430 and 899 px. The paired Tasks replay also passed filters, Undo, Booked exclusions, editing, repeat and order shared with Today. Chromium and WebKit passed `today.mjs`, `today-replay.mjs` and `calendar-tasks.mjs 'Tasks|Booked|Editor|Midnight'`. The recaptured Light phone baseline differed only at the left edge of the bottom navigation, outside the task card.
