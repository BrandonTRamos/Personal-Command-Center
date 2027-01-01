# Testing

Pure rules have adjacent `*.test.ts` files. While editing use `npx vitest related --run <changed files>`.
For a screen change run the matching manual checks too. Bare `.mjs` names below run as `node scripts/radar/<name>.mjs` in Chromium. Use `BROWSER=webkit` for WebKit. See `scripts/radar/README.md` for setup and replay.

## Sharing the computer

- At most three agents changing code at once. Reading and planning are cheap.
- Use related tests and one browser (Chromium) while working. Run the full checks, browser checks, build and applicable WebKit checks once on the finished change. Repeat only after changing what they cover.
- When integrating several branches, run related tests after each merge and everything once after the last. Reviewers use results from the same commit.
- For a timeout compare `uptime` with `nproc`. If load exceeds the core count, wait and rerun that file alone. Keep the time limit.
- Stop only the servers and browsers you started, by process ID. A name can match another agent's process.

## Packages and worktrees

- Node 22.18+ can start the installer, guide reader and check runner before packages are present. Use `npm run packages` on Brandon's computer. For dependency changes follow `deploy.md` under Dependencies.
- A matching worktree supplies hard links to its installed files, otherwise the command runs `npm ci`. Caches and npm's install record are private to each checkout.
- Installing or deleting packages in one worktree leaves others alone. Never edit files inside `node_modules/` by hand because they can be shared.
- Missing or stale packages stop `npm run check` with exit code 2 and the install command.

## Check runner, CI and caches

- `npm run check` runs the non-browser PR checks. `npm run check lint tests` selects two plus prerequisites. `npm run check except tests` runs all the others.
- `scripts/check.ts` lists commands and prerequisites (`after`). Three run at a time and all finish even on failure. Any failure gives exit code 1.
- `scripts/check-runner.ts` prints a line per pass and any `Skipped: ` lines. Failures show the start and end of the output and the path to the complete log in `node_modules/.cache/checks/`. GitHub logs everything.
- `scripts/check-inputs.ts` compares file contents, Node and installed packages. Keep `reads` in `scripts/check.ts` complete for `runtimes`, `backend-types` and `app-types`. Unchanged checks can reuse a local pass. `FRESH=1 npm run check`, CI and a clean install bypass that reuse.
- On Brandon's Linux machine heavy runs take turns across checkouts, one per eight cores. After ten minutes a waiting run starts anyway. Its turn ends with its process, even if killed.
- `scripts/machine-turn.ts` covers both check commands and `withDemo` in `scripts/radar/demo.mjs`. Direct Vitest, selections marked `light`, build machines and macOS skip the wait.
- `.github/workflows/ci.yml` runs Code, Tests and Browser in parallel. All must pass for Checks. See `deploy.md` for CI and the second test gate in `amplify.yml`.

## Writing Vitest tests

- `npm test` uses `vitest.config.ts` (America/New_York). Keep at most five workers across a run. The check command uses half the cores up to that limit. The default timeout is 30 seconds.
- Under `src/`, `scripts/` and `amplify/`, Vitest discovers its standard test and spec names across TypeScript and JavaScript module formats, including TSX. Every test must run an assertion. Oxlint rejects focused or disabled tests and incomplete or unawaited assertions. Use a condition for a genuine external prerequisite such as the disposable local database.
- Prove each new test catches a fault by breaking the code it exercises. Protect the regressions listed in `.scratch/test-purge/good-tests.md` unless another test catches the same mistake.
- Test real rules. Avoid checking only a fake, repeating constants or checking that removed features are still gone. Before asserting absence, verify the surrounding element is present.
- Time limits should catch runaways, like the five seconds in `briefingPreview.test.ts`. Leave margin over normal timing.
- Hooks import `backend.ts`, which needs Vite's `import.meta.glob`. Keep logic in pure modules. Vitest inlines `rrule` because Node's ESM loader selects its CommonJS build.
- For Amplify sign-in use `speedUpSignIn` from `src/test/fastSignIn.ts` for faster password arithmetic with Node's BigInt.

