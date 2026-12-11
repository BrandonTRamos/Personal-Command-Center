# 04: Briefings and Notes

**What to build:** Browse every available edition in the approved illustrated Briefings design and use the full reader. Capture and revisit Notes using Radar's compact cards and research dossiers. Keep both distinct from one-off agent items on Today.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** done

[Radar spec](../spec.md#briefings) · [Notes](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Match the cover and four category illustrations, metadata, unread markers, featured edition and compact rows. Check 0, 1, 3, 4 and 12 editions. With matching sample content aim for five complete entries on the phone and seven on desktop, including the feature. Scroll to and open the last one. Never cap or pad the list.
- [x] Keep phone newest-unread selection and fallback, All without the feature repeated, category membership, day grouping and dot rules. Preserve desktop Latest grouping, access to older editions, current selection and automatic reader behaviour. Scrolling or previewing must not mark extra editions read. Keep three-day retention.
- [x] Verify the full-screen phone reader, desktop split reader, interactive HTML, author links, Back, read timing, Mark all read, delete and cancel, missing content and saved copies. Run the existing briefing isolation checks. Keep the sandbox, content policy and network restrictions unchanged.
- [x] Match Notes quick capture, Research switch, filters, compact notes and dossiers, preserving ordering and live state. Check capture, validation, editing, saving, deletion and cancel, with and without findings.
- [x] Open new research from Today and Search. Test pending findings, follow-up questions, answers and seen indicators for a single update and several. Convert an edited note into a Task and verify its prefilled values, cancellation and successful removal from the visible Notes list.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Implementation and verification

2026-12-11 — Implemented locally for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `5c18917`, starting from `t3/implement-radar` at `6dfe4f9`. [Paired demo images, commands and visual differences](../evidence/04/README.md) · [Playwright replay](../../../scripts/radar/briefings-notes.mjs).

### Method

- Two independent comparisons used the fixed December 11 demo clock, America/New_York, fresh pages, local Manrope and reduced motion. The reference is the offline Radar variant C. The behaviour baseline is `74bda09`. Only the fictional fixture module changes for additional samples. No app test hooks, production configuration or live services.
- First failures included the fifth phone entry falling under the tabs, the twelfth desktop edition missing from the default list, the desktop feed exceeding the window, a full-width desktop dossier instead of two columns and the Notes filters bleeding beyond the capture card. The final layout checks cover those cases.
- Four local SVG illustrations follow the prototype. The phone keeps newest unread, fallback, category membership, unread dots, day groups, previews and author information. The desktop feature is already open and counts toward Latest. The rest of Latest stays above the filters. A new default All view shows every older edition, including any without a known category, instead of initially filtering to one category. Selecting another edition restores the newest row and highlights the selection where visible. The reader, HTML policy, cache, retention and read effects are unchanged.
- Notes uses one column on the phone and two on desktop. The same ordered records feed the cards. Real controls, attribution, new findings and answer indicators, follow-ups and Make task take more room than the mockup. Full editor + remains in the header. Quick capture uses its own + once there is text. The real desktop rail has a direct Notes destination.

### Results

- Chromium and WebKit passed both app versions at 390 and 1216 px. Edition cases used 0, 1, 3, 4 and 12 records. The phone showed one feature in All and included it under News. Scrolling left unread counts alone. The last edition opened in each nonempty set. Desktop automatically read the newest, retained selection on return and exposed older editions through categories. The sample fit five complete entries above the phone bar and seven in the desktop split view. All eight Chromium appearance comparisons passed the geometry checks.
- Exercised the stock phone reader and desktop split reader, Toggle summaries, anchor navigation, a locally intercepted author link, Expand, Back, Mark all read, Delete, Cancel and confirmed deletion. A rejected demo page showed the error and still marked the article read. Reopening retried it. There is no separate retry control.
- Replayed blank and valid capture, the Research toggle and full sheet switch, all filter buckets, editing, Cancel, Save, deletion with and without findings and cancellation. Today opened the one new answer and separately routed two updates to Notes. Search opened the answered note, leaving the other new findings. Asked from both the sheet and card. Verified edited title, revised text, due date, findings, answer and pending question in Add task. Cancelling kept edits. Adding hid the note. Undo restored it.
- Chromium and WebKit also opened the last note and edition at 375, 430, 899, 900 and 1440 px using touch or keyboard, with layout and appearance-change checks. The architecture diagram highlighted the Web app, agents, MCP, keys table, AppSync and DynamoDB for both entries without visible overlap.
- The isolated browser security check passed, including hostile markup, blocked requests and parent isolation. Saved-page and list recovery passed in the existing isolated briefing tests. The backend type-check passed with local ignored env declarations. No backend, permissions, native code, Today previews or generic sheet changes.

### Repository checks at `15b7ce2`

- `npm test -- --maxWorkers=2` passed all 1,718 tests in 100 files with default timeouts. Earlier runs under concurrent build load hit the 200 ms briefing preview limit and timeouts in the backend runtime and agent-key script tests. The targeted seven-file run passed 123 tests with a 20-second Vitest timeout before the final complete run passed with the defaults. No test limits changed in the repository.
- `npm run lint` passed with the existing Date-in-render warnings in App and DesktopApp. `npm run build` passed with the existing sign-in chunk size warning. `npm run build:iphone` passed. The isolated checks above used `npm run test:browser` and `npx tsc --noEmit -p amplify/tsconfig.json`.

### Limits

The demo cannot deliver live agent responses, sync writes between devices or exercise authenticated offline storage. The replay uses prepared answers and verifies new questions stay pending. Existing isolated tests cover saved pages, sync and rollback, research ordering, validation and conversion. No live account, real device, installed app, OS keyboard, VoiceOver or actual notification delivery was exercised.

## Comments

2026-12-11 — Integrated locally for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `011c716`. After merging House and Orders into the ticket branch, the first Chromium demo run at `4c0bd96` timed out waiting for navigation on the final Notes page. The unchanged rerun passed all eight layout comparisons, and all 16 PNGs matched the committed evidence byte for byte. The integration merge preserved that exact tree.

2026-12-11 — Follow-up to [the integrated review](../evidence/08/README.md) for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). The strip now matches the screen width and keeps horizontal scrolling inside the strip. [The phone replay](../../../scripts/radar/phone-targets.mjs) taps All, News, Film, Social and Personal and samples the full 44 × 44 px square before and after selection. At 375 px it also reaches both ends with category text enlarged to 125%. Notes’ Back target clears the 59 px inset at y=61 in Chromium. The [Briefings and Notes captures](../evidence/04/README.md) matched in both themes and sizes. Both engines passed the paired reader and category checks at 0, 1, 3, 4 and 12 editions. At 375, 390 and 430 px the strip starts at x=0 and spans the viewport. The 375 px screen also fits at 115% zoom and with 125% text.
