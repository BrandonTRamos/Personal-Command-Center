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
- `BROWSER=chromium node scripts/radar/review.mjs` and the same command with `BROWSER=webkit` check the crowded phone Calendar, desktop event targets, Briefings focus and older unread editions.
- See `.scratch/radar-redesign/evidence/08/README.md` for PR #109.
- Radar 08 compares the integrated app with the original app and the offline prototype.
- See `.scratch/radar-redesign/evidence/08/README.md` for the replay matrix, recheck and device limits.
- The standalone `scripts/radar/08-*.mjs` scripts check hit areas, reflow, contrast, motion and delayed or failed article loads.
- Run `phone-targets.mjs` and `07-cost-days.mjs` alongside the access and readability checks in both engines (commands in `scripts/radar/README.md`).
- Radar 07 uses `node scripts/radar/07.mjs` for Net worth privacy, navigation, and simulated AWS operations.
- `node scripts/radar/07-cost-days.mjs` checks cost chart tap areas, date selection, keyboard access and zoom.
- `node scripts/radar/07-accounts.mjs` replays the Account and Fidelity browser checks on the fixed demo day.
- See `.scratch/radar-redesign/evidence/07/README.md` for both versions and the capture command.
- Radar checks: `node scripts/radar/navigation.mjs` compares the baseline and current demo.
- `node scripts/radar/layout.mjs` checks responsive navigation and the mark.
- `node scripts/radar/capture.mjs` saves paired stills under `.superpowers/radar/`.
- See `scripts/radar/README.md` for the fixed day, WebKit and other screens.
- Today has its own layout, action, motion and paired checks in `scripts/radar/today*.mjs` (see `.scratch/radar-redesign/evidence/02/README.md`).

## Vitest coverage