See the [regression audit](../regression-audit.md) for the historical failures, their checks and the remaining gaps.

## Browser checks on pull requests

- Install Chromium once with `npx playwright install chromium`. `npm run check:browser` runs the checks in `scripts/check-browser.ts` on demo data. Use a name to narrow the run, e.g. `npm run check:browser tasks`.
- `today` runs `today.mjs short` at 390px in both themes and 1440px in Light. Check the first two phone tasks clear the tab bar.
- `tasks` runs `CURRENT=1 node scripts/radar/calendar-tasks.mjs 'Tasks$'` at 390 and 1216px, including Late, Today and Tomorrow clearance. `CURRENT=1` skips comparison with the old app.
- `shared-look` runs `shared-rules.mjs`. `briefing-security` runs `npm run test:browser`.
- `live-lists` runs `live-lists.mjs` with the signed-in data hooks, an advancing Playwright clock and `live-backend.mjs` standing in for the data client. It covers late Notes, resume, Briefings retry and missed messages, saved AWS state, Settings failure and recovery, MCP copy, failed Account creation, uncertain answers, Booked Jobs, nested Escape and midnight task entry.
- `calendar-reader` runs `review.mjs` on crowded calendars, compact desktop Tasks, keyboard focus and unread Briefings. `note-columns` runs `briefings-notes.mjs --columns` on header actions, card placement and keyboard order.
- `phone-targets` runs `phone-targets.mjs --short` at 375px, including first paint, scrolling, long sheets, touch targets, masking and chart labels. It simulates installed mode to check glass alignment after clearing a brief item, scrolling across two sections and changing safe areas. Verify actual rendering on WebKit and iPhone separately.
- `tab-gestures` runs `tab-glass.mjs --gestures` on pointer release, lost capture, touch cancellation, keyboard selection and Reduce Transparency. Omit the flag to include the pixel comparisons.
- `cost-days` runs `07-cost-days.mjs --narrow` on the zoomed phone. Omit the flag for the full manual width matrix.
- Failures include expectations and screenshots of open pages in `.superpowers/browser-failures/` via `scripts/browser-failure.mjs`. GitHub keeps the `browser-failures` artifact for three days.
- No automatic retries. A new required browser check must pass ten consecutive runs on GitHub's runner. Fix or remove flaky checks. Playwright's fixed clock logs exceptions thrown in timers without failing the demo check.

## App shell, layout and accessibility

- `shared-rules.mjs` uses `page-rules.mjs` on all phone and desktop pages, Settings and task details. Run WebKit manually. Check both themes, 375/390/900/1440px, normal and 25% larger text, no horizontal overflow or clipping.
- It checks headers and Back, safe areas (Chromium), one-line titles, 44px targets, text sizes and weights, spacing, case, 4.5:1 contrast, selection fills, switches, chips and row details.
- `tab-glass.mjs` checks refraction, scroll position, safe areas, drag release, cancellation, lost capture, taps and keyboard. Chromium also checks touch drags, touch cancellation and Reduce Transparency.
- `rail.mjs` checks 900–1440px widths and short windows, counts, dots, contrast and page fit. `phone-targets.mjs` covers Today, Tasks, Briefings and Back to More.
- For paired captures see `navigation.mjs`, `layout.mjs`, `capture.mjs` and `.superpowers/radar/`. See `.scratch/radar-redesign/evidence/08/README.md` for originals, integrated and offline prototype comparisons and device limits.

## More, Settings and search

- `more.mjs` and `more-updates.mjs` cover Settings, confirmations, saved copies, failures and both update banners. Demo setup in `.scratch/radar-redesign/evidence/05/README.md`.
- `railCounts.test.ts`, `moreHub.test.ts` and `events.test.ts` cover page counts, agreement with the rail, hidden amounts, `pushRowLabel` and `syncRowLabel`.
- `search.test.ts` covers ranking, one result per event series or Job and Net worth as a page only.

