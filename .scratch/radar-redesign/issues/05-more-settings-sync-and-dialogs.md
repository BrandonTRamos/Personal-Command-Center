# 05: More, Settings, sync and shared dialogs

**What to build:** Use Radar's More tiles to reach full pages and manage appearance, notifications and calendar sync. Make the shared sheet and dialog surfaces consistent across clients. Keep the actual controls and their existing entry points.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** done

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Show the four phone tiles for Notes, House, Orders and Net worth, the full-width AWS card and the utility rows. Check real counts, badges, order dots, research, cached summaries and never-opened fallbacks. Show no dollar figure on the Net worth tile. More must not trigger an AWS check.
- [x] Tap every tile, interact with the full existing destination, and return. Notes, House, Orders and Net worth keep More selected. AWS opens full screen with Back to More. Verify More reselection, fresh summaries on return and direct desktop destinations. No summary-only substitute or new desktop route.
- [x] Use the existing Settings sheet, More utilities and sync controls. Compare Auto/System, Light and Dark, push states and permissions, actual notification preferences, retry, sign-out, client-specific update surfaces, last sync, manual sync, in-progress, error and unavailable states. No demo-only switches or pages.
- [x] Apply the shared surface treatment to phone bottom sheets and desktop dialogs, including grabbers, inputs, validation, confirmations and error notices. Screen-specific content stays with its owning ticket. Verify safe areas, field focus, drafts, keyboard clearance, stacked sheets, Escape, swipe-down and cancellation without losing the underlying screen.
- [x] Exercise saved copies and a failed save in demo mode or existing isolated fixtures. Check preserved messages, retry behaviour, dismissal and focus return. Inspect the Web app’s Refresh banner and the iPhone app’s build banner in their existing states. Preserve the installed client’s update action, message, dismissal and offline behaviour. Leave device registration, permissions, sync frequency, persistence and sign-out logic untouched.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Implementation and verification

[Paired screenshots and replay commands](../evidence/05/README.md) cover the original app at `74bda09`, the approved Radar HTML and the restyled app. Both app runs use fictional local records, 09:41 Eastern on December 11, 2026, System appearance, local Manrope and reduced motion.

### Visual comparison

- More matches the prototype’s 18px insets, 12px gaps, 46px pastel icons, 16px titles, full-width AWS card and three 57px utility rows. The app uses the device’s safe area instead of reserving the prototype’s simulated status bar. The original subtitle, live badges, four order dots, longer summaries, AWS name, health and cost stay visible. A chevron fills an otherwise empty status position. Summaries can wrap, so the first row is taller with these records. Net worth shows no figures beyond counts.
- The existing Notifications & Settings row, Auto / Light / Dark choice and one-tap calendar sync stay in More. Note research stays in Notes and its existing shortcuts. Desktop uses the rail. The prototype’s standalone sync page, sample connections, timestamp and Refresh preview would add a step and invented data. The captures show the real control while syncing.
- Settings remains a scrollable sheet with a grabber or a centred wide dialog. It uses Radar cards and right-aligned switches while keeping System, the device explanation, all seven actual preferences, time, lead, Save, Agent keys, Account when configured and the pinned Done button. Wide forms retain 560px for their controls. Standard desktop dialogs use 450px. The app retains the larger touch areas, safe-area padding, focus styles, validation, confirmations and the original dismissal paths.
- Red checks before styling found 10px grid gaps, 48px rows, the old 22px sheet corners, ungrouped settings, misaligned switches and a 36px update action. Inspection also caught the reminder choice losing its last letters at 136px. Chromium measured a required width of 144px. The field now sizes to its options.

### Behaviour replay

- Chromium and WebKit passed the full demo replay at 390 × 844 and 1216 × 844. Both also checked switch alignment, field width, clipping, focus and the final settings actions at 375, 430, 899, 900 and 1440px with a shorter 480px viewport and 115% CSS zoom during editing. Chromium also passed the synthetic downward touch gesture and emulated 59px top and 48px bottom safe areas. The confirmation opened with Cancel focused.
- Opened all five destinations from More and directly on desktop. Read Winter tires, saw the badge update, imported the sample maintenance list, opened Checklist and reselected More. Validated a bad tracking link, preserved a draft across appearance changes and cancelled order deletion. Hid amounts, changed the chart period and opened a simulated instance. Escape dismissed only the Stop confirmation, then the instance sheet. No instance action was sent. Back returned to More.
- Checked theme choices, demo push unavailability, seven preference switches, disabled fields, edits, Save, draft focus, cancelling key actions and manual sync back to idle. A keyboard-opened Settings sheet kept focus on its launcher after Escape. Clicking Done left focus on the document as before. There is no general focus restoration after removing a focused button.
- Isolated Chromium replay on both versions used the real More, Orders, Settings and save alert with in-memory data, browser push and sign-out substitutes. Checked never-opened fallbacks, saved Orders, Accounts and EC2, no AWS check, rollback after an offline Mark arrived attempt, Dismiss and ten-second expiry, two-minute sync status and failed sync recovery, blocked permission, unverified status retry to On, notification load and save retry with the draft intact, and sign-out cleanup.
- Local production Web builds installed A in Chromium. A skipped documentation merge served the same worker. No prompt appeared. A waiting B prompted “A new version is available.” and stayed visible offline. Refresh after reconnect loaded B. The iPhone fixture resolved a scheduled main build on the skipped merge to A. Opening and returning at A gave no prompt. The 30-minute check against B showed “A newer version is ready.” Open TestFlight recorded one fake handoff without reloading. An offline return hid the banner. Neither client offered a dismiss button. No release, native, worker, notification, authentication or data logic changed.
- The interactive architecture page highlighted both clients for Radar and the Web app, AppSync and calendar sync for More. No new diagram overlap observed.

### Limits

The prototype and app use different example records. The demo regenerates Orders, Net worth and AWS summaries. Saved-copy and error checks therefore use the isolated fixture. Browser viewport and inset simulation cannot establish physical keyboard, cutout, installed home-screen, push delivery or TestFlight behaviour. No live account, service, signed app or device was used.

### Repository checks

- Lint passed with the existing Date warnings in App and DesktopApp. Web and iPhone builds passed. Web reported the existing sign-in chunk size warning. Backend TypeScript passed with ignored, type-only environment stand-ins. The browser security check passed.
- The first full run (`npm test -- --maxWorkers=3`) passed 1,714 of 1,718 tests under heavy concurrent load. The two 350 KB Briefing preview speed checks exceeded 200ms. The runtime and terminal agent-key tests exceeded Vitest’s five-second limit. All 26 cases in those three files passed with one worker and a 30-second runner timeout, including the original 200ms assertions. No test limits or build code were changed in the repository.
- A second full run with two workers passed 1,717 of 1,718. Only the backend runtime test exceeded its time limit. All six runtime tests then passed alone at the default timeout.
- Merged the local integration branch through `2d9d0f5`. Kept the House and Orders changelog entries alongside this ticket’s entry. Updated the demo replay to find the running shoes even when the store comes first and let the isolated fixture load the new local SVGs.
- After merging 06, both browser replays on the current app, both versions of the update and isolated failure checks, and lint passed. The serial full run passed 1,717 of 1,718. The unclosed `<` preview check exceeded 200ms. All 18 preview tests passed on immediate isolated rerun at their original limits. Every test passed at its normal limit across runs, but no single full run was green.

## Comments

2026-12-11 — Implemented for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `f6095e1`, including the [comparison gallery](../evidence/05/README.md).
