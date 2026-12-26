# Testing

## Agent questions

- `node scripts/radar/decisions.mjs` and `BROWSER=webkit node scripts/radar/decisions.mjs` check both Today layouts in demo mode, including a saved question after a reload without the feed.
- `node scripts/radar/decision-expiry.mjs` (also with `BROWSER=webkit`) checks exact expiry, resume and All clear.
- `node scripts/radar/brief-fold.mjs` (also with `BROWSER=webkit`) checks the phone's one open brief item: rows, keyboard, what opens next, Undo and widths, with every item open on desktop.
  It also checks the folded updates row on both layouts: counts, opening, each action, All clear with updates left, and folding again when Today reopens.
- `openInBrief`, `openUpdates` and `checkOffBrief` in `scripts/radar/demo.mjs` open a folded phone item or the updates row before a check uses it.
- MCP request tests use an in-memory store and a controlled clock.
- `node scripts/radar/decision-snooze.mjs` (also with `BROWSER=webkit`) checks overnight snoozing, the exact wake time and the last available option.
- Persisted answer, dismissal and snooze tests require disposable DynamoDB Local on loopback only, a fresh disk directory and shared DB.
- `DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:18888 npx vitest run amplify/functions/decision/decision-write.test.ts` runs in that environment.
- Fictional sessions exercise the real resolver and MCP handler on a unique test table.
- `node --import tsx scripts/radar/decision-sync.mjs <synth-directory>` uses the runtime check output in the same isolated environment.
  It tests two independent signed-in browser contexts with simulated authentication and a local GraphQL adapter.
- See `scripts/radar/README.md`.
- Discard the directory afterwards.

## Browser checks

### On every pull request

- `npm run check:browser` runs the browser checks a pull request must pass, in Chromium on demo and made-up data. The `Browser` job runs the same command.
  - `today`: `node scripts/radar/today.mjs short`, the phone layout at 390px, its first two tasks in Light and Dark, and the desktop layout at 1440px in Light.
  - `tasks`: `CURRENT=1 node scripts/radar/calendar-tasks.mjs 'Tasks$'`, using the Tasks screens at 390px and 1216px, including that Late, Today and Tomorrow clear the phone's tab bar. `CURRENT=1` skips the comparison with the old app.
  - `shared-look`: `node scripts/radar/shared-rules.mjs`, the look every page shares, on every page in Light and Dark, on the phone and desktop (details below).
  - `briefing-security`: `npm run test:browser`.
- `npm run check:browser tasks` runs only that one. It needs Chromium once: `npx playwright install chromium`.
- `scripts/check-browser.ts` lists them, and they run and print as `npm run check` does (`scripts/check-runner.ts`).
- A failure says what was expected and saves a screenshot of each open page in `.superpowers/browser-failures/` (`scripts/browser-failure.mjs`). On GitHub, download `browser-failures` from the run's page within 3 days.
- There is no automatic retry. Before adding a check, make sure it passes 10 times in a row on GitHub's runner. Fix one that fails now and then, or take it out.
- An error thrown inside a timer doesn't fail a demo check: Playwright's fixed clock catches it and only logs it.

### Run by hand

- `node scripts/radar/tab-glass.mjs` (also with `BROWSER=webkit`) compares rendered stripes with refraction on and off at both edges and the centre. It moves the bar by changing the bottom safe area, then checks where the current-time line lands as Calendar scrolls through both edges and the centre. It checks drag release, vertical cancellation, loss of pointer capture, touch taps and keyboard activation in Light and Dark. Chromium also checks touch drags, touch cancellation and Reduce Transparency.

Everything below stays manual: the full Today and Calendar checks, WebKit, and every other script. Run the ones for the screens you change.