## Today, brief and Up next

- `today.mjs` checks phone and desktop (1000/1200/1440px) in both themes, visible tasks, headers, columns, swipe, add, day changes, Schedule, event details, overflow and touch targets. Motion and paired checks in `.scratch/radar-redesign/evidence/02/README.md`.
- `brief-look.mjs` checks the radar and progress, larger text, buttons, contrast, focus and long event names with and without Join at 320–1440px.
- `brief-fold.mjs` checks one open phone item, desktop expansion, keyboard, next item, Undo and the updates row including All clear and refolding on reopen. Use `openInBrief`, `openUpdates` and `checkOffBrief` from `demo.mjs` for folded items.
- `brief.test.ts`, `briefFold.test.ts`, `daySummary.test.ts`, `dayView.test.ts` and `daySchedule.test.ts` cover the brief day, actions, day switcher, tasks and events.

## Agent questions and decisions

- `decisions.mjs` checks both layouts and reload without the feed. `decision-expiry.mjs` covers the exact deadline, resume and All clear. `decision-snooze.mjs` checks overnight snoozing, wake time and the last option.
- MCP tests use a controlled clock and in-memory store. For persisted answers, dismissal and snoozing use only disposable DynamoDB Local on loopback, with a fresh directory and shared DB. Discard it afterwards.
- In that environment run `DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:18888 npx vitest run amplify/functions/decision/decision-write.test.ts`. Fictional sessions use the real resolver and MCP handler on a unique table.
- In the same isolation run `node --import tsx scripts/radar/decision-sync.mjs <synth-directory>` with the runtime check output. It uses two signed-in browser contexts with simulated auth and a local GraphQL adapter. See `scripts/radar/README.md`.

## Tasks, repeats and late work

- `tasks.test.ts`, `waiting.test.ts`, `taskTime.test.ts`, `taskFeed.test.ts`, `taskDraft.test.ts` and `reorder.test.ts` cover grouping, labels, categories, search, filters, follow-ups, reminders, loaded history, pending changes and ordering.
- `repeat.test.ts` and tests in `amplify/functions/task-repeat/` cover repeat dates, successors, fast and normal Undo, dead `nextId`, deletions before linking and daily repair during outages.
- `late.mjs` compares Today and Tasks, late counts, group names, Move to today and High and Late contrast. `task-reorder.mjs` checks phone dragging in both lists, unequal heights, first and last slots, group boundaries, swipes, filters and auto-scroll.
- `add-line.mjs` covers one-line entry, N and Added by. `task-details.mjs` checks rows, buttons, keyboard, panel versus sheet and no-hover desktop at 1000, 1200 and 1440px.

## Calendar and sync

- See `calendar-tasks.mjs` for the full comparison and `review.mjs` for both engines on phone Calendar, desktop event targets and Briefings.
- `week-daytime.mjs` checks both engines for week hours, bars, scroll timing, late arrivals, crowded all-day rows, task counts, switches, details and trip merging.
- Tests in `amplify/functions/calendar-sync/` cover Google birthdays, holidays and Outlook recurrence. See `events.test.ts`, `mergeEvents.test.ts`, `links.test.ts`, `timeline.test.ts` and `weekLayout.test.ts` for mapping, links and layout.

## Briefings, offline and sandbox security

- `npm run test:browser` runs hostile markup in the real iframe under the hosting CSP. It checks allowed interactions and resources, blocked network and app access, with no AWS calls. Install Chromium or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- `briefingFeed.test.ts` covers missing and reordered messages, retries and unchanged or failed reads. `briefingSync.test.ts` checks offline reads and deletes.
- `briefings.test.ts` covers the hero and category counts. `briefingPreview.test.ts` includes 350 KB of unclosed tags.

## Notes, research and orders

