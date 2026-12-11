# 01: Radar design system, themes, navigation and Search

**What to build:** Open Command Center in either appearance, find an existing item through Search and move between pages using the approved Radar navigation. Establish shared colours, typography, icons, card surfaces and control states through this working flow first. Leave screen-specific composition to tickets 02–07.

**Blocked by:** None (can start immediately)

**Status:** done

[Radar spec](../spec.md#use-one-design-on-the-existing-clients) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Match the reference palette, Manrope scale, spacing, corner radii, dividers and active, disabled, focus and warning treatments. Keep the existing 900 px layout boundary, safe areas and scroll clearance. No sample data, preview controls or layout chooser ship.
- [x] Keep System, Light and Dark in sync with the existing stored preference, first paint, browser bar, desktop selector and system changes. Exercise reload, blocked storage and an open draft. Changing appearance preserves focus, content, scroll position, date and selection.
- [x] The phone retains Today, Calendar, Tasks, Briefings and More in the frosted floating capsule. Verify the selected pill, badges, collapsing titles and reachable last rows. A linked destination still selects the correct tab.
- [x] The desktop has the 84 px icon rail, recognizable sweeping radar mark, active state and all existing destinations. Verify direct access to House, Search, Settings, appearance and sync, with names available on hover, focus and to assistive technology. Respect Reduce Motion.
- [x] Open Search by touch and keyboard, including Command/Control+K and slash. Compare phone keyboard focus, results, empty state, result destinations, dismissal, Back and notification routing. Searching must not trigger new remote requests.
- [x] Use a reproducible demo day for the paired visual and behaviour checks below. Record the baseline revision, fixture state and clock so the other tickets can repeat the comparison. The remaining screens must still work before their own redesigns land.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Implementation and verification

Confirmed a clean start at `74bda09ead5e430d46e2800f68386d88691553af` on both the ticket branch and local `t3/implement-radar`. Implementation commit `5c88501`. [Paired images and motion frames](../evidence/01/README.md) · [Reusable demo and capture instructions](../../../scripts/radar/README.md).

### Inputs and comparisons

Playwright 1.65.0, Chromium and WebKit on Linux, 09:41 on Friday, December 11, 2026 in America/New_York, en-US, local Manrope, pixel ratio 1. Both app revisions used clean browser contexts, System following the chosen scheme, no saved copies, the same stock fictional records and the untouched House checklist. The baseline archive runs in a temporary folder. No live account, credentials, service worker or external requests were used. The capture script opens the offline prototype with Radar selected. All stills use reduced motion.

The [gallery](../evidence/01/README.md) shows the original app, the prototype and the restyled app at 390 × 844 and 1216 × 844 in Light and Dark. The comparison covers navigation over Today, Search for “Calendar” and an empty search for “zzzzzz”. Differences to keep in view during integration follow.

- **Phone.** The capsule is 364 × 66 at 390px, 13px from each edge and 20px from the bottom before safe-area adjustment. The real phone reserves its own safe areas. The prototype reserves 48px at the top for simulated system chrome. The app keeps the compact title on scroll, badges, larger tap areas and Settings access.
- **Desktop.** The 84px rail uses the prototype’s brand, divider, selected tile, accent and icon spacing. After Briefings the five secondary destinations appear directly, starting with Notes in the space of the mock ellipsis. The remaining icons shift up one place to fit the existing native theme selector and calendar refresh with status. Names and the Search shortcut appear on hover or keyboard focus. The brand and initials remain decorative, with Today and Settings directly available. The rail scrolls on short windows.
- **Search.** The phone keeps a grabber and keyboard clearance. The centred desktop dialog is 450px wide. Both retain 44px close and clear targets, an accent focus ring, highlighted keyboard selection, grouped results, full metadata, Show all and the original empty message with the query. These make the populated dialog taller. “Calendar” finds the Calendar page and a task whose source is Calendar. The prototype shows Calendar and a separate sync page instead. The blank query retains the app’s ten page shortcuts.
- **Surrounding screens.** Today still shows the current headline, day controls, four brief items and a meeting in progress. The prototype uses two items and a future meeting. The Today cards and large dials belong to 02. Destination layouts and shared dialogs remain with 03–07. The native launch screen, installed icons and client update mechanisms were left alone.

### Replay

- `node scripts/radar/navigation.mjs` and `BROWSER=webkit node scripts/radar/navigation.mjs` passed against both app versions. Tap and click focused Search. Command+K, Control+K, slash, empty results, clear, Escape, Cancel, arrow selection and Enter worked. The same task, meeting, note, order, edition and Calendar page opened. The tests also covered all tabs and More tiles, More reselection, Back, the desktop links, sync busy state, Settings, cold Orders URL and an open-app note notification message. Unexpected external HTTP requests fail the run.
- Theme checks covered saved Dark on reload, Light and System from Settings, the desktop selector, blocked storage, device changes and the same unsaved task for December 12, including focus and text selection. A separate Chromium check opened Search, pressed Arrow Up to select Settings and changed System appearance. The focused box, selection and 68px scroll offset survived. All rail names appeared on hover. The first red check reproduced a light browser bar with storage blocked on a dark device. The inline script now falls back to System before the app loads.
- `node scripts/radar/layout.mjs` and the WebKit variant checked the collapsing Tasks title, opening the last task above the bar, 44px minimum navigation targets, the last Search result and horizontal overflow at 375, 430, 899, 900, 901 and 1440px. Scrolling to the last task initially put it under the tabs. The screen now reserves scroll padding. WebKit also exposed a clipped final result with padding on the dialog. The scroll margin now travels with the result. Both themes showed a clockwise turn, stationary rings and hub, still frames with Reduce Motion enabled live, then movement again when disabled.
- Opened the interactive architecture diagram in Chromium. Radar highlights the two clients. Search highlights the Web app, AppSync and DynamoDB. More highlights the Web app, AppSync and calendar sync. No overlap observed.

### Limits

Browser focus and synthetic notification entry points were exercised. An actual iOS keyboard, device cutouts, installed clients, VoiceOver, live push delivery and live sync were not exercised. The demo has one new research answer. Multiple updates, larger text, zoom and broader destination and client regression coverage remain for their owning tickets and 08. Motion frames show the small mark only.

### Repository checks

- `npm test` passed all 1,718 tests across 100 files on the implementation commit. The initial run on the notes-only starting HEAD passed 1,717. The iPhone build test expected the HEAD SHA, while build metadata intentionally skips commits ending in `[skip-cd]`. It passed after the implementation commit with no test or release changes.
- `npm run lint` passed with the two existing Date-in-render warnings in App and DesktopApp. `npm run build` passed with the sign-in chunk size warning. `npm run build:iphone` passed. Neither build contained the prototype controls.
- `npx tsc --noEmit -p amplify/tsconfig.json` passed using ignored local env type stand-ins. The initial notify stand-in lacked the Apple push variable declarations. Adding only those declarations locally resolved the type errors. `npm run test:browser` passed the isolated reader and security checks.
- No backend, native, permissions or deployment changes. The parent owns final status and PR attribution.

## Comments

2026-12-11 — Completed in [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). Implementation in `5c88501`, verification and comparison evidence in `7f14c3c`.

2026-12-11 — Follow-up to [the integrated review](../evidence/08/README.md) for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). The shared top padding now accounts for the full Back row. With a 59 px Chromium inset, Back to More starts at 61 px in Notes, House and Orders and 59 px in Net worth at 375 × 844. The [phone target replay](../../../scripts/radar/phone-targets.mjs) samples all 1,936 points in each 44 × 44 px square and taps one pixel from the top. It covers all four destinations at 375, 390, 430 and 899 px. WebKit checks the same routes without an inset override. Only local fictional data was used. Ticket 08 remains open for independent verification. Chromium and WebKit both passed the unchanged `08-access.mjs` and `08-readability.mjs` checks and the new phone replay. No physical device was tested.