- House and Net worth checks default to Chromium and use WebKit with `BROWSER=webkit`.
- `scripts/radar/README.md` lists demo commands.
- `scripts/radar/review.mjs` checks both engines for phone Calendar, desktop event targets and Briefings.
- `scripts/radar/week-daytime.mjs` checks both engines for the desktop week: opening hours, bars, when it scrolls, late-arriving events, a crowded all-day row, tasks due each day, calendar switches, event details and merging a trip.
- For Radar 08 (PR #109), see `.scratch/radar-redesign/evidence/08/README.md` for original, integrated and offline prototype comparisons, replay and device limits.
- `phone-targets.mjs` (Today's header and day row, Tasks, Briefings and Back to More) and `07-cost-days.mjs` run alongside access and readability in both engines.
  See `scripts/radar/README.md` for commands, including `scripts/radar/08-*.mjs`.
- Radar 07 checks privacy, navigation and simulated AWS operations (`scripts/radar/07.mjs`).
  The fixed-day demo replays Accounts and Fidelity (`scripts/radar/07-accounts.mjs`).
  See `.scratch/radar-redesign/evidence/07/README.md` for versions and capture.
- See `scripts/radar/README.md` for navigation.mjs, layout.mjs and capture.mjs, paired stills under `.superpowers/radar/`, the fixed day and WebKit.
- `node scripts/radar/today.mjs` (and with `BROWSER=webkit`) checks both Today layouts, including that the phone's first two tasks clear the tab bar in Light and Dark, its header line, day switch, swipe, + and Up next.
  Desktop Today is checked at 1000, 1200 and 1440px in Light and Dark: columns, the first task in view, header, Schedule's list, event details, one day switch for both cards, 44px targets and overflow.
- `node scripts/radar/brief-look.mjs` (and with `BROWSER=webkit`) checks the look of Your brief and Up next in under a minute: the radar clear of the words from 320 to 1440px and with larger text, contacts and progress in the part that shows, one filled action, equal answers, 44px buttons, contrast and focus rings in Light and Dark, and names too long for Up next, with and without Join.
- `node scripts/radar/aws-problems.mjs` (also with `BROWSER=webkit`) checks the AWS problem card with none, one and several problems, how the sections start and close, 44px targets, contrast and overflow.
- Today has its own layout, action, motion and paired checks in `scripts/radar/today*.mjs` (see `.scratch/radar-redesign/evidence/02/README.md`).
- `node scripts/radar/late.mjs` (and with `BROWSER=webkit`) checks that Today and Tasks agree on what's late, the late wording, group names above their cards with only Late in red, Move to today and the contrast of High and Late, on phone and desktop in Light and Dark.
- `node scripts/radar/shared-rules.mjs` (and with `BROWSER=webkit`) checks the look every page shares, on all ten phone pages and nine desktop pages, in about 30 seconds. Pull requests run it in Chromium, so run WebKit by hand.
  On the phone that includes where each title starts, with and without a safe area (Chromium only), one-line titles, and 44px header buttons and Back.
  - It checks text sizes, weights, letter spacing and capitals, 4.5:1 contrast in Light and Dark, and one fill that isn't green for chosen views, chips and days.
  - Every switch looks the same, and so does every filter chip, each at least 44px to press. Row details are 14px words on one baseline without pills. Settings and a task's details are checked too.
  - Nothing may scroll sideways at 375, 390, 900 and 1440px, also with text 25% larger. No letter may be cut off by its box with larger text.
  - The rules are in `scripts/radar/page-rules.mjs` and work on any page or open sheet.
- `node scripts/radar/rail.mjs` (and with `BROWSER=webkit`) checks the desktop rail from 900 to 1440px in Light and Dark: names, counts and dots, their contrast, a short window, and every page fitting beside it.
- `node scripts/radar/task-reorder.mjs` (and with `BROWSER=webkit`) checks phone touch drag-to-reorder on Today's task card and the Tasks tab in Light and Dark, covering upward/downward moves, first/last slots, unequal row heights, group boundaries, swipe gestures, filter guards and auto-scroll.
- `node scripts/radar/add-line.mjs` (and with `BROWSER=webkit`) checks the one-line add, N and the Added by menu on desktop Tasks.
- `node scripts/radar/task-details.mjs` (and with `BROWSER=webkit`) checks desktop Tasks' rows, row buttons, Move to today and the details beside the list or as a sheet, by mouse and keyboard, at 1000 and 1440px in Light and Dark, plus a 1200px screen without hover.

## iPhone release checks

- `scripts/iphone/releaseInputs.test.ts` uses temporary Git history and app files to check release eligibility, missing baselines, renames and the synced bundle comparison. `scripts/iphone/buildInfo.test.ts` checks that a comparison reuses the last release's deployed commit without changing a signed build.

- `npm run check iphone-handoff` runs `scripts/iphone/receive_test.py` with Python 3 and synthetic GitHub artifacts. It checks the signed release marker and rejects mismatched, canceled and unsafe transfers.
- Vitest checks quota renewal, Apple dispatch, matching archives and internal availability in `scripts/iphone/macRoute.test.ts`, `scripts/iphone/xcodeCloud.test.ts` and `scripts/iphone/testFlight.test.ts`.

## Vitest coverage

- `npm test` runs Vitest.
  See `vitest.config.ts` for discovery.
- `.scratch/test-purge/good-tests.md` lists the tests that caught a mistake or guard a fixed bug. Don't cut one without showing that another test catches the same mistake.
- Before keeping or adding a test, make sure it can fail: break the code it covers and see it fail. Don't test only a fake (`src/test/`), repeat a table of constants, or check that a removed feature is still gone.
- A check that something is absent passes for ever once its selector is renamed. First check that the thing around it is there.
- Never assert a time limit near the usual time. A limit is for a runaway, such as the 5 seconds in `briefingPreview.test.ts`.
- Tests that sign in through Amplify call `speedUpSignIn` (`src/test/fastSignIn.ts`), which does its password arithmetic with Node's BigInt. Without it each sign-in takes most of a second.
  Tests sit beside code.
- Tests build both clients.
  The iPhone build includes the live policy, native bridge and iPhone notifications switch with Capacitor logging and notification handling off.
  Only Web keeps the service worker, manifest, home-screen icons and Refresh banner.
  Web omits the inline policy, native code and all `iphone` references.
  The byte comparison remains manual (`docs/iphone/README.md`).
- Apple tests check title, body, relative `appleUrl`, tag, badge, 15-minute expiry and no extra data.
  Tags over 64 bytes shorten consistently.
  Tests cover provider token signing, date, 40-minute caching and eviction on `key-refused`.
  `appleConfig` accepts multiline, escaped, flattened and base64 PEM and ignores placeholders.
  Tests cover readable Apple responses, parity across all 10 push kinds and error redaction for keys, tokens and addresses.
- Fake bridge tests in `src/native/` cover taps and `waitForBridge` (`notifications.test.ts`, `bridgeState.test.ts`) and registration (`applePush.test.ts`), including failed save rollback, lost registration, local cleanup and sign-out mid-operation.
- See `scripts/iphone/productionOutputs.test.ts` for live script parsing and `scripts/iphone/deployed.test.ts` for signed-build gates, including backend changes across the full range.
- `amplify/runtime/runtime.test.ts` covers Node.js 24 enforcement on synthetic stacks, including late and nested functions.
  Newer and non-Node runtimes stay unchanged.
  See `amplify/runtime/templates.test.ts` for build comparisons.

### Fidelity and Holdings

- `src/lib/fidelityFile.test.ts` uses made-up positions.
  It checks cents, encoding, date fallback, unusual footers and flagged accounts.
- `src/lib/fidelityUpload.test.ts` covers matching, Kind guesses, name collisions, one-to-one links and Large change boundaries.
  Tests cover unreadable rows and linked Accounts closed by the import day.
  The Kind change test moves a linked Account to Property.
  `planUpload` also skips links moved to Debt because neither Kind is in `LINKABLE_KINDS`.
  Tests cover name refresh on ignored and skipped links, remembered Ignore choices and hidden amounts.
  They also cover unchecked links and older and same-day imports.
- `src/lib/fidelitySave.test.ts` checks that `saveUpload` starts rows together.
  Writes within a row run in order and stop on failure.
  Only saved Balances count.
- `src/lib/fidelityLinks.test.ts` covers masked links and reimport after removal.
  Ignored numbers stay hidden.
  Stop ignoring preserves other choices.
- `src/lib/holdings.test.ts` covers the newest qualifying set per Account, visibility and removal warnings.
  A missing Balance, different recorder or amount invalidates the record.
  See `src/lib/netWorthRows.test.ts` for storage and `src/lib/fidelityUpload.test.ts` for same-day replacement.
- MCP tests cover the reserved “Fidelity file” name and `record_balance` cleanup despite deletion failure (`amplify/functions/mcp/server.test.ts`).

### More and global search

- `src/lib/railCounts.test.ts` checks the desktop rail's counts against the pages' own rules.
- `src/lib/moreHub.test.ts` checks what each row on More says, that Notes, Orders and AWS agree with the rail, and `pushRowLabel`.
  See `src/lib/events.test.ts` for `syncRowLabel`.
  The Net worth row hides amounts.
- `src/lib/search.test.ts` covers ranking and deduplication (one per event series or Job).
  Net worth appears only as a page.

### Net worth and agent permissions

- `src/lib/netWorth.test.ts` covers validation, one Balance per Account per day, Assets minus Debts, Kind changes and formatting.
- `src/lib/netWorthOutOfDate.test.ts` covers rhythm boundaries and monthly reminder tasks.
- `src/lib/netWorthChart.test.ts` covers period changes, closing days and History start.
  Cases include carry-forward, backdating without jumps and starts today or later.
- `src/lib/netWorthSettings.test.ts` covers `saveNetWorthSettingsRow`, validation and empty charts.
  Tests distinguish default `2026-11-27` from cleared `null`.
- `src/lib/netWorthClosed.test.ts` covers zero value and refused Balances from closing day, level rollovers, exemption from stale counts, name reuse and clashes on reopening.
- `src/lib/hideAmounts.test.ts` checks dots, change text, readout, gridlines, button labels and remembered choice with blocked storage.
- `src/lib/netWorth.test.ts` checks swings at 25% and $1,000, fallback to the next later Balance and confirmation.
  The check is skipped without a comparison, against zero or for Brandon.
- `amplify/functions/mcp/server.test.ts` covers both tools and their separate, opt-in permissions.
  - `record_balance` lists no amounts, accepts ID or name, defaults to today and leaves Accounts unchanged.
    Tests cover replacement, confirmation and refusals including Closed Accounts.
  - `get_net_worth` changes nothing.
    Tests reconcile totals with Accounts and month ends (including today) with chart points.
    Earlier Balances carry forward.
    History excludes days before the first Balance or configured `startDate`.
    Invalid `months` values are refused.
  - Omitting `holdings` preserves the result and reads no Holdings.
    Tests cover refusals, order, nulls and newest qualifying sets for open Accounts only.
    No extra permission is needed.
    Neither tool returns Fidelity account numbers.
- Tests verify that default keys and the script omit opt-in permissions.
  See `amplify/functions/mcp/access.test.ts` for refusal of stored keys missing permissions or expiry.

### House, MCP, notes and orders

- House tests cover Job status boundaries and labels and `get_house` filtering by `within_days`.
- `houseView.test.ts` covers the 14-day cutoff, later Jobs and history by month, Vendor calls, dates, booking and waiting labels and Maintenance filter counts.
- MCP tests cover protocol, `add_note`, research including follow-up questions and answers, and orders.
- Notes tests cover validation, order, labels, task creation, research state, queue and findings.
  Follow-up cases cover validation, queue, refusals and labels.
  View tests cover `notesSummary`, `noteBucket`, `noteFilterChips`, `matchesNoteFilter` and `filterForNewNote`.
  Card tests cover `isDossierNote`, `layoutNotes`, `shortNoteDay` and `followUpCount`.
  `src/lib/noteColumns.test.ts` covers where desktop cards go.
  `node scripts/radar/briefings-notes.mjs --columns` checks the columns, Tab order and the phone headers' Search and + in a browser.
- Order tests cover validation, status words, grouping, arrival wording, lateness, tracking links and duplicates.
- Home facts tests cover validation, area spelling, duplicates, grouping and Job facts.
- Vendor tests cover phone and email validation, duplicate names, order, contact links and removal wording.
- `src/lib/maintenance.test.ts` checks successors and waiting.
  Waiting Jobs stay in House Maintenance under their due date, leave Tasks’ Upcoming and return to Today on follow-up even without a due date.
  See `amplify/functions/notify/plan.test.ts` for follow-up push.
- `src/lib/booking.test.ts` checks row eligibility and Booker defaults.
  See `src/lib/serviceDetails.test.ts` for form rules.
- `src/lib/maintenanceStore.test.ts` checks that edits preserve the waiting start.
  It also covers both successor paths and Undo.
  - Booked ends waiting, blocks row waiting and stays on Today when due.
    Clear keeps the date.
    Postpone clears booking.
    Removing a Vendor preserves booking state and service history.
  - Completion saves in one write with the booked Vendor default.
    Editing history leaves the open occurrence alone.
    Successors start without booking, waiting or Service details.
  - Tests cover usual Vendor inheritance with and without repeats, archive locks and removal.
    Removal clears only open occurrences, preserves concurrent changes and continues after a failed row.
    See `src/lib/maintenanceMutation.test.ts` for conditional writes.
- `amplify/functions/mcp/house.test.ts` covers `book_house` (To book with waiting in one write, app changes clear agent attribution), `house_action` (details only on completion) and `record_house_service` (partial edits, null clears, completed entries even on archived Jobs).
- `amplify/functions/mcp/server.test.ts` covers `save_vendor`, booking clearance in `postpone_house` and older keys reading Vendors in `get_home_profile` and usual Vendors in `get_house`.

### Notifications and sign-in

- In `amplify/functions/notify/`, see `deliver.test.ts` for mixed delivery.
  Either success counts.
  Missing kind means web.
  Only gone addresses are forgotten.
  Missing Apple secrets skip only Apple devices and warn once per run.
  See `webPush.test.ts` for payload and 15-minute expiry.
- `amplify/functions/notify/plan.test.ts` covers badges, research, answers, booking and build alerts.
  Agent bookings fire once within the hour using the app day.
  Tests cover production failures since last success and other branches’ latest failures once per job within 12 hours.
- Tests cover `targetIn` for House and AWS and Job selection by `maintenanceOpenTarget`.
- Registration tests cover Settings status, failed activation and dropped devices registering again.
- Sign-in tests cover a single reload after a deploy to a newer version and the Try again fallback.

### Tasks, calendar, briefings and AWS

- Series tests cover successors, quick and normal Undo, dead `nextId` and daily repair.
  They cover open occurrence deletion before linking and during outages.
- Calendar tests cover Outlook .ics parsing and recurrence, birthdays, holidays and timeline layout.
- Tests cover repeat rules, brief day, snoozing, task creation and Today’s day switcher.
- Task tests cover grouping, labels, categories, search, phone filters, waiting, follow-ups, due times, reminders, pending changes and save errors.
- In `src/lib/`, see `briefingFeed.test.ts` for retry and message ordering.
  Reads recover missed messages and keep state on failure or unchanged data.
- See `briefings.test.ts` for `briefingCategoryTabs`, `featuredBriefing` and `heroLabels`.
  The hero appears in categories but is excluded from unread counts and All.
- See `briefingPreview.test.ts` for `briefingPreview` including 350 KB of unclosed tags and `briefingSync.test.ts` for offline reads and deletes.
- Tests cover event mapping and link detection.
- See `amplify/functions/aws-monitor/` (`ec2.test.ts`, `amplify.test.ts`, `costs.test.ts`) for mapping and controls, `src/lib/amplifyApps.test.ts` for deploy display, `src/lib/awsProblems.test.ts` for the problem list, its wording and its agreement with More, and `src/lib/aws.test.ts` for confirmations, charts, project reconciliation, legacy copies and forecast isolation.

## Sharing the computer

Several agents work on Brandon's computer at once, in several repos. On December 21, 2026 their tests, builds and browsers together brought its load to 145 on 22 cores. Tests with a time limit failed in every session and were run again, which added to the load.

- While working, run `npx vitest related --run <changed files>`: seconds, against a minute or more for every test. Use one browser, Chromium.
- Run the whole `npm run check`, `npm run check:browser`, the build and WebKit once, on the finished change. Run them again only after changing something they cover.
- An agent that merges several finished branches runs the related tests after each merge, and everything once after the last.
- A reviewer reads the results of a run on the same commit instead of running it again.
- Have at most three agents changing code at once. Reading and planning cost little, so more of those are fine.
- When a test fails on its time limit, look at `uptime`. With a load above the number of cores (`nproc`), wait and run that file alone. Don't raise the limit, and don't run everything again.
- Stop the dev servers and browsers you started, by process ID. Never stop one by name: it may be another agent's.

## Checks and test configuration

- `npm run check` runs every check a pull request must pass except the browser checks (`npm run check:browser`, above). On GitHub the `Tests` job runs the tests and the `Code` job the rest.
  - `scripts/check.ts` lists the checks: adding one is one line there. `after` names a check that must finish first.
  - `npm run check lint tests` runs only those, plus any they need, and `npm run check except tests` all the others.
  - The tests use half the cores there, up to 5, and a test may take 30 seconds (`vitest.config.ts`), so a busy machine doesn't fail them.
  - `npm test` alone also starts at most 5 workers, so several agents can test at once. Don't raise it on Brandon's computer: more workers finish a run a little sooner, but make timing tests fail in every session.
  - It runs three at a time, and all of them even when one fails. It exits with 1 if any failed.
  - A pass prints one line, plus any line of its output that starts with `Skipped: `. A failure prints its name, the start and end of its output, and the path of its full log in `node_modules/.cache/checks/`.
  - `runtimes`, `backend-types` and `app-types` are skipped when nothing they read has changed since they passed in this checkout, and say so.
    `reads` in `scripts/check.ts` lists what each reads. `scripts/check-inputs.ts` compares the contents, Node.js and the installed packages.
    `FRESH=1 npm run check` skips nothing, and neither does GitHub. `npm ci` clears what they remember.
    When one of these checks starts reading a new kind of file, add it to `reads`: a missing one hides a failure until GitHub's run.
  - On Brandon's computer heavy runs take turns across all checkouts: one for every 8 cores, so two at a time. A run that has to wait says so, starts by itself, and after 10 minutes runs anyway.
    `npm run check`, `npm run check:browser` and every script that uses `withDemo` (`scripts/radar/demo.mjs`) take a turn. Naming only checks marked `light` in `scripts/check.ts` doesn't, nor does `npx vitest`.
    `scripts/machine-turn.ts` holds the rules. A turn ends with its process, even one that was killed. Build machines and macOS don't wait.
  - On GitHub it prints all the output of every check in the job's log.
  - When the installed packages don't match the lockfile it stops, exits with 2 and names the install command. It installs nothing.
  - Node runs the script itself, without packages, so it needs Node.js 22.18 or newer.
  - `scripts/check-runner.ts` holds how checks run and what they print, tested in `scripts/check-runner.test.ts` with made-up checks.
- `npm run packages` installs the packages in a worktree. Use it instead of `npm ci` on Brandon's computer.
  - When another worktree has exactly the packages in `package-lock.json`, it shares that one's files by hard links, in seconds and with almost no disk. Otherwise it runs `npm ci`.
  - Each worktree keeps its own tool caches (the dot folders in `node_modules/`) and npm's own record of what is installed.
  - Installing or deleting packages in one worktree leaves the others alone. Editing a file inside `node_modules/` by hand changes it in all of them, so don't.
- `format` and `backend-types` keep what they learned in `node_modules/.cache/prettier/` and `node_modules/.tmp/`, so a later run rechecks only what a change can affect.
  - Prettier compares file contents, not dates. `npm ci` deletes both, and GitHub starts without them.
  - Don't set `incremental` for `tsc -b` (`app-types`): it then looks only at files under `src/`, and passes with a type error in an `amplify/` file they import.
- `npm run format:check` checks TypeScript, TSX, CSS and JavaScript in `src/`, `amplify/`, `scripts/`, `public/` and root config files.
  - `npm run format` applies Prettier in place.
  - Settings live in `.prettierrc.json` and exclusions in `.prettierignore`.
- The type checks (app, build scripts and backend) also refuse a function that returns a value on only some paths, a missing `override`, and unused locals and parameters.
  - Where a path has nothing to return, write `return undefined`; a parameter that must stay unused starts with `_`.
- Oxlint checks correctness, suspicious code and performance in the app, backend, scripts and tests.
  - Its accessibility rules (`jsx-a11y`) are on, except preferring a tag over a role and no autofocus. `.oxlintrc.json` gives each reason.
  - A warning fails `npm run lint` locally and in CI.
  - Keep a finding only with a named rule and a reason immediately above the flagged line, for example `// oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed restarts the subscription to recover list changes missed while disconnected`.
  - Circular imports fail (`import/no-cycle`).
  - `src/lib` can't import screens, components or the desktop layout.
    It may import `src/native`, as push and the badge do.
  - Nothing in `amplify/` can import screens, components, the desktop layout or native code.
    Both directions are `no-restricted-imports` entries in `.oxlintrc.json`, with the fix in the message.
- `npx tsx scripts/check-docs.ts` checks the documentation rules before merging. Each message says how to fix the problem.
  - `AGENTS.md` must fit within 12,000 UTF-8 bytes, including line endings.
  - The check reports the first line that exceeds the file budget.
  - Each Markdown line under `docs/reference/` must fit within 1,000 Unicode code points, excluding line endings.
  - The check reports every oversized reference line.
  - A file or folder named in backticks in `AGENTS.md` or a reference doc must be in the repo.
    A path from a top folder must match whole. A shorter one, such as `notify/plan.ts`, must be the end of some file's path.
    Quotes and brackets around a path are ignored, and so is a line, a range of lines or a heading after it (`:12`, `:10-20`, `#top`).
    Paths with a wildcard or a placeholder are skipped. So are the generated files listed in `GENERATED` in `scripts/doc-limits.ts`.
  - A branch that differs from its merge base with `main` by more than notes (Markdown, `docs/` and `.scratch/`) must also change `CHANGELOG.md`.
    Work not committed yet counts. The base is `origin/main`, or the local `main` when there is no `origin/main`.
    With no merge base the rule is skipped, and `npm run check` prints a line that says so.
- `scripts/doc-limits.ts` holds the rules and `scripts/check-docs.ts` reads the files and git for them. `scripts/doc-limits.test.ts` tests the rules on made-up text and file lists.
- `scripts/check-colors.ts` refuses a fixed hex color in a stylesheet or component under `src/`, unless it defines a color token (`--name: #…`).
  - Tokens for the whole app go in `src/index.css`; one component's tokens go on its own rule, with its Dark values on the matching `[data-theme='dark']` rule.
  - Icons, the web manifest and the launch screen (`index.html`) are exempt: only `.css` and `.tsx` files are read. Colors in `.ts` files aren't checked.
  - Keep an exception with a reason on the same line or the line above: `/* fixed color: reason */`.
  - TypeScript finds the comments in a component, so strings, patterns and page text that look like comments hide nothing.
  - The rule is `scripts/color-tokens.ts`, tested on made-up text in `scripts/color-tokens.test.ts`.
- `scripts/check-text.ts` refuses a text size or weight in a stylesheet or component under `src/` that isn't one of the seven `--size-…` or three `--weight-…` tokens, and a new token of either kind.
  - Keep an exception with a reason on the same line or the line above: `/* fixed text: reason */`. Only the launch and sign-in screens have one.
  - The rule is `scripts/text-tokens.ts`, tested on made-up text in `scripts/text-tokens.test.ts`.
- Two ignore files keep specs (`.scratch/`, `docs/superpowers/`), `docs/mockups/` and old changelog months (`docs/changelog/`) out of what agents read by default. Change them together.
  - `.rgignore` is for `rg` searches and also skips the lockfile.
  - `.graphifyignore` is for the code graph. Reference docs, `GLOSSARY.md` and `docs/adr/` stay in.
- `scripts/setup-graphify.sh` installs git hooks that refresh the code graph once for each commit, merge, branch switch and whole rebase. Restoring a file or starting a branch on the same commit refreshes nothing.
  - After the hook in it changes, run the script again. It replaces the hook it installed before, and stops at one someone changed. `scripts/setup-graphify.test.ts` tests it in a throwaway repo with a stand-in for Graphify.
- `rg` (ripgrep) is installed on the machine, not by npm. `scripts/setup-graphify.sh` reports when it is missing, because `graphify callers` needs it for its text cross-check.
- See `.github/workflows/ci.yml` for pull request checks and `AGENTS.md` for merge requirements and the second test gate (`amplify.yml`).
- Ticket 05 checks for More, Settings, confirmations, saved copies, failures and both update banners are in `scripts/radar/more.mjs` and `scripts/radar/more-updates.mjs`.
- Demo setup appears in `.scratch/radar-redesign/evidence/05/README.md`.
- `npm run test:browser` checks hostile briefing markup and the real iframe under hosting CSP, including allowed interactivity/resources and blocked network/app access.
- Install Chromium using Playwright or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- Fixtures make no AWS calls.
- Follow `AGENTS.md` Conventions for test times (`vitest.config.ts`) and pure modules.
  Hooks need Vite through `backend.ts` and `import.meta.glob`.
- `rrule` is inlined in the test config because Node's ESM loader picks its CommonJS build.
