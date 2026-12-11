# 06: House and Orders

**What to build:** Open House and Orders from their existing entry points, see the full Radar layouts, and complete the same upkeep and delivery workflows. Keep every Job and Order linked to its original record.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** done

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Match the illustrated House summary, segmented Home, Upcoming, Checklist and History views, Job rows and desktop details. Compare empty and partial import, Needs dates, overdue and scheduled states, filters, Seasonal rhythm and Schedule coverage.
- [x] Open the same Job through House, Today and Tasks. Compare scheduling, To book, Booked, Booker, Vendor choice, Waiting, follow-up, Postpone, completion and Undo. Preserve the shared Occurrence and dates under ADR 0001. Confirm Service details, history, archive and recovery controls.
- [x] Verify Home profile, Home facts, Vendor lists and edits, DIY / Pro designation, contact links and existing confirmations. Check long labels, missing optional information and a failed save.
- [x] Match Orders status tiles, counts, delivery cards, status accents and desktop details using local artwork. Compare On the way and Done, grouped sorting, each status filter, empty results, undated deliveries, arrival windows, delays and tracking links.
- [x] Add and edit an Order, follow tracking and store links, mark it arrived, and cancel then confirm deletion using demo records. Preserve Returned and Cancelled, original status attribution, Done-only phone swipe and desktop controls. Verify existing navigation and return paths without requiring ticket 05.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Implementation and verification

Started from local `t3/implement-radar` at `6dfe4f9` and incorporated `1427dab`. Implementation `6ecc5c8`. See the [paired evidence and repeatable commands](../evidence/06/README.md) and [Playwright actions](../../../scripts/radar/house-orders.mjs).

The rendered tests first failed on the missing monthly summary, the missing desktop profile, the old tile height, the absent delivery panel and the gap before the first card. Each passed after its corresponding change. The baseline was the tracked source at `74bda09ead5e430d46e2800f68386d88691553af`. Both apps used the same fictional records, local Manrope, fresh contexts, en-US, America/New_York and System appearance. Playwright 1.65.0 used December 11, 2026 at 09:41 Eastern except for the existing maintenance walkthrough, which ran on the same Eastern day with the actual clock.

### Behaviour

- The existing Chromium maintenance walkthrough passed on the original and restyled apps in both themes. It checked empty setup and import, 10 scheduled Jobs and 17 needing dates, the same smoke alarm Occurrence from House, Today and Tasks, booking and Booker changes, usual and booked Vendors, phone and email links, Waiting and follow-up, Postpone and confirmation, completion and Undo, Service details, history, archive and restore, DIY / Pro, Home facts, Vendor edits and removals. It included simulated warm and cold Job opens. No additional appointment field or reminder was introduced.
- The ticket replay checked all four House views, assigning yesterday to the smoke alarm Job and seeing it as overdue, a refused incomplete fact and a long label. In a separate run, archiving all five Fall Jobs switched Fall rhythm to Schedule coverage, 5 of 22 (23%), on both versions.
- The Orders replay checked the same five outstanding and two completed records, all four filters, grouping and dates, the late shelf, the coffee window and an undated card. The Amazon and FedEx popups opened with the expected URLs and were fulfilled locally. Marking the only delayed Order arrived left an empty filter with Show all. Undo restored that Order. The replay added a parcel, changed the window, marked it arrived, set Cancelled in Done alongside Returned, cancelled deletion and then confirmed it. The extended Chromium run also edited the headphones’ notes without changing the visible Inbox agent and status date, and marked the added parcel arrived through the desktop panel. A synthetic left drag opened deletion only for phone Done cards. Both layouts retained deletion from Edit.
- Chromium and WebKit replayed the core Orders actions at 390 and 1216. Chromium also checked the last Order by keyboard, Escape and overflow in House Upcoming, Checklist and Orders at 375, 430, 899, 900 and 1440. The overflow check measures visible destination controls, excluding the rail’s floating labels and one-pixel accessible headings.
- The existing isolated maintenance store tests cover a partial import, retry with saved work intact, rejected stale saves, a failed successor write and recovery without duplicating history. Those errors cannot be produced through the stock demo. The demo has no agent-set `statusBy` value and the sheet shows the adding agent only. The status mutation and attribution code is unchanged from the baseline. Source inspection confirmed that a same-status edit preserves attribution, a manual change clears it, and Undo restores status and time only. No remote writes, device tests or live notification delivery were attempted.

### Visual comparison

Reviewed the matching Light and Dark states at 390 × 844 and 1216 × 844 against the local Radar HTML. The app uses its own safe area and desktop rail, so it omits the prototype’s simulated status space and desktop More link. The shared tabs and rail retain the app’s destinations and indicators. The visible differences within these screens are intentional.

- House keeps the header action, live count, longer Job names, actual next date, progress bar, numeric percentage and first-date prompt. These make the illustration card taller than the sample. The count and title follow each real group (Overdue, Today, Coming up and so on). Status, booking, Waiting, vendor, fact and DIY / Pro information can wrap. Call replaces the chevron when available. History has the full Service summary. Desktop previews up to three facts and two Vendors before selection, with the default Job editor below. Selecting a Job brings its editor to the top. Home keeps the full editable profile and Vendors with the editor beside them. No sample Jobs or extra list of duplicate controls.
- Orders uses the prototype’s local category illustrations and a package fallback. Each status count stays in the tiles, with group headings available to screen readers and pills on each card. The light amber text is slightly darker for contrast. Cards retain the order number, agent, carrier and tracking number where present and direct links and Mark arrived. This adds height. The desktop panel follows focus and selection, falling back to the first visible Order. A click still opens Edit immediately. The progress indicator uses the current status and the app’s Arrived wording, with distinct Delayed, Cancelled and Returned states. It adds no carrier event log or estimated time window.


### Repository checks

- Passed `npm run lint` with the existing Date warnings in App and DesktopApp, `npm run build`, `npm run build:iphone`, `npx tsc --noEmit -p amplify/tsconfig.json` with ignored local type declarations, and `npm run test:browser`. Opened the local architecture diagram in Chromium and inspected the House and Orders paths and labels.
- `npm test` and a repeat with two workers each passed 1,715 of 1,718. All House and Orders tests passed. Two unrelated tests exceeded the five-second timeout under load. All eight tests in those files passed when run with `npm test -- --maxWorkers=1 --testTimeout=30000 amplify/runtime/runtime.test.ts amplify/functions/agent-keys/script.test.ts`.
- The remaining failure was the existing 200 ms limit for 350 KB of unclosed angle brackets in `src/lib/briefingPreview.test.ts`. Running that file alone took 331 ms for the assertion on this branch and 340 ms on a fresh source archive of `74bda09` with the same dependencies. Neither the parser nor the test changed. The full suite was not green.

## Comments

2026-12-11 — Implemented locally for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `6ecc5c8`. Replay and comparison evidence in `ff62b91`. Integration and release remain with the coordinator.

2026-12-11 — Follow-up to [the integrated review](../evidence/08/README.md) for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). House and Orders use the corrected shared top padding. At 375 px both Back buttons now begin at y=61 with a 59 px Chromium inset. [The phone replay](../../../scripts/radar/phone-targets.mjs) checks the full 44 × 44 px square and returns to More from each upper edge. The [House and Orders captures](../evidence/06/README.md) matched at both sizes in both themes.
