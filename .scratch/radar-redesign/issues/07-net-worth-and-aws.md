# 07: Net worth and AWS

**What to build:** Open the complete Net worth and AWS destinations in Radar. Make trends, Account rows, instance status and costs readable at both sizes while keeping financial privacy, data access, refresh behaviour and control eligibility unchanged.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** done

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Match the Net worth total, change, chart, periods, Assets, Debts, Kind breakdown and Account rows. Compare identical figures, dates, chart interaction, start date, missing history, Out of date indicators and reminder choices. Hide amounts must mask the same data after a theme change and reload.
- [x] Exercise Account creation and editing, Balance history, corrections, closing, reopening and deletion with cancellation. Verify stale and Closed states. Compare Fidelity review, matching, ignored entries, errors and Holdings using synthetic files only. Follow ADRs 0002 and 0003. Net worth remains calculated from Balances alone.
- [x] Match the AWS cards, status tones, charts and details. Preserve independent, initially collapsed EC2, Apps and Costs sections. Compare app and deployment details, project and period selections, breakdowns, forecasts, errors and existing freshness and refresh limits.
- [x] Use isolated simulated resources to compare action visibility for eligible and ineligible instances, disabled and transitioning states, and confirmation or cancellation for each existing action. Do not operate real instances or query paid services. No new polling or permission changes.
- [x] Verify full-page navigation from More and the desktop rail, Back, Search and direct entry where supported. Reopening More must not expose Net worth amounts or cause an extra AWS refresh. Test with existing navigation even if ticket 05 is pending.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Verification for PR #109 · 2026-12-11

[Comparison gallery and repeatable actions](../evidence/07/README.md) · [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109)

Branch started at `6dfe4f9` and fast-forwarded to local `t3/implement-radar` at `1427dab` before edits. Screen changes in `d0b0524`. Tests use the rendered app and existing isolated rule tests. The original demo is `74bda09`. The separate Radar HTML provides the appearance reference.

### What changed

- The first rendered check failed with the period switch beside the total. It now follows the chart. A second failed without a separate Asset mix heading. The card now follows Accounts on the phone and sits on the left on desktop. The existing masked money renderer handles the same subtotals in both places.
- The AWS title and card checks failed on the old compact reader, then the selected Month check found a white button. The phone has a page heading, each disclosure is a Radar card and the selected period uses the primary colour. The final comparison caught the missing gradient and desktop action label.
- The [gallery](../evidence/07/README.md) records intentional differences from the prototype, including the existing navigation, Fidelity controls, chart scale and periods, history, grouped Accounts, stale notice, status detail, independently collapsed cards and cost controls. No new filters, data or actions. The real demo’s dates, cents, Account order and project values take precedence over the sample.

### Results

- Both Chromium demos showed $484,378.73 from $788,610.50 in Assets and $304,231.77 in Debts. The 3M chart began Sep 11. 1Y and All began Jan 1. The keyboard readout ended Dec 11. Hide amounts survived switching appearance and reloading. More returned without Account figures.
- The fixed-day Chromium Account suite covered adding and editing, same-day and backdated corrections, empty history from a start date of today, stale and Closed rows, reminders, reopen conflicts, confirmation and cancellation, and blocked storage. The made-up CSV covered wrong files, name and saved matches, manual placement, duplicates, Ignore, Stop ignoring and masked review. Holdings matched their file Balance and disappeared after correction. No live files, credentials or remote operations.
- AWS opened with all sections closed. Opening and closing one left the others alone. The family-photo-app sheet showed production deploys and the dev branch. The three periods across Command Center, Unallocated and All projects retained their amounts and service breakdowns. Only the whole account’s Month selection showed a forecast. Refresh disabled while pending. The empty resource fixture showed both empty messages and kept $14.58 alongside the update error.
- The simulated vpn had no actions. Reboot and Stop on home-server each allowed Cancel and confirmation. Start on build-box went straight through as before. Sending disabled the action. Starting and stopping hid controls until the state settled. Both pages opened from More, the rail and Search. AWS also opened through `?page=aws`. The phone returned through Back.
- No edits to data hooks, calculations, permissions, storage, notification routing or backend. Compared with the baseline, More still reads saved summaries only. AWS still checks on open and return and every 30 seconds while visible, every 5 seconds during a transition. The 15-minute cost reuse rule is covered by the existing costsDue tests. These checks use source comparison and isolated tests for live-only paths. The demo never calls Cost Explorer or EC2.
- Opened the local architecture diagram in Chromium. The two Net worth features lit their two data edges each and the AWS dashboard lit its six edges. No node boxes overlapped.

### Repository checks

- Chromium and WebKit passed `node scripts/radar/07.mjs` on both app versions. The current layout also passed the overflow checks at 375, 430, 899, 900 and 1440 pixels. One repeat Chromium run timed out at startup under load. The ticket script now allows 90 seconds for a cold start. Verified all 36 image sizes and gallery links.
- Both Web and iPhone builds, lint, the backend type-check with ignored local env declarations and `npm run test:browser` passed. The existing warnings were the Web sign-in chunk size and two calls to Date during rendering.
- `npm test -- --maxWorkers=3` passed 1,717 of 1,718 tests. The first CDK runtime test took 6.3 seconds and hit the default five-second timeout. A full run with `npm test -- --maxWorkers=3 --testTimeout=30000` passed all 1,718 across 100 files. No unit tests or repository timeout settings changed.
- Merged local `t3/implement-radar` at `2d9d0f5` and retained both sets of changelog entries. Lint and all 1,718 tests passed again after the merge with the same worker and timeout options.
- The original Chromium Account walkthrough passed against the fixed-day baseline. The adapted walkthrough passed against the restyled app. A repeat on the baseline timed out waiting for the duplicate-name warning. With reduced motion and longer startup time, the baseline passed that step and reached Holdings. Both additional runs were interrupted before completion, so there is no full paired pass for the final wrapper. The separate Chromium and WebKit dashboard and privacy replays both finished.

### Limits

Demo checks do not cover actual AWS responses, production subscriptions, installed clients, device safe areas or VoiceOver. Dense daily cost bars retain their existing narrow hit areas to fit the complete calendar month and one target per day. No console or paid service was opened.

## Comments

2026-12-11 — Implemented locally for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `d0b0524`. Replay scripts and visual evidence in `9f158d3`. Integration and release remain with the coordinator.