- `notes.test.ts` covers validation, order, task conversion, research state, follow-up queue, filters, Dossiers and labels. `noteColumns.test.ts` checks placement.
- `node scripts/radar/briefings-notes.mjs --columns` checks columns, Tab order and phone headers. `VERSION=current ORDERS=1 node scripts/radar/house-orders.mjs` isolates Orders.
- `orders.test.ts` checks validation, status, grouping, arrival wording, lateness, tracking and duplicates. See `amplify/functions/mcp/server.test.ts` for agent requests, research answers and order operations.

## House maintenance, Vendors and booking

- `VERSION=current MAINTENANCE=1 node scripts/radar/house-orders.mjs` runs the maintenance checks. For an existing demo server see Demo mode in `house.md`.
- `houseView.test.ts` and `maintenance.test.ts` cover status cutoffs, history, dates, labels, filtering, successor and waiting rules. Check due follow-ups in Today and pushes in `notify/plan.test.ts`.
- `homeFacts.test.ts`, `vendors.test.ts`, `booking.test.ts` and `serviceDetails.test.ts` cover validation, duplicate handling, contacts and defaults.
- `maintenanceStore.test.ts` covers waiting start, booked dates, clearing, postponement, completion in one write, history edits, both successor paths, Undo, archive locks and partial Vendor removal. See `maintenanceMutation.test.ts` for conditional writes.
- MCP tests in `amplify/functions/mcp/house.test.ts` and `server.test.ts` cover permissions, `within_days`, booking with waiting, attribution, service edits on archived Jobs, removal and old keys reading Vendors.

## Net worth, masking and agent permissions

- `07-accounts.mjs` replays the fixed day. See `net-worth.md` for other days and blocked storage.
- `netWorth.test.ts` checks validation, one Balance per day, Kind changes, totals, formatting and swings above 25% and $1,000, including the next later Balance and no-comparison, zero or user exemptions.
- `netWorthOutOfDate.test.ts`, `netWorthChart.test.ts`, `netWorthSettings.test.ts`, `netWorthClosed.test.ts` and `hideAmounts.test.ts` cover reminders, carry-forward, closing dates, naming, history defaults versus cleared values, masking and storage.
- `amplify/functions/mcp/server.test.ts` checks separate opt-ins, `record_balance` without revealing amounts and read-only `get_net_worth` totals, month ends, history limits, invalid months and optional Holdings. Neither returns Fidelity numbers.
- Default keys and the script omit opt-ins. `amplify/functions/mcp/access.test.ts` rejects missing permissions or expiry.

## Fidelity import, links and Holdings

- Use fictional positions only. `fidelityFile.test.ts` checks cents, encoding, dates, footers and flagged accounts.
- `fidelityUpload.test.ts` covers matching, Kind guesses, name conflicts, links, large changes, closed or excluded Accounts, ignored and skipped rows, masking, older imports and same-day replacement.
- `fidelitySave.test.ts` checks parallel rows, ordered writes within a row and counting only saved Balances. `fidelityLinks.test.ts` checks masked links, reimport and Stop ignoring.
- `holdings.test.ts` checks the newest qualifying set, invalidation and removal warnings. See `netWorthRows.test.ts` for storage and `server.test.ts` for the reserved source and failed Holdings cleanup.

## AWS controls and costs

- `aws-problems.mjs` checks problem cards, section states, targets, contrast and overflow. `07.mjs` checks privacy, navigation and simulated AWS operations. Use `07-cost-days.mjs` for small date targets. See `.scratch/radar-redesign/evidence/07/README.md`.
- In `amplify/functions/aws-monitor/`, see `inventory.test.ts`, `ec2.test.ts`, `amplify.test.ts` and `costs.test.ts`. `amplifyApps.test.ts`, `awsProblems.test.ts` and `aws.test.ts` check deploy presentation, agreement with More, confirmations, charts, project reconciliation, legacy copies and forecast isolation.

## Notifications, push and sign-in

