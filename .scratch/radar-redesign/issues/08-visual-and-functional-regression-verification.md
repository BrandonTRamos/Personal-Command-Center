# 08: Full visual and functional regression verification

**What to build:** Verify the integrated Radar redesign against both the approved prototype and the pre-redesign app. Deliver a reviewable record of visual matches and workflow outcomes, with reproducible discrepancies assigned to the responsible ticket. Keep this verification independent of any redesign decisions.

**Blocked by:** [02 Today, animated radar, agent brief and schedule](./02-today-radar-brief-and-schedule.md), [03 Calendar and Tasks](./03-calendar-and-tasks.md), [04 Briefings and Notes](./04-briefings-and-notes.md), [05 More, Settings, sync and shared dialogs](./05-more-settings-sync-and-dialogs.md), [06 House and Orders](./06-house-and-orders.md), [07 Net worth and AWS](./07-net-worth-and-aws.md)

**Status:** ready-for-agent

[Radar spec](../spec.md) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Record the baseline and integrated revisions, demo data, preferences, clock, locale, browser, viewport and motion setting. Use the same inputs per comparison. Account for functionality added after the spec. Use only fictional data and isolated fixtures under ADR 0004.
- [x] Compare Today, Calendar, Tasks, Briefings, More, Notes, House, Orders, Net worth, AWS, Settings and calendar sync in Light and Dark at 390 × 844 and 1216 × 844. Inspect real controls in place where the app uses sheets, rows or direct desktop destinations. Include Search, forms, dialogs, validation, loading, empty, error and all-clear states.
- [x] Provide paired stills with motion reduced. Check order, dimensions, type, wrapping, icons, colour, density and elevation. Exclude only the prototype controls, device frame and actual system chrome. Record necessary differences for existing capabilities. Flag every unexplained discrepancy.
- [ ] In Chromium and WebKit, check 375 px, 430 px, both sides of 900 px and a wider desktop. Verify safe areas, zoom, large text, contrast, keyboard and touch navigation, visible focus, 44 px touch targets, last-row access and no unintended overflow. Capture a full 5.2-second sweep, pulses, state changes and live Reduce Motion changes.
- [x] Replay every behaviour row in the spec against both app versions. Cover incoming brief items and Undo, meetings and date changes, gestures and Task rules, the twelfth briefing and HTML isolation, research and notification destinations, every More page and Back, House and Orders, masked financial data, simulated AWS, settings, offline copies and failed saves.
- [ ] Compare records, counts, ordering, dates, selections, links, required taps, persisted outcomes and side effects. Include the Installed web app’s Refresh flow and the iPhone app’s TestFlight prompt. Use isolated version fixtures to verify that a documentation-only merge between releases does not itself prompt an update. Run the repository tests, lint, Web app and iPhone app builds, backend type-check and browser security checks. Record pass, fail and unrun results with evidence. Keep this ticket open until regressions are corrected and rechecked.

## Comments

2026-12-11 — Verified the integrated tree at `3047a3b` for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109). **Open pending corrections and recheck.** See [paired evidence, exact steps and results](../evidence/08/README.md).

- **03** owns Move to Today. On the phone the reachable height fell from 44 to 41 px. The lower-edge Chromium tap no longer moves the overdue task.
- **04** owns the Briefings category strip. At 375 px its width is 379 px and it begins at −2 px. The News pill also falls short of 44 px on both versions.
- **01 with 04, 06 and 07** owns clearance of the Back targets under a simulated top inset. **07** retains the previously documented narrow daily cost targets. Both are existing limitations against the target-size requirement.

Run both engines with `node scripts/radar/08-access.mjs` and `node scripts/radar/08-readability.mjs` as described in the evidence. Repeat the affected workflow and visual comparisons after integrating fixes. The regular replay and repository checks do not catch these geometry failures.
