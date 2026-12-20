# Testing

## Agent questions

- Agent questions: `node scripts/radar/decisions.mjs` and `BROWSER=webkit node scripts/radar/decisions.mjs` check both Today layouts in demo mode, including a saved question after a reload without the feed.
- `node scripts/radar/decision-expiry.mjs` (also with `BROWSER=webkit`) checks exact expiry, resume and All clear.
- MCP request tests use an in-memory store and a controlled clock.
- `node scripts/radar/decision-snooze.mjs` (also with `BROWSER=webkit`) checks overnight snoozing, the exact wake time and the last available option.
- For the separate persisted answer, dismissal and snooze checks start a disposable DynamoDB Local with a fresh disk directory, shared DB and only loopback available.
- Run `DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:18888 npx vitest run amplify/functions/decision/decision-write.test.ts` inside that environment.
- The test uses fictional sessions, the actual resolver and MCP handler, and a new uniquely named test table.
- Run `node --import tsx scripts/radar/decision-sync.mjs <synth-directory>` in the same isolated environment with the output directory from the Lambda runtime check for two independent signed-in browser contexts, simulated authentication and a local GraphQL adapter.
- See `scripts/radar/README.md`.
- Discard the directory afterwards.

## Browser checks

- The full House and Net worth browser checks use Chromium by default and WebKit with `BROWSER=webkit`.
- See `scripts/radar/README.md` for the demo commands.
- Run `scripts/radar/review.mjs` in Chromium and WebKit for phone Calendar, desktop event targets and Briefings.
- For Radar 08 (PR #109), see `.scratch/radar-redesign/evidence/08/README.md` for original, integrated and offline prototype comparisons, replay and device limits.
- Run `phone-targets.mjs` and `07-cost-days.mjs` alongside access and readability in both engines. See `scripts/radar/README.md` for commands, including `scripts/radar/08-*.mjs`.
- Radar 07 checks privacy, navigation and simulated AWS operations (`scripts/radar/07.mjs`). Replay Accounts and Fidelity on the fixed demo day (`scripts/radar/07-accounts.mjs`). See `.scratch/radar-redesign/evidence/07/README.md` for versions and capture.
- See `scripts/radar/README.md` for navigation.mjs, layout.mjs and capture.mjs, paired stills under `.superpowers/radar/`, the fixed day and WebKit.
- Today has its own layout, action, motion and paired checks in `scripts/radar/today*.mjs` (see `.scratch/radar-redesign/evidence/02/README.md`).

## Vitest coverage

- `npm test` runs Vitest. See `vitest.config.ts` for discovery. Tests sit beside the code.
- the iPhone and Web builds (each built for real: the iPhone build without a service worker, manifest, home-screen icons, or Refresh banner, with the live policy in its page, Capacitor's logging and notification handling off, and the native bridge and iPhone notifications switch; the Web build keeping them all, no policy in its page, no native code and no `iphone` anywhere, so every check for the iPhone build was folded away; the byte-for-byte comparison is by hand, docs/iphone/README.md),
- what is sent to Apple (title, body, relative tap address `appleUrl`, tag, badge, the 15-minute expiry, nothing it wasn't given; tags over 64 bytes shortened the same way every time; the provider token signed, dated, cached for 40 min and cleared on `key-refused`; `appleConfig` accepting multiline/escaped/flattened/base64 PEM and treating placeholders as unset; Apple's answers in plain words; all 10 notification kinds compared between Apple push and web push; redaction of keys/tokens/addresses from errors),
- Fake bridge tests in `src/native/` cover taps and `waitForBridge` (`notifications.test.ts`, `bridgeState.test.ts`) and registration (`applePush.test.ts`), including failed save rollback, lost registration, local cleanup and sign-out mid-operation.
- See `scripts/iphone/productionOutputs.test.ts` for live script parsing and `scripts/iphone/deployed.test.ts` for signed-build gates, including backend changes across the full range.
- `amplify/runtime/runtime.test.ts` covers Node.js 24 enforcement on synthetic stacks, including late and nested functions. Leave newer and non-Node runtimes alone. See `amplify/runtime/templates.test.ts` for build comparisons.

### Fidelity and Holdings

- `src/lib/fidelityFile.test.ts` uses made-up positions. Check cents, encoding, download date fallback, unusual footer placement and flagged accounts.
- `src/lib/fidelityUpload.test.ts` covers matching, Kind guesses, name collisions, one-to-one links and Large change boundaries. Skip Closed, unreadable, Property and Debt rows. Refresh names even on ignored and skipped links. Remember Ignore and respect hidden amounts.
- See `saveUpload` in `src/lib/fidelitySave.test.ts`. Rows start together, writes within a row run in order and stop on failure. Count only saved Balances. Unchecked rows retain links. Test older and same-day files too.
- `src/lib/fidelityLinks.test.ts` covers masked links and reimport after removal. Never show an ignored number. Stop ignoring must preserve other review choices.
- `src/lib/holdings.test.ts` covers the newest qualifying set per Account, visibility and removal warnings. A missing Balance, different recorder or amount invalidates the record. See `src/lib/netWorthRows.test.ts` for storage and `src/lib/fidelityUpload.test.ts` for same-day replacement.
- Keep the reserved “Fidelity file” agent name. Check `record_balance` cleanup even when deletion fails (`amplify/functions/mcp/server.test.ts`).

### More and global search

- `src/lib/moreHub.test.ts` checks tile fallbacks and `pushRowLabel`. See `src/lib/events.test.ts` for `syncRowLabel`. Never expose amounts on the Net worth tile.
- `src/lib/search.test.ts` covers ranking and deduplication (one per event series or Job). Offer Net worth only as a page.

### Net worth and agent permissions

- `src/lib/netWorth.test.ts` covers validation, one Balance per Account per day, Assets minus Debts, Kind changes and formatting.
- `src/lib/netWorthOutOfDate.test.ts` covers rhythm boundaries and monthly reminder tasks.
- `src/lib/netWorthChart.test.ts` covers period changes, closing days and History start. Carry earlier Balances forward, avoid jumps for backdated Accounts and handle today or future starts.
- `src/lib/netWorthSettings.test.ts` covers `saveNetWorthSettingsRow`, validation and empty charts. Distinguish default `2026-11-27` from cleared `null`.
- `src/lib/netWorthClosed.test.ts` covers zero value and refused Balances from closing day, level rollovers, exemption from stale counts, name reuse and clashes on reopening.
  - hiding amounts: dots for amounts, the change line, readout and gridlines, the remembered choice with blocked storage, the button's label;
  - a Balance on a Closed Account; the swing check at its 25% and $1,000 edges, against the next later Balance, confirm, and no check with none, against zero or for Brandon),
- the `record_balance` tool (the list with no amount anywhere in it, by id and by name, today by default, replaced, each refusal, no Account changes, the confirm path, its permission off by default),
- the `get_net_worth` tool (totals reconciling with its Accounts, month-end history agreeing with the chart's points and leaving out days before the first Balance or configured `startDate` while carrying forward earlier Balances, today as a month end, the `months` refusals, changing nothing, a recording-only key refused it and a reading-only key unable to record;
  - `holdings`: left out leaves the result unchanged and reads no Holdings, the newest counting set per open Account in order with nulls, records that no longer count and Closed Accounts left out, its refusals, no new permission, and no Fidelity account number in any `get_net_worth` or `record_balance` result)
- and opt-in key permissions (left out of a key made without a list and the script's default), a stored key missing its permissions or expiry refused,

### House, MCP, notes and orders

- House job status (boundaries, labels) and `get_house` `within_days`,
- the House screen's view (`houseView.test.ts`: the 14-day cutoff, later jobs and service history by month, vendor calls, job dates, booking and waiting labels, and Maintenance filter counts),
- MCP protocol and tools (incl. add_note, the research tools with follow-up questions and answers, and the order tools),
- notes (checks, order, labels, making a task, research state, queue and findings, follow-up questions: checks, queue, refusals and labels; the Notes screen's header line `notesSummary`, status buckets and chips `noteBucket`/`noteFilterChips`/`matchesNoteFilter`, the chip after adding a note `filterForNewNote`, card shapes `isDossierNote`/`layoutNotes`, `shortNoteDay` and `followUpCount`),
- orders (checks and status words, grouping, arrival wording and lateness, tracking links, duplicates),
- Home facts (checks, area spelling, duplicates, grouping, a Job's facts),
- Vendors (checks, phone and email shape, duplicate names, order, call and email links, the removal message),
- See `src/lib/maintenance.test.ts` and `src/lib/maintenanceMutation.test.ts` for waiting and both successor paths. Preserve waiting start. Follow-ups resurface even undated Jobs and trigger push. House Upcoming keeps them visible.
- `src/lib/booking.test.ts` covers booking rules. Booked excludes waiting, even via row actions, and stays on Today when due. Booking ends waiting, clearing keeps the date, postponing clears booking and removing a Vendor preserves booking.
- `src/lib/serviceDetails.test.ts` covers form rules. Complete in one write with the booked Vendor default. Preserve history after Vendor removal. Editing history must leave the open occurrence alone. Check Undo and clean successors.
- `amplify/functions/mcp/house.test.ts` covers `book_house` (To book with waiting in one write, app changes clear agent attribution), `house_action` (details only on completion), `record_house_service` (partial edits, null clears, completed entries even on archived Jobs) and `save_vendor`. Check older keys with `get_house` and Vendors in `get_home_profile`.
- See `src/lib/maintenanceMutation.test.ts` and `src/lib/maintenanceStore.test.ts` for usual Vendor inheritance with or without repeats, archived locks and removal. Clear only open occurrences, preserve concurrent changes and continue after a failed row.

### Notifications and sign-in

- In `amplify/functions/notify/`, see `deliver.test.ts` for mixed delivery. Either success counts. Missing kind means web. Forget only gone addresses. Missing Apple secrets skip only Apple devices and warn once per run. See `webPush.test.ts` for payload and 15-minute expiry.
- `amplify/functions/notify/plan.test.ts` covers badges, research, answers, booking and build alerts. Agent bookings fire once within the hour using the app day. Check production failures since last success and other branches’ latest failures once per job within 12 hours.
- notification targets (`targetIn`, incl. a House Job and the AWS page) and which Job a push opens (`maintenanceOpenTarget`),
- push registration (when Settings says on, failed turn-on, re-registering a dropped device),
- loading the sign-in screen after a deploy (switching to a newer version and reloading once, else the Try again message),

### Tasks, calendar, briefings and AWS

- repeating-task series (next occurrence, Undo incl. a quick Undo, dead `nextId`, the daily repair of a lost next occurrence, deleting an open occurrence, incl. before its link is recorded and during an outage),
- calendar sync (incl. Outlook .ics parsing and recurrences, birthdays and holidays),
- repeat rules, brief day/snooze/make-a-task, Today's day switcher, the calendar timeline layout,
- task grouping, labels, categories, search and the phone's quick filter chips, waiting tasks and follow-ups, due times and task reminders, pending changes and save-error wording,
- In `src/lib/`, see `briefingFeed.test.ts` for retry and message ordering. Recover missed messages on read, keep state on failure or unchanged data.
- See `briefings.test.ts` for `briefingCategoryTabs`, `featuredBriefing` and `heroLabels`. Exclude the hero from unread counts and All, include it in categories.
- See `briefingPreview.test.ts` for `briefingPreview` including 350 KB of unclosed tags and `briefingSync.test.ts` for offline reads and deletes.
- event mapping, link detection,
- See `amplify/functions/aws-monitor/` (`ec2.test.ts`, `amplify.test.ts`, `costs.test.ts`) for mapping and controls, `src/lib/amplifyApps.test.ts` for deploy display and `src/lib/aws.test.ts` for confirmations, charts, project reconciliation, legacy copies and forecast isolation.

## Checks and test configuration

- `npm run format:check` checks TypeScript, TSX, CSS and JavaScript in `src/`, `amplify/`, `scripts/`, `public/` and root config files.
  - Run `npm run format` to apply Prettier in place.
  - Settings live in `.prettierrc.json` and exclusions in `.prettierignore`.
- Oxlint checks correctness, suspicious code and performance in the app, backend, scripts and tests.
  - A warning fails `npm run lint` locally and in CI.
  - Keep a finding only with a named rule and a reason immediately above the flagged line, for example `// oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed restarts the subscription to recover list changes missed while disconnected`.
- `npx tsx scripts/check-docs.ts` reports the first line that takes `AGENTS.md` past 12,000 UTF-8 bytes and every Markdown line over 1,000 Unicode code points under `docs/reference/`. Line endings count toward the index size only.
- `scripts/doc-limits.test.ts` tests both boundaries on made-up text.
- See `deploy.md` for required pull request checks (`.github/workflows/ci.yml`) and `AGENTS.md` Deploy for the second test gate (`amplify.yml`).
- Ticket 05 checks for More, Settings, confirmations, saved copies, failures and both update banners are in `scripts/radar/more.mjs` and `scripts/radar/more-updates.mjs`.
- Run from a demo checkout as described in `.scratch/radar-redesign/evidence/05/README.md`.
- `npm run test:browser` checks hostile briefing markup and the real iframe under hosting CSP, including allowed interactivity/resources and blocked network/app access.
- Install Chromium using Playwright or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- Fixtures make no AWS calls.
- Follow `AGENTS.md` Conventions for test times (`vitest.config.ts`) and pure modules. Hooks need Vite through `backend.ts` and `import.meta.glob`.
- `rrule` is inlined in the test config because Node's ESM loader picks its CommonJS build.