- In `amplify/functions/notify/`, `plan.test.ts` covers badges, research, follow-ups, bookings within an hour and failures within 12 hours. `deliver.test.ts` checks mixed delivery, success on either platform, missing kind, dead addresses and missing Apple secrets.
- `webPush.test.ts`, `apple.test.ts` and `appleSender.test.ts` cover payloads, 15-minute expiry, shortened tags, 40-minute token reuse and eviction, key formats, placeholders, provider errors, parity and redaction.
- `openFromNotification.test.ts`, `pushRegistration.test.ts` and `signInLoad.test.ts` cover destinations, registration recovery and a single reload with Try again fallback. For iPhone taps, badge and cleanup see the native tests below.

## iPhone builds, native bridge and TestFlight

- `scripts/iphone/clientBuilds.test.ts` builds both clients, checking policy, bridge and service-worker separation. Manual byte comparison in `docs/iphone/README.md`.
- In `src/native/`, `notifications.test.ts`, `bridgeState.test.ts` and `applePush.test.ts` cover taps, waiting for the bridge, registration rollback, lost registration, cleanup and sign-out during an operation.
- In `scripts/iphone/`, `releaseInputs.test.ts` and `buildInfo.test.ts` check the 45-day renewal boundary, eligibility, Git ranges, missing baselines, renames, synced bundles and release identity. `productionOutputs.test.ts` and `deployed.test.ts` cover live script parsing and backend gates.
- `npm run check iphone-handoff` runs `scripts/iphone/receive_test.py` with synthetic GitHub artifacts. It rejects mismatched, cancelled and unsafe transfers and runs the post-archive comparison on a disposable application bundle. The macOS package and property-list commands are stand-ins.
- The same check starts the setup wizard in a temporary home with fake tools. The first membership question must work while a simulated browser stays open. The test declines that question and never enters signing setup.
- `scripts/release-workflows.test.ts` checks that a skipped push cannot cancel an active release and that both upload jobs require distribution for the same build. `testFlight.test.ts` runs the Xcode Cloud wait command on main and a pilot branch with synthetic Apple responses.
- `macRoute.test.ts`, `xcodeCloud.test.ts` and `testFlight.test.ts` check quota renewal, Apple dispatch, matching archives and internal availability.

## Backend runtimes and function types

- `amplify/runtime/runtime.test.ts` checks Node 24 on synthetic stacks including late and nested functions. Newer and non-Node runtimes stay unchanged. `amplify/runtime/templates.test.ts` compares templates.
- Run `npm run check backend-types` for the runtime prerequisite and type check together. See `deploy.md` for generated environment files and comparisons.

## Formatting, types and lint

- `npm run format:check` and `npm run format` use Prettier on TypeScript, TSX, CSS and JavaScript under `src/`, `amplify/`, `scripts/`, `public/` and root config files. See `.prettierrc.json` and `.prettierignore`.
- Formatting uses content hashes in `node_modules/.cache/prettier/`. Backend types use `node_modules/.tmp/`. `npm ci` removes both. Keep `tsc -b` non-incremental for app types so imported backend errors fail the build too.
- TypeScript includes the entire scripts folder through `tsconfig.node.json`. Only `scripts/lambda-runtimes-check.ts` belongs to the backend check instead, alongside the backend tests. Keep each new script in a checked project.
- Type checks require strict mode, reachable code, used labels, complete return paths, `override` and no unused locals or parameters. Use `return undefined` for an empty path and prefix required unused parameters with `_`.
- Oxlint warnings and unused suppressions fail locally and in CI. See `.oxlintrc.json` for accessibility exceptions, cycle detection and restricted imports. Neither shared rules nor backend code may import screens, components or the desktop layout. Backend code also excludes native imports.
- Suppress a finding only with its named rule and a reason on the previous line, e.g. `// oxlint-disable-next-line react/exhaustive-effect-dependencies -- resume reloads changes missed while disconnected`.

## Color and text tokens

