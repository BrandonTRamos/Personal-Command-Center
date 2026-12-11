# Integrated Radar review · 2026-12-11

[Ticket 08](../../issues/08-visual-and-functional-regression-verification.md) · [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109)

## Independent recheck · 2026-12-11

**Passed.** Ticket 08 is closed for the local integration. The branch was `t3/implement-radar` at `537c54b6e961b30e936d2e8be208f2b0ac3598a1`. It includes the cost controls in `f96eed5` and the phone fixes in `ed3530d`, combined in `533dcbe`. The product diff from `3047a3b` consists of four style sheets and the AWS screen. No demo records changed. Both reviews used the [same demo setup](#inputs-and-independence). The original comparison app remains `74bda09`.

**Reproduction on the old integration.** All four [targeted checks](../../../../scripts/radar/README.md#integrated-verification) failed in both engines against a tracked-source archive of `3047a3b`. The first archive setup lacked Git context and Vite rejected a font outside the archive. For a repeat, extract the app paths listed in [demo.mjs](../../../../scripts/radar/demo.mjs) with `git archive 3047a3b`, copy the locked dependencies inside that temporary root, and run the current scripts by absolute path from there. Set `GIT_DIR` to the result of `git rev-parse --absolute-git-dir` from the checkout so the script can also archive the original app. The resulting failures matched the [original measurements](#reproduce-the-findings-first). The full-square test hit the first task instead of Move to Today, and the day test found no date row for the narrow month.

**Corrected integration.** All four checks passed in Chromium and WebKit on `537c54b`. The two engines reported 44 px or more on both axes for Move to Today and News at 375, 390 and 430 px. The tap 20 px below centre showed Undo at (294, 256) in Chromium and (295, 256) in WebKit. The category strip started at x=0 and matched each width. The 375 and 900 px reflow checks passed at default size, 115% CSS zoom and 125% text, with the same contrast samples as before.

At 375, 390, 430 and 899 px each engine also checked all 1,936 points in the central 44 × 44 px square for Move to Today, the first overdue task, the five categories before and after selection, and Back to More. Tapping the top of the task opened its details. The enlarged strip scrolled to Personal and back to All at 375 px. Top-edge Back taps returned to More.

At 375 × 844, the Chromium 59/48 px inset simulation placed the 44 px Back buttons at y=61 in Notes, House and Orders and y=59 in Net worth. The tab bar ended at y=796. WebKit ran without an inset override. Both engines reported a 46 px high Move to Today button. The [new Tasks captures](../03/README.md) differ from the earlier ones only within the first overdue task, which moved down four pixels. The action, card and following groups kept their positions.

**Chart geometry.** The [AWS gallery and month-end example](../07/README.md#aws-daily-cost-targets) show the extra row. At 375 px the whole 31-day chart remains 305 px wide. The first bar is 7.89 × 155 px in both engines. The 44 px criterion is met through an equivalent control for each selectable date. Individual narrow bars still require precision. The row of 46 × 46 px buttons scrolls horizontally and adds 54 px before By service. The plot stays in place. On December 11 there are 11 date buttons and 20 disabled future bars.

The cost replay covered Month, 7 days and Yesterday at 375, 390, 430, 899, 900, 1216 and 1440 px and at 375 px with 115% CSS zoom. Both engines passed direct bar taps or hover, date selection, disabled dates, keyboard selection, visible focus and page width checks. Weekly bars at 390 px were exactly 44 px wide, so no extra row appeared. At 375 and 900 px the 41.84 and 41.03 px weekly bars had date buttons.

For a separate December 31 check, use 07’s 375 px Dark setup at 125% CSS zoom. For each of the 31 days, tap the bar, tap a different bar to clear that selection, centre the matching date in the row and tap 3 px inside its top left corner. Both engines showed the same day and amount through either path, with only that date pressed. Each button measured 57.5 × 57.5 rendered pixels and passed the entire central 44 × 44 CSS px grid at that scale. December 31 showed $0.39 so far. The WebKit screenshot matched 07 exactly. Chromium differed at 22 pixels on curved edges of the bars and a button, with the same labels, selection and layout.

### Replays and captures

The paired replays passed in both engines for navigation, Today, Calendar, Tasks, Briefings, Notes, More, House, Orders, Net worth and simulated AWS. The actions, dates, counts and outcomes agreed with the [workflow table](#original-workflow-results), including the documented desktop Briefings difference. The isolated Chromium update, failure and saved-copy fixtures passed again. Two Chromium processes exited with status 143 during the first AWS and Account runs. The full AWS rerun passed, and both Account versions printed PASS, with the interrupted baseline rerun separately. Both engines also passed the 5.2-second turn, live motion changes and pulse checks. Sampled contact peaks ranged from 1.37 to 1.45 times resting diameter. The original motion frames and measurements remain below.

Both engines passed the [matched 12-edition density check](../04/README.md#briefings) in Light and Dark. Five complete entries fit at 390 × 844 and seven at 1216 × 844, including the feature. The last edition remained reachable. Responsive replays covered 375, 430, 899, 900 and 1440 px. The complete Chromium House walkthrough and Schedule coverage passed on both app versions.

The new 176-image Chromium comparison used the corrected galleries in [03](../03/README.md), [07](../07/README.md) and the 12 replacement pairs below. All **65 current views** and **54 prototype views** matched byte for byte. Of 57 original app views, 53 matched exactly. The only differences were pixels in the floating phone bar on Tasks, Waiting, More and Orders. Side-by-side crops showed the same selections, icons and badges. The 16 [additional states](#additional-states) and three scrolled Today captures also matched. No gallery images were replaced in this recheck.

### Repository recheck

- `npm ci --offline --no-audit` installed the locked dependencies. After the browser runs and builds finished, `npm test -- --maxWorkers=2` ran alone in this checkout with ordinary timeouts. **1,718 tests passed in 100 files** in 36.11 seconds.
- `npm run lint`, `npm run build` and `npm run build:iphone` passed. The two existing Date purity warnings and the Web chunk-size warning remain.
- `npx --offline tsc --noEmit -p amplify/tsconfig.json` passed with six ignored type-only environment declarations. `npm run test:browser` passed with intercepted fixtures. No production outputs, live data, services or deployment. The [device and coverage limits](#not-run) still apply.

<a id="reproduce-the-findings-first"></a>

## Original findings on `3047a3b`

[08-access.mjs](../../../../scripts/radar/08-access.mjs) and [08-readability.mjs](../../../../scripts/radar/08-readability.mjs) both exited nonzero on that tree. They collect results before asserting so one failure does not hide another.

| Owner | Steps and expected result | Observed result |
| --- | --- | --- |
| [03 Tasks](../../issues/03-calendar-and-tasks.md) | Open Tasks → Upcoming at 375, 390 or 430 px. At the horizontal centre of Move to Today, measure consecutive hit points through the centre, including the invisible extension. Expect ≥44 px. | **Regression in both engines.** The baseline has 44 px and Radar has 41. At 375 px, tap 20 px below centre. Chromium showed Undo before at (302,257) but did nothing now at (294,256). WebKit still showed Undo on both taps, despite the shorter hit region. The standard centre tap and Undo work in both. Restore the full target without covering the first task. |
| [04 Briefings](../../issues/04-briefings-and-notes.md) | Open Briefings with the stock seven editions. Compare the Category group bounds to the phone window. Check the scrolling screen as well as the document. | **Regression in both engines.** At 375 / 390 / 430 px the group used to start at x=0 and fit. It now starts at −2 with widths 379 / 394 / 434. The screen clips two pixels per side. Its scroll width is 377 at 375, or 328 for 326 at 115% zoom. The prototype does not have a filter strip. Preserve intentional scrolling within the strip. No lost category or document scrollbar observed. |
| [04 Briefings](../../issues/04-briefings-and-notes.md) | On the same screens, hit-test the News category down its centre. | **Pre-existing.** Both engines returned 43 consecutive hit samples on a 1 px grid, below 44 in both versions. Check the full set of category pills when correcting the strip. |
| [01 shared navigation](../../issues/01-radar-design-system-navigation-and-search.md), with 04, 06 and 07 | Chromium, 375 × 844, 59 px top and 48 px bottom inset. Open Notes, House, Orders and Net worth from More. Measure Back to More before scrolling. | **Pre-existing, improved.** The 44 px buttons begin at y=55, 55, 55 and 53 respectively, leaving 40 / 40 / 40 / 38 px entirely outside the top inset. Baseline y=47, 47, 47 and 45. The labels remain readable. Check safe padding on the complete target. |
| [07 AWS](../../issues/07-net-worth-and-aws.md) | Open AWS → Costs → Month and inspect the day targets. | **Known limitation.** The 31 individual bars are narrower than 44 px, as recorded in 07. The demo replay can select the first day and rejects a future day. At this revision there was no equivalent full-size day control. |

## Inputs and independence

- The first review started at integration commit `3047a3b49b2494a78f95bed57041cd34c2b732ae`. Behaviour used an archived `74bda09ead5e430d46e2800f68386d88691553af` and the integrated tree. Only `.scratch/` and `docs/` changed from the spec's `7991e97` to that baseline. The existing client prompts and skipped releases are included. No post-spec product delta was omitted.
- Appearance used only [Radar C](../../../../docs/mockups/radar/index.html) offline. The preview controls, device surround and simulated system chrome were removed, retaining the reserved inset. Both app versions used the same fictional inputs in each replay. Today uses 02's aligned sample for its gallery, Briefings and Notes use 04's prototype records for theirs. Other screens use stock demo data. No live screenshots, real CSV, credentials or services.
- Linux, Node 22.24.0, npm 10.9.9, Playwright 1.65.0, Chromium 158.0.8127.18 and WebKit 27.2. Fresh contexts, System following Light or Dark, local Manrope, scale 1, en-US, America/New_York. Friday, Dec 11 2026, 09:41 EST, with advancing timers. Meeting, midnight and snooze replays change the clock identically. The extended House walkthrough uses the actual Eastern day, Dec 11. Account checks use the fixed day and only the made-up Fidelity CSV.
- The primary seam is the rendered app. Isolated data and client fixtures cover arrival, missing articles, updates, failed saves, permission and sign-out. They cannot verify an OS handoff or real network. [ADR 0004](../../../../docs/adr/0004-the-repo-is-public.md) applies throughout.

## Original integrated visual comparisons

The first review at `3047a3b` recaptured 176 stills in Chromium with Reduce Motion at 390 × 844 and 1216 × 844, both themes. It compared the app and reference side by side for reading order, dimensions, typography, wrapping, density, icons, colour, selection, borders and elevation. All 54 prototype images matched the earlier PNGs byte for byte. Of the 65 integrated views, 53 matched and 12 changed. The table links to the matching pairs and the replacements below. The three supplementary scrolled Today captures also matched 02. Of the 57 baseline images, 53 matched exactly. The four other differences were confined to the bottom navigation on Calendar, More and Waiting, and the weekday selection behind Sprint planning. The selected date and opened event were checked separately.

| Screen and matched evidence | Integrated comparison in Light and Dark |
| --- | --- |
| [Today and scrolled sections](../02/README.md) | Same lavender meeting, green dial, icon work, 18 px phone insets, 13 px gaps, and asymmetric desktop columns. Phone Settings, greeting, day counts, time strip and day controls push tasks lower. Jump controls keep both sections directly reachable. Desktop retains day controls, the full schedule, task metadata, per-item menus and one actual newest-unread preview. |
| [Calendar, Tasks and details](../03/README.md) | Matched week treatment, selection, grouped cards, status and date emphasis. Calendar keeps all 24 hours, filters, all-day events and the week detail panel. Tasks keeps real counts, Waiting, Done, notes, repeat and reminder information. Desktop keeps Quick add and source filters. The phone rescue target failed in the original run. |
| [Briefings and Notes](../04/README.md) | Cover and row illustrations, compact lists, dossier treatment and split desktop layouts match. The matched edition set fits five phone and seven desktop entries. Retention, categories and author metadata remain. The active article opens immediately and may have a white author background in Dark. Notes keeps its editor, question, source and conversion controls. See the strip findings above. |
| [More, phone Settings and sync](../05/README.md) | Matched tile grid, pastel icons, utility rows and appearance. Counts, AWS health, actual sync and push state replace sample values. Desktop links directly to destinations. Settings retains a sheet, seven switches, time, lead and pinned actions. Sync runs in place. See the updated desktop pairs below. |
| [House and Orders](../06/README.md) | Matched illustrated summary, grouped Jobs, status tiles, product art and desktop detail columns. Importing all 27 Jobs gives 17 needing dates. Service, Vendor, booking and setup details take extra room. Orders retains five outstanding records, their attribution, links and actions. |
| [Net worth and AWS](../07/README.md) | Matched chart, summary and split cards. Kept Account groups, positive debt, periods, History starts, update prompts, mask and Fidelity. AWS starts collapsed and preserves check details, separate disclosures, deployment histories, project and period choices and the full month. Phone retains Back and Refresh. |
| [Search reference and original behaviour](../01/README.md) | Integrated Today now shows through the blur. The actual results keep groups, focused selection, query-specific empty copy and a matching Task instead of a sample sync route. Settings and sync on desktop likewise show the new Today behind the dialog or beside the rail. |

### Updated pairs

The original app column is in the linked 01 and 05 galleries. These are the integrated views whose files changed.

| View | Radar C | Integrated |
| --- | --- | --- |
| Calendar search · 390 light | ![Radar search-390-light](../01/search-390-light-prototype.png) | ![Integrated search-390-light](./search-390-light-current.png) |
| Calendar search · 390 dark | ![Radar search-390-dark](../01/search-390-dark-prototype.png) | ![Integrated search-390-dark](./search-390-dark-current.png) |
| Calendar search · 1216 light | ![Radar search-1216-light](../01/search-1216-light-prototype.png) | ![Integrated search-1216-light](./search-1216-light-current.png) |
| Calendar search · 1216 dark | ![Radar search-1216-dark](../01/search-1216-dark-prototype.png) | ![Integrated search-1216-dark](./search-1216-dark-current.png) |
| Empty search · 390 light | ![Radar empty-390-light](../01/empty-390-light-prototype.png) | ![Integrated empty-390-light](./empty-390-light-current.png) |
| Empty search · 390 dark | ![Radar empty-390-dark](../01/empty-390-dark-prototype.png) | ![Integrated empty-390-dark](./empty-390-dark-current.png) |
| Empty search · 1216 light | ![Radar empty-1216-light](../01/empty-1216-light-prototype.png) | ![Integrated empty-1216-light](./empty-1216-light-current.png) |
| Empty search · 1216 dark | ![Radar empty-1216-dark](../01/empty-1216-dark-prototype.png) | ![Integrated empty-1216-dark](./empty-1216-dark-current.png) |
| Settings · 1216 light | ![Radar settings-1216-light](../05/settings-1216-light-prototype.png) | ![Integrated settings-1216-light](./settings-1216-light-current.png) |
| Settings · 1216 dark | ![Radar settings-1216-dark](../05/settings-1216-dark-prototype.png) | ![Integrated settings-1216-dark](./settings-1216-dark-current.png) |
| Calendar sync · 1216 light | ![Radar calendar-sync-1216-light](../05/calendar-sync-1216-light-prototype.png) | ![Integrated calendar-sync-1216-light](./calendar-sync-1216-light-current.png) |
| Calendar sync · 1216 dark | ![Radar calendar-sync-1216-dark](../05/calendar-sync-1216-dark-prototype.png) | ![Integrated calendar-sync-1216-dark](./calendar-sync-1216-dark-current.png) |

### Additional states

| State | Original app | Integrated |
| --- | --- | --- |
| All clear with Undo · 390-light | ![Original clear-390-light](./clear-390-light-baseline.png) | ![Integrated clear-390-light](./clear-390-light-current.png) |
| All clear with Undo · 1216-dark | ![Original clear-1216-dark](./clear-1216-dark-baseline.png) | ![Integrated clear-1216-dark](./clear-1216-dark-current.png) |
| Article loading · 390-light | ![Original loading-390-light](./loading-390-light-baseline.png) | ![Integrated loading-390-light](./loading-390-light-current.png) |
| Article loading · 1216-dark | ![Original loading-1216-dark](./loading-1216-dark-baseline.png) | ![Integrated loading-1216-dark](./loading-1216-dark-current.png) |
| Failed article · 390-light | ![Original failure-390-light](./failure-390-light-baseline.png) | ![Integrated failure-390-light](./failure-390-light-current.png) |
| Failed article · 1216-dark | ![Original failure-1216-dark](./failure-1216-dark-baseline.png) | ![Integrated failure-1216-dark](./failure-1216-dark-current.png) |
| Invalid tracking link · 390-light | ![Original invalid-390-light](./invalid-390-light-baseline.png) | ![Integrated invalid-390-light](./invalid-390-light-current.png) |
| Invalid tracking link · 1216-dark | ![Original invalid-1216-dark](./invalid-1216-dark-baseline.png) | ![Integrated invalid-1216-dark](./invalid-1216-dark-current.png) |

## Integrated motion

Chromium frames, left to right. Each row starts at a different point on the document clock. The first nine samples span one 5.2 s turn, then switch appearance, clear and Undo on the phone or change day on desktop, and return to the initial scheme with Reduce Motion. The screenshots retain the live dial size. [Angle samples and contact measurements](./motion.txt) accompany the [rail comparison](../01/README.md#desktop-mark).

### 390 · light

![390 light 0](./dial-390-light-0.png) ![390 light 1](./dial-390-light-1.png) ![390 light 2](./dial-390-light-2.png)

![390 light 3](./dial-390-light-3.png) ![390 light 4](./dial-390-light-4.png) ![390 light 5](./dial-390-light-5.png)

![390 light 6](./dial-390-light-6.png) ![390 light 7](./dial-390-light-7.png) ![390 light 8](./dial-390-light-8.png)

![390 light switch](./dial-390-light-switch.png) ![390 light clear](./dial-390-light-clear.png) ![390 light undo](./dial-390-light-undo.png)

![390 light still](./dial-390-light-still.png)


### 390 · dark

![390 dark 0](./dial-390-dark-0.png) ![390 dark 1](./dial-390-dark-1.png) ![390 dark 2](./dial-390-dark-2.png)

![390 dark 3](./dial-390-dark-3.png) ![390 dark 4](./dial-390-dark-4.png) ![390 dark 5](./dial-390-dark-5.png)

![390 dark 6](./dial-390-dark-6.png) ![390 dark 7](./dial-390-dark-7.png) ![390 dark 8](./dial-390-dark-8.png)

![390 dark switch](./dial-390-dark-switch.png) ![390 dark clear](./dial-390-dark-clear.png) ![390 dark undo](./dial-390-dark-undo.png)

![390 dark still](./dial-390-dark-still.png)


### 1216 · light

![1216 light 0](./dial-1216-light-0.png) ![1216 light 1](./dial-1216-light-1.png) ![1216 light 2](./dial-1216-light-2.png)

![1216 light 3](./dial-1216-light-3.png) ![1216 light 4](./dial-1216-light-4.png) ![1216 light 5](./dial-1216-light-5.png)

![1216 light 6](./dial-1216-light-6.png) ![1216 light 7](./dial-1216-light-7.png) ![1216 light 8](./dial-1216-light-8.png)

![1216 light switch](./dial-1216-light-switch.png) ![1216 light tomorrow](./dial-1216-light-tomorrow.png) ![1216 light still](./dial-1216-light-still.png)


### 1216 · dark

![1216 dark 0](./dial-1216-dark-0.png) ![1216 dark 1](./dial-1216-dark-1.png) ![1216 dark 2](./dial-1216-dark-2.png)

![1216 dark 3](./dial-1216-dark-3.png) ![1216 dark 4](./dial-1216-dark-4.png) ![1216 dark 5](./dial-1216-dark-5.png)

![1216 dark 6](./dial-1216-dark-6.png) ![1216 dark 7](./dial-1216-dark-7.png) ![1216 dark 8](./dial-1216-dark-8.png)

![1216 dark switch](./dial-1216-dark-switch.png) ![1216 dark tomorrow](./dial-1216-dark-tomorrow.png) ![1216 dark still](./dial-1216-dark-still.png)

Both engines passed the pixel-angle checks in both themes and sizes, including the theme change, completion, Undo, day change and live motion preference. The hub stayed fixed. The four phone and five desktop contacts each pulsed once per turn, with sampled peak diameters 1.40–1.45 times their resting size. The separate rail check also stopped and resumed in both engines.

The first timing probe failed twice in WebKit desktop. Successive animation callbacks could return the same painted diameters while the callback clock advanced. The final probe compares the measured core size with the *rendered* beam angle in that same frame. It checks growth, settling, pulse spacing and centre position. The separate timed screenshot check still measures the beam against the 5.2-second clock.

## Original workflow results

All standard 01–07 replay commands below passed. The existing scripts worked on the integrated UI without changing their selectors or assertions. The following checks run on the baseline and integrated app unless identified as layout-only. Standard replay results are separate from the edge taps and clipped strip above.

| Workflow | Result and observed outcomes |
| --- | --- |
| Today and brief | Passed. Four stock items and two inbox links, no HTML edition in the brief. New linked Summary arrived during an outstanding completion, stayed in order and appeared once after Undo. Conversion from tomorrow produced one Task due today with its source and both links. Undo removed it. Cleared through one and zero, restored the last, cancelled and repeated Snooze, crossed midnight and verified 07:59 vs 08:00 and eight-second expiry. |
| Meetings and dates | Passed. Compared current and upcoming, merged and overlapping, all-day and Work PTO exclusion, no link, tomorrow fallback, details vs Join, day stepping/swiping, grocery notes and draft dates across midnight. The previous desktop had no Up next card. The integrated one followed the same phone rules. The phone Calendar shortcut carries the selected day. |
| Calendar and Tasks | Passed the standard replays. Day, week, all-day and 24-hour grid, hidden calendars, event merge choices, copy success and refusal, intercepted destinations and desktop panel. Checked row vs day gestures, hold and reorder shared with Today, reminders, dates, filters and source, overdue rescue at centre, Waiting, Booked exclusions, repeat successor and reopen, completed-work confirmation and deletion. The original edge-tap failure is recorded separately above. |
| Briefings | Passed counts 0, 1, 3, 4 and 12, last edition, category and read counts, feature fallback, scroll without reading, auto-read on open, interactive summaries, anchors, links, Mark all read, delete and cancel. A delayed article showed Loading, failed, stayed read and loaded on reopen after restoration. Desktop now exposes All before choosing a category for older editions, per the no-ceiling requirement. Baseline required Personal for #12. This is a visible default difference for review. Reader isolation passed separately in Chromium. |
| Navigation and research | Passed the Main tabs, every More tile, reselect and Back, direct rail destinations, Settings, focus, slash, Command/Control+K, arrows, Enter, Escape, empty results, task, event, order, note and edition search. Included cold Orders, AWS and briefing URLs, a foreground note message and House notification paths. The cold briefing link opened the requested older interactive edition and cleared the URL. Existing isolated native tests cover all five notification targets. One research update opened the note, several opened Notes. |
| Notes, House and Orders | Passed quick capture, edits, filters, delete/cancel, research, questions and task conversion. Checked the same Job in House and Tasks, scheduling, booking, Waiting, Postpone, Service details and permanent history. Full Chromium House walkthrough passed both versions, including archive/restore, Home facts, Vendors and notifications. Verified order statuses, filters, windows, local tracking and order-link popups, edit validation, arrival, Undo and deletion. |
| Net worth and AWS | Chromium Account tests passed both versions, both themes, 390 and 1280 px plus narrow cases. Same totals, periods, mask after reload, corrections, start dates, history, Closed Accounts, made-up imports and Holdings. Both engines passed the paired simulated AWS replay, including collapsed summaries, stale costs with a failed update, project and period totals, deploy history, manual refresh, ineligible vpn, cancel and confirm for Stop and Reboot, immediate Start and disabled controls during transitions. Opening More made zero AWS checks in the isolated fixture. |
| Shared UI and clients | Passed System, Light, Dark, blocked storage, persistence, selected date, unsaved draft, focus, scroll, nested confirmation, keyboard dismissal and demo sync. Chromium also exercised downward touch dismissal. Isolated saved Orders, EC2 and Accounts, offline rollback, Dismiss and alert expiry, failed sync recovery, denied and unverified push, notification load/save retry retaining the draft, and sign-out cleanup passed on both versions. |
| Updates | Passed in isolated Chromium. A controlled Web app running A stayed silent with identical assets for skipped documentation D. Offline without an update stayed silent. Waiting B stayed visible offline. Refresh after reconnect loaded B. On the fake iPhone bridge, a scheduled main build at D resolved to A. Opening and returning at A showed no prompt. The 30-minute check against B prompted once, Open TestFlight recorded one handoff and a failed return check hid the prompt. No live release or native call. |

### Readability and input

At 375, 430, 899, 900 and 1440 px the existing layout scripts checked keyboard and touch navigation, focus, last rows and responsive layouts. The additional check walks every full destination at 375 and 900 px. It measures horizontal overflow from the title through its ancestors at default scale, 115% CSS zoom and independently enlarged text (125% of each text element's computed size). The Briefings strip was the only width failure on `3047a3b`. Chromium also emulated the insets above. The phone tabs and the Settings sheet's pinned Done action cleared the bottom inset.

The two engines agreed on contrast for four rendered solid-fill samples. Light and Dark ratios respectively were 14.95 and 16.89 for the Today title, 5.31 and 8.34 for the date, 5.43 and 6.51 for the overdue label and 5.47 and 8.52 for the selected tab. All exceeded 4.5. This sample does not certify every text/background combination.

### Original repository checks

- `npm ci --offline --no-audit` installed the lockfile. `npm test -- --maxWorkers=2` ran alone at default limits. **1,718 passed in 100 files** in 29.40 seconds. The literal HEAD test that failed on the skipped baseline commit passed on this integration merge. Its assertion and release code were unchanged. No timeout or assertion was relaxed.
- `npm run lint` passed with two existing Date purity warnings. `npm run build` passed with a chunk-size warning. `npm run build:iphone` passed. `npx --offline tsc --noEmit -p amplify/tsconfig.json` passed with ignored type-only declarations for the six generated environments. No production outputs were present.
- `npm run test:browser` passed hostile markup, network and parent isolation, interactive scripts, styles, images, anchors and allowed connections with local fixtures.

### Not run

No actual device cutout, OS text-size setting, VoiceOver, OS keyboard or picker, home-screen install, signed iPhone build, push delivery, real TestFlight handoff, production accounts, live sync, live AWS or deployment. Physical hit testing may differ from browser emulation. WebKit lacks the Chromium inset override. The production-worker, failure and fake native fixtures, full House and Account scripts, and dedicated browser security test use Chromium only. The standard rendered replays and integrated state checks use both engines. No product changes or fixes were made.

## Reproduction

Start from a demo checkout using the [Radar prerequisites](../../../../scripts/radar/README.md). Run the [repository checks](#repository-recheck) with the full suite alone. Run each browser check as its own command. All four targeted checks should now pass. Keep timing checks separate from builds and unset `RADAR_OUTPUT` before the replays. Setting it makes `more.mjs` capture screenshots instead of running its workflows.

```sh
unset RADAR_OUTPUT
for engine in chromium webkit; do
  export BROWSER="$engine"
  for check in navigation layout today today-replay calendar-tasks more house-orders 07 today-motion 08-pulses 08-states; do
    node scripts/radar/"$check".mjs
  done
  node scripts/radar/briefings-notes.mjs --replay --notes --layout
  VERSION=current LAYOUT=1 node scripts/radar/house-orders.mjs
  for check in 08-access 08-readability phone-targets 07-cost-days; do
    node scripts/radar/"$check".mjs
  done
  RADAR_OUTPUT=".superpowers/radar/density-$engine" node scripts/radar/briefings-notes.mjs
done
unset BROWSER
node scripts/radar/more-updates.mjs
COVERAGE=1 node scripts/radar/house-orders.mjs
MAINTENANCE=1 node scripts/radar/house-orders.mjs
node scripts/radar/07-accounts.mjs
```

Capture new Chromium stills in an ignored directory. The original 176-image comparison excludes the extra states, motion and scrolled views. Compare by filename against the linked ticket directory, using 02 for Today and 08 for the replacement pairs. The 03 and 07 galleries now include the corrected captures. For the earlier screenshots of these screens, use the files at `3047a3b`. For example, `cmp "$RADAR_OUTPUT/tasks-390-light-current.png" .scratch/radar-redesign/evidence/03/tasks-390-light-current.png`.

```sh
export RADAR_OUTPUT=.superpowers/radar/08
node scripts/radar/capture.mjs Search Empty Calendar Tasks
node scripts/radar/today-capture.mjs
node scripts/radar/calendar-tasks.mjs details
node scripts/radar/briefings-notes.mjs
node scripts/radar/more.mjs
for source in baseline prototype current; do
  VERSION="$source" CAPTURE=1 node scripts/radar/house-orders.mjs
done
node scripts/radar/07-capture.mjs
node scripts/radar/08-states.mjs
node scripts/radar/today.mjs
node scripts/radar/today-motion.mjs
unset RADAR_OUTPUT
```

<a id="review-follow-up"></a>

## PR #109 review follow-up · 2026-12-11

This section covers the local implementation `a321890` on top of `2a8281a` for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). The earlier reports, including the independent recheck of `537c54b`, describe the revisions they tested. The [original workflow baseline](#inputs-and-independence) remains `74bda09`. All new images use fictional records in Chromium. Both Chromium and WebKit ran the [focused checks](../../../../scripts/radar/README.md#pr-109-review).

To reproduce the failures, copy `demo.mjs` and `review.mjs` to a temporary folder under the checkout. In the copies only, set the archive SHA in `demo.mjs` to `2a8281a8b38b1724ef3da25ae54ff3a7e84c2862` and use `withDemo('baseline', …)` in `review.mjs`. Run each of `phone`, `week`, `reader` and `unread` separately from the repository root. All four failed in both engines on that archive. Standup ended at y=705.81 with tabs starting at 581, Farmers market was 38.64 px wide at 900 px, the reader heading lacked focus and All lacked the accessible unread count. Run the unmodified [review script](../../../../scripts/radar/review.mjs) against the working tree for the corrected results.

### Calendar

- An eighth all-day row pushed Standup below the tabs at 375 × 667. The sticky header now scrolls within 60% of the content height above the bottom clearance. Timeline targeting and Back to now account for CSS zoom. Both engines opened Standup by tapping its visible centre before and after opening each of the eight all-day events at 375 × 667, 375 × 568 with 125% CSS zoom and 375 × 430.
- The desktop grid gives busier days more width. The headings, all-day and timed rows stay aligned. Short events reserve their displayed height in overlap calculations. An exceptionally crowded week can scroll sideways within the card. The ordinary demo week fits. On Saturday, Farmers market and Camping trip each measured 48 px wide at 900 and 1216 px and 54.06 px at 1440 px. All 1,936 samples per central 44 × 44 square hit the intended button. A single off-centre tap changed the selection and the details panel for each event.
- [03’s original comparison](../03/README.md#calendar) keeps the same reference and baseline. Wider Friday and Saturday columns leave less room for titles elsewhere. The time scale, merged colours, selected event and detail controls remain. Phone differences at 390 px were confined to small areas of the header edges and shadows. The week and event detail captures below use the same actions as 03.

| Calendar | Light | Dark |
| --- | --- | --- |
| Phone, eight all-day events, scrolled to the last | [375 × 667](./review/calendar-375-667.png) | [375 × 568, zoomed](./review/calendar-375-568.png) |
| Saturday overlap, Camping trip selected | [1216 px](./review/week-1216.png) | [900 px](./review/week-900.png) |
| Day | [390 px](./review/calendar-390-light-current.png) | [390 px](./review/calendar-390-dark-current.png) |
| Week | [1216 px](./review/calendar-1216-light-current.png) | [1216 px](./review/calendar-1216-dark-current.png) |
| Sprint planning | [Phone sheet](./review/sprint-390-light-current.png) | [Desktop selection](./review/week-1216-dark-current.png) |

### Briefings

- Pressing Enter on X Trends left focus on its row. Enter on the newest Evening Edition removed that row and [focused the reader heading](./review/reader-focus.png). Tab then reached Delete briefing. Pointer selection left the heading unfocused. The reader still opens automatically.
- With the fourth edition unread, [All and News each indicated one unread](./review/older-unread.png). The whole library still had two unread editions. Switching categories preserved the count. Opening the fourth edition cleared the older tabs’ dots and accessible counts. The sorted older set includes legacy editions in All. Phone categories still include the hero and omit it from their dots.
- The shared edition, unread and retention text changed only a few pixels in the summary line against [04’s gallery](../04/README.md#briefings). The 12-edition reference still fits five complete entries at 390 × 844 and seven at 1216 × 844 in both themes and engines. The last edition remains accessible.

| Briefings | Light | Dark |
| --- | --- | --- |
| Phone | [390 px](./review/briefings-390-light-current.png) | [390 px](./review/briefings-390-dark-current.png) |
| Desktop | [1216 px](./review/briefings-1216-light-current.png) | [1216 px](./review/briefings-1216-dark-current.png) |

### Review verification

The [local commands](#reproduction) above still apply. This pass used Node 22.24.0, npm 10.9.9, the offline lockfile install and the same clock and browser configuration. No production outputs, live accounts, services, deployment or signed build. The [device limits](#not-run) still apply.

- The selected-day queue, overdue and completion counts now come from [dayView](../../../../src/lib/dayView.ts). [Tests](../../../../src/lib/dayView.test.ts) include overdue work, waiting follow-ups and completions with and without dates. [Delivery tests](../../../../src/lib/orders.test.ts) cover ordinary stages, Delayed, Returned and Cancelled. [Briefings tests](../../../../src/lib/briefings.test.ts) cover unordered input, the fourth edition, unknown categories and the shared summary. [Timeline tests](../../../../src/lib/timeline.test.ts) cover three lanes with short meetings.
- Both engines passed `review`, the 12-edition capture, `briefings-notes --replay --notes --layout`, `calendar-tasks`, `navigation`, `today`, `today-replay`, `house-orders`, `08-states`, `08-access`, `phone-targets` and `08-readability`. These include the earlier Move to Today, category, Back and last-row checks. Phone and desktop both kept direct actions, including opening and reading an edition without an extra step.
- `today-motion` and `08-pulses` passed in both engines at both reference sizes in Light and Dark. The hub stayed fixed. Peaks ranged from 1.42 to 1.45 times the resting contact diameter. The full turn, state changes and live Reduce Motion switch passed.
- The paired Chromium `more-updates` run passed for both archived and current app inputs with the shared extraction helper. The checks include saved copies, failed saves, sign-out, the offline worker, Refresh, a skipped documentation release and the fake iPhone TestFlight prompt. The app makes no new data requests.
- In Chromium, the interactive architecture diagram highlighted the expected paths for Today tasks, Calendar, Search, House, Orders, Briefings and AWS. Moving the AppSync label into the gap above the data API cleared its overlap with two boxes. All seven views fit without label or box collisions.
- Both engines also passed `more`, `07-cost-days`, `layout` and the current `house-orders` layout pass. The existing date controls still provided direct access when bars were narrower than 44 px. The full Account, maintenance and month-end walkthroughs remain covered by the earlier independent recheck. This follow-up did not repeat them.
- `npm test -- --maxWorkers=2` ran alone at default timeouts after browser checks and builds. **1,722 tests passed in 100 files** in 28.53 seconds. `npm run lint`, `npm run build`, `npm run build:iphone`, `npx --offline tsc --noEmit -p amplify/tsconfig.json` with six ignored type-only environment declarations, and `npm run test:browser` passed. The two existing Date purity warnings and Web chunk-size warning remain.