- `npm test` runs Vitest (`vitest.config.ts`) over `src/**/*.test.ts`, `amplify/**/*.test.ts` and `scripts/**/*.test.ts`, next to the code they test:
- the iPhone and Web builds (each built for real: the iPhone build without a service worker, manifest, home-screen icons, or Refresh banner, with the live policy in its page, Capacitor's logging and notification handling off, and the native bridge and iPhone notifications switch; the Web build keeping them all, no policy in its page, no native code and no `iphone` anywhere, so every check for the iPhone build was folded away; the byte-for-byte comparison is by hand, docs/iphone/README.md),
- what is sent to Apple (title, body, relative tap address `appleUrl`, tag, badge, the 15-minute expiry, nothing it wasn't given; tags over 64 bytes shortened the same way every time; the provider token signed, dated, cached for 40 min and cleared on `key-refused`; `appleConfig` accepting multiline/escaped/flattened/base64 PEM and treating placeholders as unset; Apple's answers in plain words; all 10 notification kinds compared between Apple push and web push; redaction of keys/tokens/addresses from errors),
- the native bridge's notifications over its fake (`notifications.test.ts`, `bridgeState.test.ts`, `applePush.test.ts`: taps, `waitForBridge`, permission mapping, turning on, permission refused, failed save undone, server unreachable, lost registration restored, turning off and back on, local-only cleanup, sign-out partway),
- reading production's configuration from the live site's scripts,
- the deploy check before a signed iPhone build (the marker file, the backend unchanged across the range, the page and a rebuilt page matching),
- the backend's Node.js version rule (on a made-up stack: older Node.js raised, Node.js 24, newer and Python left alone, raw, nested and later-made functions covered, nothing but the runtime changed) and the runtimes check's rules (listing a build's functions, those on an older Node.js, the differences between two builds),

### Fidelity and Holdings

- Fidelity's positions file (reading the made-up file: totals in cents, cash rows, no symbol, signs and `--`, a byte order mark, Windows line ends, columns in any order, pending activity, the day from the download line or the file name, no blank line after the table, the download line above it, refusals and flagged accounts),
  - planning an upload (a linked Account moved to Property or Debt skipped, Fidelity's name refreshed on ignored and skipped links, linked, name-matched and New account rows, the Kind guess, a new Account's name and Kind, its name clashing with an open Account or another new row, Ignore remembered and left out of later uploads, a second upload needing no setup, what's offered, one Account per Fidelity account, a deleted Account's link, Closed and unreadable rows skipped, Not in this file, the change and its marks at the Large change edges, hidden amounts,
  - the writes in order, an unchecked row keeping its link, saving them (`saveUpload`: the order, every row started at once, a failed Account, link or Holdings skipping the rest of its row, only saved Balances counted, the saved message), a renamed account, an older file and a second file for the same day;
  - an Account's link (open, Closed, none, never an ignored number) and its masked label, the removal wording, the next upload after a link is removed, Stop ignoring keeping the review's other choices),
- Fidelity link rows, Holdings (whether a record counts: no Balance, another recorder, a different amount; the Account sheet's list: newest counting day, order, shares, gains, updated since, hidden amounts; which changes remove them and the warnings; the newest set per Account; reading and saving records; each upload row's record and a second file replacing it; `record_balance` deleting a file Balance's record even when that delete fails),
- the reserved "Fidelity file" agent name,

### More and global search

- the phone's More hub (each tile's line and badge, fallbacks with nothing saved, the AWS card's tone, no dollar sign or Balance on the Net worth tile), the More utility card's wording (push state, `pushRowLabel`; calendar sync, `syncRowLabel`),
- global search (matching, ranking, sections, one result per event series and house job, Net worth offered as a page only),

### Net worth and agent permissions

- Net worth (Account checks and duplicate names, amount parsing and its refusals, one Balance per Account per day, the Balance on a day, Assets minus Debts, groups, subtotals and Kind shares, the updated line, the Kind-change warning, money formatting;
  - update rhythms, Out of date at each rhythm's boundary, the needs-updating count and row wording, the monthly reminder offer and its task;
  - over time: chart points per period incl. no jump for a late Account with a backdated Balance and clamping to a configured History start date (carrying forward earlier Balances, period switching, all Balances after start date, today/future start date degrading cleanly, closing days),
  - Net worth settings (`netWorthSettings.test.ts`: default `2026-11-27`, cleared `null`, validation, `saveNetWorthSettingsRow`, labels and empty-chart messages), the change line and its missing percentage, gridlines and point placement, the readout; the Balance history and correcting an entry;
  - Closed Accounts: counting as nothing from the closing day and not before, a level rollover, Balances on or after the closing day refused, never Out of date, names reused, reopening refused on a clash, the closing-date checks, the Closed list and the delete wording;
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
- waiting on in House (who and follow-up day on a Job's open occurrence, kept start, back to open, refused when archived or Booked or for a bad date, Booked ending it, the next occurrence starting open in both successor branches, off Today and Tasks until the follow-up day incl. a Job with no due date, still in House Upcoming, the follow-up push),
- booking (To book on DIY and Pro Jobs, Booked with or without To book, past dates and missing times refused, waiting ended, who last changed it, Clear keeping the date, archived refused, Postpone and a new date in the job sheet clearing it, completion ending it with the booked-Vendor default and a clean next occurrence in both successor branches, Vendor removal keeping the state, `postpone_house` reporting it, a Booked Job's row not offered Waiting and the row's wait action refusing it while it stays on Today),
- Service details (cost, notes and name rules, the form, completing with them in one write, the who-did-it default, editing later on any completed entry without touching the open occurrence, refusals, kept after the Vendor is removed, not carried on, Undo),
- the booking agent tool (`book_house` To book with waiting on in one write, Booked, clear, the agent recorded and cleared by an app change, refusals; `booking` and `waiting` on `get_house` for an older key),
- the Service details agent tools (`house_action` complete with details and with the default, a Vendor id or a name, refused with other actions and for an unknown Vendor; `record_house_service` changing only given fields, clearing with null, on last-done entries and archived Jobs, refusing an open occurrence or unknown id; `service` on `get_house` history entries),
- a Job's usual Vendor (saved, carried to the next occurrence with and without a repeat rule, set by job or occurrence id, locked while archived, the Jobs using a Vendor, and removing a Vendor clearing it from open occurrences only, keeping a concurrent edit and going past a failed row),
- the Vendor agent tools (`save_vendor` add, edit, clear a field, remove clearing its Jobs, setting and clearing the usual Vendor of listed Jobs, refusals incl. unknown or archived Jobs and duplicates; Vendors in `get_home_profile`; the usual Vendor in `get_house` for an older key),

### Notifications and sign-in

- notification delivery (both web and Apple device kinds: each device gets its own kind and badge, sent when either kind delivered, one kind failing leaves the other delivered, a gone web or Apple address forgotten, unconfigured Apple secrets skip iPhone-app devices only reported once per run, iPhone-app devices alone still get notifications, `PushDevice` rows without `kind` (as the Web app saves them) read as web, another failure or a throwing sender kept, no devices; the web push payload and 15-minute expiry)
- and notification planning (incl. research and answer pushes, and the booked push: an agent's booking once within the hour with its wording and the app's day, rebooking, Brandon's own, To book, cleared and old bookings, the switch; failed builds: production failures since the last success, other branches' latest, the 12-hour window, once per job, the switch) and badge counts,
- notification targets (`targetIn`, incl. a House Job and the AWS page) and which Job a push opens (`maintenanceOpenTarget`),
- push registration (when Settings says on, failed turn-on, re-registering a dropped device),
- loading the sign-in screen after a deploy (switching to a newer version and reloading once, else the Try again message),

### Tasks, calendar, briefings and AWS

- repeating-task series (next occurrence, Undo incl. a quick Undo, dead `nextId`, the daily repair of a lost next occurrence, deleting an open occurrence, incl. before its link is recorded and during an outage),
- calendar sync (incl. Outlook .ics parsing and recurrences, birthdays and holidays),
- repeat rules, brief day/snooze/make-a-task, Today's day switcher, the calendar timeline layout,
- task grouping, labels, categories, search and the phone's quick filter chips, waiting tasks and follow-ups, due times and task reminders, pending changes and save-error wording,
- briefings (incl. keeping the list current (`briefingFeed.test.ts`: a lost live message picked up by the next read, a failed read keeping the list, messages heard during and just before a read, an older message, an out-of-order read, the retry delays; an unchanged list keeping the state),
  - category tabs, the phone's pills (`briefingCategoryTabs`: All without the hero, categories with it, unread counts leaving it out), the hero (`featuredBriefing`, `heroLabels`),
  - previews (`briefingPreview`: deck, read time, entities, the title-heading skip, unclosed heads, links and spans kept apart, templates, attributes holding ">", and 350 KB of unclosed tags read quickly), and reads (one or all at once) and deletes kept or undone offline),
- event mapping, link detection,
- the AWS page (instance mapping and diffs, control tag and Elastic IP, control checks and errors, last action and confirmations, Amplify app mapping, production branch, deploy states, timing and sorting, cost days and forecast, periods, service breakdown, chart bars, costs by project: tag parsing, reconciliation, labels, per-project views, legacy rows and saved copies, forecast isolation).

## Checks and test configuration

- `npm run format:check` checks TypeScript, TSX, CSS and JavaScript in `src/`, `amplify/`, `scripts/`, `public/` and root config files.
  - Run `npm run format` to apply Prettier in place.
  - Settings live in `.prettierrc.json` and exclusions in `.prettierignore`.
- Oxlint checks correctness, suspicious code and performance in the app, backend, scripts and tests.
  - A warning fails `npm run lint` locally and in CI.
  - Keep a finding only with a named rule and a reason immediately above the flagged line, for example `// oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed restarts the subscription to recover list changes missed while disconnected`.
- Run `npx tsx scripts/check-docs.ts` to check documentation limits before merging.
  - Keep `AGENTS.md` within 12,000 UTF-8 bytes, including line endings.
  - The check reports the first line that exceeds the file budget.
  - Keep each Markdown line under `docs/reference/` within 1,000 Unicode code points, excluding line endings.
  - The check reports every oversized reference line.
- `scripts/doc-limits.test.ts` tests both boundaries on made-up text.
- Every pull request checks formatting and documentation limits and runs lint, `npm test`, both type checks and the functions' runtimes check (`.github/workflows/ci.yml`, required to merge; see `deploy.md`).
- Amplify runs `npm test` again before `ampx pipeline-deploy` (`amplify.yml`), so a failing test stops the whole deploy.
- Ticket 05 checks for More, Settings, confirmations, saved copies, failures and both update banners are in `scripts/radar/more.mjs` and `scripts/radar/more-updates.mjs`.
- Run from a demo checkout as described in `.scratch/radar-redesign/evidence/05/README.md`.
- `npm run test:browser` checks hostile briefing markup and the real iframe under hosting CSP, including allowed interactivity/resources and blocked network/app access.
- Install Chromium using Playwright or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- Fixtures make no AWS calls.
- Tests run in America/New_York (set in `vitest.config.ts`); write times for that zone.
- Only pure modules are tested; keep logic out of hooks and components so it stays testable (hooks import `backend.ts`, which needs Vite's `import.meta.glob`).
- `rrule` is inlined in the test config because Node's ESM loader picks its CommonJS build.