- `scripts/check-colors.ts` and `scripts/check-text.ts` scan stylesheets and TSX components under `src/`. They skip `*.test.tsx`, plain TypeScript, icons, the manifest and `index.html`.
- Define shared hex colors as tokens in `src/index.css`. Keep component tokens on the component's rule with matching Dark values under `[data-theme='dark']`. Use the seven existing text sizes and three weights.
- For an exception give a reason on the same or preceding line in a real comment, `/* fixed color: reason */` or `/* fixed text: reason */`. See `scripts/color-tokens.ts`, `scripts/text-tokens.ts` and adjacent tests.

## Documentation checks and changelog

- `npm run check docs` runs `scripts/check-docs.ts`. Rules live in `scripts/doc-limits.ts`, `scripts/ref.ts` and `scripts/code-map.ts`. It checks each reference is listed in the index, exercises the index's simple lookup examples as data, and verifies unique diagram feature IDs and the paths in each feature's file list.
- `AGENTS.md` has a 12,000-byte UTF-8 limit including line endings. Each reference line has a 1,000-character limit excluding line endings. Errors identify the first excess index line and every long reference line.
- Backticked file and folder paths in the index and reference docs must exist. Root paths match in full, short ones by suffix. Quotes, brackets, line ranges and heading anchors are ignored. Wildcards, placeholders and entries in `GENERATED` are exempt.
- Changes beyond Markdown, `docs/` or `.scratch/` need a changed `CHANGELOG.md`. The check includes uncommitted files and compares with the merge base with `origin/main` or local main. Without a base it reports a skip. Follow `AGENTS.md` for the narrower deployment skip rule.

## Reference lookup and search

- `node scripts/ref.ts` lists areas without installed packages. Pass an area for its outline or `area:word` for each matching level-two heading, including nested material and the common introduction. A number selects the section containing that line.
- `node scripts/ref.ts --find <symbol>` searches the text literally, ignoring case, and prints reusable selectors. Combine areas and selectors in one command. Overlapping sections appear once. An unknown area or section exits nonzero. Over 32 search hits, choose an area from the counts and append its name after the search text.
- Put rules needed by every reader before the first `##`. Use descriptive `##` headings for independent topics. Keep related details and caveats together. The reader uses the files on disk, with no generated index.
- Keep `.rgignore` and `.graphifyignore` aligned for archives, plans, mockups, changelogs and diagram copies. `rg` also skips the lockfile. Name paths to search them, e.g. `rg -n 'id:' docs/architecture-features.js`. Reference docs, `GLOSSARY.md` and `docs/adr/` stay searchable.

## Code navigation and file outlines

- `node scripts/map.ts` lists feature IDs. After `npm run packages`, the reader uses the installed TypeScript parser and the current worktree. It needs no service, index build or credentials.
- Pass feature words to locate an entry in `docs/architecture-features.js`. Multiple matches give IDs to narrow the query. One match gives the feature's main files and adjacent tests. References use the same selectors as `scripts/ref.ts`.
- Pass a repo-relative source path to see feature IDs, top-level declaration ranges, local dependencies and direct importers, including type imports, re-exports and lazy imports. Check both layouts and any backend consumers before editing shared rules.
- Pass `--find "text"` for a case-sensitive symbol or UI label. Named top-level declarations, test suites, Amplify models, MCP schemas and dispatch cases have ranges. Other hits are literal line matches, including comments. Verify in source. After 32 results or eight line numbers per file, counts mark omissions. Narrow by path prefix or run `rg -n -F -- "text" path`.
- The map reads source, styles, selected data and scripts from the tracked and untracked worktree outside docs and tickets. It skips Git-ignored outputs. `scripts/code-map.ts` holds the lookup rules. `scripts/map.ts` reads Git and files. Neither executes the diagram or app.

## Graphify hooks

- `scripts/setup-graphify.sh` installs shared hooks to refresh each worktree after checkout, commit, merge and a whole rebase. Restoring files and branching at the same commit with a graph skip the refresh.
- Rerun setup after changing a hook. It replaces only known versions and stops on local edits. `scripts/setup-graphify.test.ts` uses a throwaway repo with a stand-in for Graphify.
- Install ripgrep on the machine. Setup warns when it is missing because `graphify callers` uses it for a text cross-check.
