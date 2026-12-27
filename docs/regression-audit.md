# Which past failures would the PR checks catch?

This is a dated audit of Command Center through [24dfcf6](https://github.com/BrandonTRamos/Personal-Command-Center/commit/24dfcf6c7afd7e63dc18f3760e02415019b41869) (December 26, 2026). The checks exercise the current contracts. The percentages describe this sample and do not predict the share of future bugs that CI will catch.

| Historical records | Total | Existing | Extended | Gap | Detected |
| --- | ---: | ---: | ---: | ---: | ---: |
| Changelog fixes | 77 | 38 | 35 | 4 | 73/77 (94.8%) |
| Additional review and delivery cases | 50 | 41 | 8 | 1 | 49/50 (98.0%) |
| All recorded cases | 127 | 79 | 43 | 5 | 122/127 (96.1%) |

## How to read the results

- The changelog denominator includes every bullet under **Fixed** in the [main changelog](../CHANGELOG.md) and the [October archive](changelog/2026-10.md) at the cutoff. A bullet counts once even when it needs several probes. The [first bug sweep](../.scratch/bug-sweep/issues/) and [November 23 sweep](../.scratch/bug-sweep-2026-11-23/issues/) overlap these entries. All 18 tickets are represented in N05–N15 and N22–N28.
- The separate review sample comes from the 935 reachable commits (551 non-merge), the PR list through #167, review fixes and the [earlier test audit](../.scratch/test-purge/good-tests.md). It includes failures found before release. Related fixes for the same failure share a row. New requirements, proposed improvements, intentional redesigns and unresolved backlog observations are outside this fixed-bug sample. The review sample is a manual inventory, so its completeness is less certain than the changelog count.
- The 197 Amplify deployments of main through that cutoff included three failed builds. The original logs confirmed the lockfile failure and two type errors in S38–S40. Of 167 PRs, 22 had a non-green check summary. On the latest reported heads, 21 of these had cancellations only and [#80](https://github.com/BrandonTRamos/Personal-Command-Center/pull/80) deliberately broke Swift to verify the check. These statuses are separate from code failures.
- **Existing** means a pre-existing required check rejected the tested fault. **Extended** means this PR added a required scenario for a missing part of the contract. Some earlier checks already caught other parts of those cases. **Gap** includes retired and partially covered behavior, even when there is no longer a path to regress it.
- Each credited row has an observed failure. The audit restored a previous behavior in a disposable source copy, checked the failure and ran the corrected suite. Most probes reintroduced the fault in the current code because interfaces have changed. This measures whether the current checks would catch a recurrence. For S38 the comparison uses the original and current lockfiles. Unrelated build errors, missing exports and green manual-only checks earn no credit.
- A second experiment ran selected regression tests from 47 fix commits against the fix and its first parent using the same locked tools. All 47 corrected samples passed. In 32 samples the earlier source produced assertion failures. Cases where the earlier module or API did not exist were inconclusive in that comparison. These replays do not increase the denominator.
- Of the 45 browser faults replayed against relevant pre-PR checks, seven were already detected. The older runs caught the overflowing desktop task row but missed the first task stealing taps on Move to today. Extra scenarios for an already covered failure get no additional credit.
- The [first ten GitHub trials](https://github.com/BrandonTRamos/Personal-Command-Center/actions/runs/52041097696) exercised five browser selections. The [next ten](https://github.com/BrandonTRamos/Personal-Command-Center/actions/runs/52042267220) exercised the extended Calendar check and tab gestures. Two more ten-run trials verified [inset changes without a pending scroll](https://github.com/BrandonTRamos/Personal-Command-Center/actions/runs/52043791714) and [outer-page movement](https://github.com/BrandonTRamos/Personal-Command-Center/actions/runs/52044295785). All 90 suite executions in the 40 jobs succeeded without a retry. Regular PRs run the integrated checks once.
- Run `npm run check` and `npm run check:browser` for the current gates. Test names refer to the corresponding Vitest files. Browser names are selections in [the browser runner](../scripts/check-browser.ts). [Testing](reference/testing.md) maps them to commands. The historical faults and percentages are not runtime inputs to CI.
- The tests use fictional services, simulated clocks, browser layout and synthetic Apple responses. The launch and glass checks detect the known causes of the iPhone drawing bugs. They cannot establish pixel or gesture behavior on a physical phone. The old October repair lockfile also now fails npm 10 over a different dependency. The current lockfile passes. The audit did not exercise live delivery, external mail apps or service availability.

## Changelog fixes

### October

| Case | Source | Failure | Check or limitation | Coverage |
| --- | --- | --- | --- | --- |
| O01 | `ce56f30` | Phone tab bar moved when scrolling | `phone-targets` • move the outer document and the inner list independently, checking the bar stays pinned | Extended |
| O02 | `81f94ea` | Agent keys used the wrong resolver field | `agent-keys/handler` • list with a top-level fieldName | Existing |
| O03 | `736c35c` | Live lists missed changes while suspended | `live-lists` • suspend for 31 seconds, change a note without emitting a message, resume | Extended |
| O04 | `568fa54` | Gmail opened a web link on iPhone | `links` • convert a web inbox address on Apple mobile | Existing |
| O05 | `80c4aca` | Escape failed to close the top sheet | `live-lists` • Escape twice, first the booking question, then its parent | Extended |
| O06 | `80c4aca` | Long phone sheets hid the last actions | `phone-targets` • hit-test the actions before and after scrolling a long form | Extended |
| O07 | `80c4aca` | Sheet scrolling also moved the page | `phone-targets` • require overscroll containment on the actual scrolling sheet | Extended |
| O08 | `80c4aca` | Desktop brief menus overlapped adjacent items | The old menu was replaced with inline actions. | Gap |
| O09 | `80c4aca` | Narrow calendar blocks spilled their titles | `shared-look` and `calendar-reader` • three simultaneous short events with long titles, one line each | Existing |
| O10 | `80c4aca` | Edit and Revoke had undersized tap areas | Revoke has a measured touch target in live-lists. The old Edit button is gone. | Gap |
| O11 | `83d4be8` | Moving a future task left it due tomorrow | `tasks` • move tomorrow and month-end forward from their own due dates | Existing |
| O12 | `d5b95f8` | Gmail rejected a deep link to a single thread | `links` • convert an individual thread to the supported inbox URL | Existing |

### November

| Case | Source | Failure | Check or limitation | Coverage |
| --- | --- | --- | --- | --- |
| N01 | `b4b8ffc` | Narrow desktop task rows lost their delete button | `shared-look` and `calendar-reader` • check containment before Playwright can scroll, then tap Delete at 900px | Existing |
| N02 | `5e3ba2d` | Briefing policy applied after supplied markup | `briefings` and `briefing-security` • enforce the policy before supplied markup | Existing |
| N03 | `dce15b3` | Starting and stopping looked like Running in Dark | `live-lists` • compare both transition dots to Running in Dark | Extended |
| N04 | `981a241` | Settings copied an endpoint missing /mcp | `live-lists` • check the rendered field and captured clipboard write | Extended |
| N05 | `f305f0b` | Desktop quick entry kept yesterday’s date | `live-lists` • leave the composer open across midnight and inspect the submitted date | Extended |
| N06 | `ae4226b` | Unregistered device claimed notifications were on | `pushRegistration` • missing row, failed registration, lost subscription and offline checks | Existing |
| N07 | `6d53d36` | Offline reads reverted and failed deletes left unusable entries | `briefingSync` • retain held reads on refresh and restore a rejected delete | Existing |
| N08 | `a8b6f58` | Common English repeats produced internal errors | `repeat` and `mcp/server` • plain English, presets and malformed input | Existing |
| N09 | `50ef4bf` | Old completions looked recent | `tasks` • day, month and year at the age cutoffs | Existing |
| N10 | `cf48430` | Completed tasks lost newest-first order | `tasks` • completion date, same-day ties and late history | Existing |
| N11 | `505dc14` | Snooze Undo lost a carried-over item | `brief` • restore the prior wake time in the write and the visible item | Existing |
| N12 | `8960503` | Quick Undo broke the repeat chain | `task-repeat/series` • stale stream image, immediate Undo, then complete again | Existing |
| N13 | `74c608d` | Overnight events disappeared after midnight | `events` • split timed spans into daily parts, including the last partial day | Existing |
| N14 | `d2fcbd6` | A failed settings load showed defaults or stayed busy | `notificationSettings` and `live-lists` • refuse defaults on error, retry and show a saved off switch | Extended |
| N15 | `dba4535` | A dropped successor write stopped a series | `task-repeat/repair` • create the missed successor and record its link | Existing |
| N16 | `eda387f` | Rotating the briefing reader enlarged text permanently | `briefings` • supply both text adjustment rules ahead of reader content | Existing |
| N17 | `578c42f` | Finishing a late daily task skipped missed days | `repeat` and `task-repeat/series` • preserve missed fixed daily dates | Existing |
| N18 | `18286c1` | Service history inherited open booking, waiting or visit fields | `mcp/house` and `maintenanceStore` • exclude booking from history and new last-done records | Existing |
| N19 | `18286c1` | Cancelling a booking change discarded the selected date | `live-lists` • cancel a pending booking change and read back the chosen date | Extended |
| N20 | `18286c1` | An agent booking inherited the previous Booker | `booking` • agent default wins when the former Booker was the user | Existing |
| N21 | `d6d3aeb` | Concurrent default-anchor backfill produced spurious errors | The one-time backfill was removed in 8687e5a. | Gap |
| N22 | `9b9880e` | Holidays and birthdays collapsed into one series | `mergeEvents` and `search` • preserve embedded hashes, separate holidays and recurring birthdays | Existing |
| N23 | `779ef29` | A failed settings read sent default pushes | `notificationSettings` • reject failed and partial reads before planning | Existing |
| N24 | `74db729` | After completing counted from the scheduled day | `repeat`, `task-repeat/series` and `mcp/server` • pinned weekly and monthly intervals from completion | Existing |
| N25 | `9109d6e` | Early seasonal work recurred in the same season | `maintenance` and `maintenanceStore` • preserve the season of a moved appointment | Existing |
| N26 | `7322d22` | A missing sign-in chunk left a blank page | `signInLoad` • recover once and offer retry on continuing failure | Existing |
| N27 | `37aba82` | Fast conversion Undo lost both the source and task | `writeOrder` • delay creation until after Undo, then check both rows | Existing |
| N28 | `3a8b94c` | Desktop Waiting bypassed booking protection | `booking` and `live-lists` • no stopwatch for Booked, positive control on an ordinary task | Extended |
| N29 | `6e9bf7f` | Unrelated events merged over filler words | `mergeEvents` • reject a match on “out” alone | Existing |
| N30 | `92017c1` | Failed Account creation orphaned its first Balance | `live-lists` • reject one Account, accept another and check the only Balance belongs to it | Extended |
| N31 | `92017c1` | Phone Account rows clipped Out of date | `phone-targets` • measure the out-of-date line on a narrow phone | Extended |

### December

| Case | Source | Failure | Check or limitation | Coverage |
| --- | --- | --- | --- | --- |
| D01 | `c0b8091` | Day arrows and snooze cancel were hard to tap | `phone-targets` • hit-test the day controls and size snooze cancel | Extended |
| D02 | `ec5c007` | Hidden amounts and change direction were misread | `netWorthChart`, `hideAmounts` and `phone-targets` • spoken change, mask and toggle semantics | Extended |
| D03 | `ec5c007` | Period targets, date clearance and long stale labels failed on phones | `phone-targets` • size the switch, separate chart dates and rename a stale Account to a long name | Extended |
| D04 | `18d7d34` | Demo Undo failed to restore a snoozed item | `brief` • merge the restored item over the snoozed copy | Existing |
| D05 | `b5f6b1e` | A delayed note opened after navigating away | `live-lists` • leave before data arrives, return, then deliberately open the note | Extended |
| D06 | `b5f6b1e` | More missed midnight and counted unloaded Balances as stale | `moreHub` and `live-lists` • missing Balances stay unknown and the House tile advances at midnight | Extended |
| D07 | `b5f6b1e` | Light status badges lacked contrast | `shared-look` • measure status contrast on the current More rows | Existing |
| D08 | `b5f6b1e` | A late push status check overrode a newer change | `pushAnnounce` • deliver an older check after a newer toggle | Existing |
| D09 | `b5f6b1e` | More kept old AWS data after Back | `live-lists` • start with no saved copy, load the dashboard and return to More | Extended |
| D10 | `709736d` | House hints, seasonal progress, clear state and date labels were wrong | The former seasonal counter, fact hints and hero are gone. houseView still checks Needs dates. | Gap |
| D11 | `5c88501` | Blocked storage broke the initial colour scheme | `phone-targets` • block storage and inspect the theme before React runs | Extended |
| D12 | `f96eed5` | Narrow cost bars could not be selected | `cost-days` • zoom a narrow month and activate daily values by touch and keyboard | Extended |
| D13 | `ed3530d` | Back to More overlapped the phone cutout | `phone-targets` • exercise the top edge under a simulated cutout on four destinations | Extended |
| D14 | `ed3530d` | Briefing categories overflowed and missed taps | `shared-look` and `phone-targets` • hit-test the categories and scroll an enlarged strip to both ends | Existing |
| D15 | `ed3530d` | First task intercepted the lower edge of Move to today | `phone-targets` • check the whole 44px square, including the neighbouring task boundary | Extended |
| D16 | `a321890` | Older unread editions vanished from totals | `calendar-reader` • make a fourth edition unread, filter and open it | Extended |
| D17 | `a321890` | Keyboard focus was lost returning to the newest briefing | `calendar-reader` • use Enter and Tab on the current headline list | Extended |
| D18 | `a321890` | Crowded desktop week events lost usable targets | `timeline`, `shared-look` and `calendar-reader` • check separate usable lanes and tap overlapping multi-day bars | Existing |
| D19 | `a321890` | Many all-day events displaced phone meetings | `calendar-reader` • open all eight all-day entries and still tap a meeting on a short phone | Extended |
| D20 | `54b456e` | Expired question retries lost their ID and duplicate labels passed | `mcp/server` • retry an expired request and normalize duplicate choice labels | Existing |
| D21 | `54b456e` | Scrolled feedback was hidden and short links too small | `live-lists` • measure a one-character link and hit-test feedback after scrolling | Extended |
| D22 | `54b456e` | An uncertain answer blocked other questions and unsafe submissions went through | `live-lists` • reject unavailable storage, drop one reply and answer another question without replay | Extended |
| D23 | `5413319` | A failed briefing load cleared or stalled the list | `briefingFeed` and `live-lists` • preserve content on read errors and retry without navigation | Extended |
| D24 | `5413319` | Missed briefing messages were never recovered | `live-lists` • deliver no subscription messages, recover by poll and on brief return | Extended |
| D25 | `0bd7c83` | Dragging down missed the last slot | `reorder` • reach the last slot at the drag limit with unequal row heights | Existing |
| D26 | `e914fd4` | Desktop note cards stretched to match neighbours | `noteColumns` and `note-columns` • measure natural height and reposition after an answer | Extended |
| D27 | `e914fd4` | Notes put Search after Add | `shared-look` • keep Add last in phone headers | Existing |
| D28 | `d1a279f` | Placeholder text had too little contrast | `shared-look` • measure placeholder contrast against its background | Existing |
| D29 | `d1a279f` | Compact rail logo overlapped Search | `calendar-reader` • check the logo clears Search at the desktop breakpoint | Extended |
| D30 | `d1a279f` | House scrolled sideways | `shared-look` • compare scroll and client widths with larger text too | Existing |
| D31 | `aeb64fe` | Enlarged text clipped descenders | `shared-look` • measure clipped glyphs in task details, Up next and Notes | Existing |
| D32 | `952252f` | Scrolling or changing insets displaced the glass edge | `phone-targets` • move the installed-mode lens without resizing the bar and verify viewport coordinates | Extended |
| D33 | `30c251f` | A filter on the rotating launch radar drew magenta edges | `phone-targets` • disallow filters on rotating launch layers and their children | Extended |
| D34 | `7bf6036` | A web deploy offered an unavailable TestFlight build | `buildUpdate`, `testFlight` and `release-workflows` • only a successful, internally available upload qualifies | Extended |

## Other review and delivery cases

| Case | Source | Failure | Check or limitation | Coverage |
| --- | --- | --- | --- | --- |
| S01 | `b01aa67` | Skipping or deleting a future completion-based task could move it backwards | `tasks` • use the later of the due date and today | Existing |
| S02 | `eb97bb3` | Deleting the current occurrence could stop its series | `tasks` and `task-repeat/delete` • advance the open occurrence | Existing |
| S03 | `e678963` | A filter with no matches disappeared or matched uncategorized tasks | `tasks` • preserve the pressed chip and treat an empty category as no match | Existing |
| S04 | `e678963` | Move-to-today Undo rewound a task booked or waiting since the move | `tasks` • restore only unchanged, eligible rows | Existing |
| S05 | `0b316cf` | Long postponement could skip the next seasonal anchor | `maintenance` • defer well beyond the original anchor | Existing |
| S06 | `8960503` | Orphaned or deleted successors caused duplicate or broken repeats | `task-repeat/series` • adopt existing successors and replace dead references | Existing |
| S07 | `1da5c06` | Import success included Balances that failed | `fidelitySave` • count confirmed saves | Existing |
| S08 | `1da5c06` | A skipped or ignored account kept a stale import name | `fidelityUpload` • refresh the name without opting into a Balance | Existing |
| S09 | `1da5c06` | An existing link let an ineligible Account Kind through | `fidelityUpload` • change the linked Kind | Existing |
| S10 | `1da5c06` | Footer text became an account or the download date went missing | `fidelityFile` • parse a table without a trailing blank and a download line above it | Existing |
| S11 | `1da5c06` | Deletion confirmation gave a count before Holdings loaded | `netWorthClosed` • unknown is distinct from zero | Existing |
| S12 | `1ea5373` | Push failure messages were unreadable or exposed device data | `notify/webPush` • use the message and redact the address and keys | Existing |
| S13 | `2f8372c` | Scheduled builds after a notes-only merge could name an undeployed revision | `buildInfo` • skip only terminal deploy markers along first-parent history | Existing |
| S14 | `2f8372c` | Evicting web storage lost the registered iPhone address | `applePush` • recover from native storage, including cleanup | Existing |
| S15 | `f5117e8` | An active Notes filter could hide a newly created note | `notes` • reset only when the new item would be hidden | Existing |
| S16 | `e3cec98` | Malformed markup stalled previews or included non-prose | `briefingPreview` • ignore template content and bound the 350 KB unclosed-tag case | Existing |
| S17 | `0adb454` | Merged calendar labels followed arrival order | `calendars` • reverse the input order | Existing |
| S18 | `9b3438d` | A failed task save looked successful and lost edits | `taskDraft` • preserve the draft through rollback | Existing |
| S19 | `9b3438d` | One-line entry confused month names with times and left prepositions behind | `taskLine` • test time, day and restored plain text | Existing |
| S20 | `9b3438d` | Hidden desktop tasks showed an all-clear message | `taskEmpty` • distinguish an active source filter | Existing |
| S21 | `9b3438d` | An empty summary kind was accepted | `mcp/server` • send an empty value through add_summary | Existing |
| S22 | `9b3438d` | The AWS problem action omitted the name of an unnamed instance | `awsProblems` • use its ID | Existing |
| S23 | `4b98d10` | The docs check missed deleted paths inside punctuation | `doc-limits` • exercise quotes, brackets, options and line ranges | Existing |
| S24 | `9b3438d` | Calendar opened the wrong week from Today | `today` • navigate across the week boundary | Existing |
| S25 | `4b98d10` | A damaged package record was mistaken for a valid install | `check-runner` • parse malformed and incomplete install records | Existing |
| S26 | `4b98d10` | The colour check mistook selectors for colours | `color-tokens` • distinguish selectors and declarations | Existing |
| S27 | `d21ef36`, `0b3361e` | Provider errors exposed private causes or arbitrary error names | `publicErrors` • retain only permitted error categories | Existing |
| S28 | `2abbee6` | The iPhone deployment wait could omit a shared backend input | `deployed` • compare the real bundle inputs to the deployment gate | Existing |
| S29 | `3c6fc98` | A later deployment in the same tab could not recover sign-in | `signInLoad` • successful load clears the reload marker | Existing |
| S30 | `28a50e5` | Join lost its full hit area | `today` • hit-test the visible button and its extension | Existing |
| S31 | `28a50e5` | The follow-up day vanished from waiting rows | `tasks` browser • check the date in the row and the sheet | Existing |
| S32 | `28a50e5` | The Notes selector lost shared selection or target behavior | `note-columns` and `shared-look` • exercise selection and target size | Extended |
| S33 | `28a50e5` | Dismiss preceded Snooze in keyboard order | `live-lists` • tab from the last reference | Extended |
| S34 | `8a96667` | Timed tasks could drop the agent’s note | `tasks` browser • keep the note alongside a separate due time | Existing |
| S35 | `9b3438d` | The desktop task toolbar spilled off the narrow rail layout | `shared-look` • enlarged text at 900px | Existing |
| S36 | `8d6ea19` | Phone Calendar offered duplicate sync controls | `calendar-reader` • count the accessible sync actions | Extended |
| S37 | `781e5df` | Cancelled gestures could select a different tab or leave a drag active | `tab-gestures` • release outside the target, lose pointer capture, cancel touch and use the next tap | Extended |
| S38 | `03bd30b` | An incompatible lockfile broke the Amplify install | `packages` • npm 10 refuses the original lockfile and accepts the current one | Existing |
| S39 | `09162f7` | An agent-key test dereferenced an optional SDK field | `backend-types` • TS18048 on the original access | Existing |
| S40 | `244640d` | An MCP test supplied an untyped stored record as a Task | `backend-types` • TS2345 on the original call | Existing |
| S41 | `8beaad9` | A skipped release cancelled another upload | `release-workflows` • verify the shared non-cancelling queue | Extended |
| S42 | `4d64af8` | A branch pilot skipped the internal availability check | `testFlight` and `release-workflows` • run both branches with matching and unrelated build IDs | Extended |
| S43 | `4d64af8` | An archive could package web or Capacitor files different from the verified bundle | `iphone-handoff` • run the post-archive comparison with changed and extra files | Extended |
| S44 | `a567430` | The interactive setup wizard waited on the browser process | `iphone-handoff` • keep a simulated browser open and answer the next prompt before it exits | Extended |
| S45 | `1ea5373` | The public-repository audit script could overlook a failed read | The one-time script has been removed. | Gap |

### House review cross-check

The original House and House MCP changes also included these five pre-merge fixes. They were checked separately against the existing persistence tests and are included in the additional cases above.

| Case | Source | Failure | Check or limitation | Coverage |
| --- | --- | --- | --- | --- |
| S46 | `8dd81fd` | Undo could reopen a historical last-done record | `maintenanceStore` • refuse Undo on history and verify only one open occurrence | Existing |
| S47 | `8dd81fd` | Undo could delete another device’s new successor | `maintenanceStore` • complete again during removal and verify the replacement | Existing |
| S48 | `8dd81fd` | Restoring a Job could overwrite a newer archive | `maintenanceStore` • archive again during propagation and reread the root | Existing |
| S49 | `8dd81fd` | A stale edit could change completed history | `maintenanceStore` • complete during Save and reject the stale version | Existing |
| S50 | `63afa50` | Repeating an agent completion could finish the next occurrence | `mcp/house` • submit the earlier occurrence ID a second time | Existing |

## Keeping the checks useful

Use a failing example at the closest public interface. Start with types, lint or a pure rule. Use a browser when the bug depends on rendering, input, timing or which service call a screen actually makes. For example, a tap can succeed after Playwright silently scrolls a clipped button into view. The compact desktop check measures containment first, then taps it. The phone check changes the inset and restores it before scrolling because a pending scroll can mask a missing resize observation. It then moves the outer page. The original viewport-height layout let the tab bar move 40 pixels with the document.

When a feature changes, preserve the user outcome and update the scenario. Count a superseded requirement as a gap in this dated audit instead of carrying an obsolete assertion forever. Future measurements should name their own cutoff and keep their own denominator.
