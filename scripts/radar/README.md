# Radar demo checks

Run from the repository root with the locked dependencies (`npm ci` under Node 22 and npm 10) and Playwright Chromium and WebKit installed. Use a demo checkout without `amplify_outputs.json` for evidence. No AWS credentials, account, service worker, live URL or pre-running server are needed.

```sh
node scripts/radar/navigation.mjs
node scripts/radar/layout.mjs
BROWSER=webkit node scripts/radar/navigation.mjs
BROWSER=webkit RADAR_OUTPUT=.superpowers/radar-webkit node scripts/radar/layout.mjs
node scripts/radar/capture.mjs
node scripts/radar/capture.mjs Calendar Tasks Briefings More Notes House Orders 'Net worth' AWS Settings 'Calendar sync'
```

- `demo.mjs` starts a temporary loopback Vite server with `VITE_DEMO=1`. The baseline is a tracked-source archive of `74bda09ead5e430d46e2800f68386d88691553af` using the installed dependencies. Current uses the working directory. Each page gets a fresh context with no saved preferences, a fixed Date of Friday, December 11, 2026 at 09:41 Eastern, America/New_York, en-US, local Manrope, device scale 1, and System appearance following the requested scheme. Timers and CSS animations still advance. HTTP requests outside that server fail the run. Close pages after use.
- Both app versions use their stock fictional records from `src/data/mock*.ts`. The phone starts with Answer ready, four ordinary brief items and a Standup in progress. Current also shows an inspection question. The all-clear replay omits the question. House has not imported its checklist. Search for `Calendar` and `zzzzzz` to reproduce the result and empty states. For new scenarios, replay the same actions on both versions and document any additional setup.
- `capture.mjs` writes PNGs to `.superpowers/radar` or `RADAR_OUTPUT`, named by screen, width, appearance and source. Defaults are Today, Search and Empty. Each pair uses 390 × 844 or 1216 × 844, Light and Dark, with reduced motion. The third source is the offline prototype, variant C, at native scale with preview controls, device frame and simulated system chrome excluded. Its fictional records differ from the app's. Use it for appearance only. Desktop has direct destinations in place of More. Compare Settings and calendar sync where they live in each client. The script captures initial states, so check that any delayed data has appeared before using a shot as evidence.
- `navigation.mjs` replays actions on both versions and checks the current design. `layout.mjs` exercises scrolling, the breakpoint and reachability, then samples the rail mark at roughly 1.3 second intervals and checks the effect of changing Reduce Motion. The frames are visual evidence, not an exact speed measurement.

The full House and Net worth checks also honor `BROWSER=webkit`. Without it they run in Chromium. Both use fictional records. `ORDERS=1` checks Orders alone.

```sh
BROWSER=webkit VERSION=current MAINTENANCE=1 node scripts/radar/house-orders.mjs
BROWSER=webkit VERSION=current ORDERS=1 node scripts/radar/house-orders.mjs
BROWSER=webkit node scripts/radar/07-accounts.mjs
```

The late check compares the late counts on Today and Tasks, the late wording, Move to today and the High label's contrast at 390, 1000 and 1440px in Light and Dark.

```sh
node scripts/radar/late.mjs
BROWSER=webkit node scripts/radar/late.mjs
```

The shared rules check covers the look of all ten phone pages and nine desktop pages in Light and Dark: text sizes, contrast, what's chosen, one switch, one filter chip, plain row details, and sideways scrolling at 375, 390, 900 and 1440px, also with larger text, which must not be cut off either. On the phone it also covers the header: where the title starts (with a 59px safe area too, in Chromium), the title on one line, and 44px buttons and Back. Its rules are in `page-rules.mjs`.

```sh
node scripts/radar/shared-rules.mjs
BROWSER=webkit node scripts/radar/shared-rules.mjs
```

The rail check covers names and counts at 1200 and 1440px, icons and dots at 900, 1000 and 1199px, a short window, and every page fitting beside the rail, in Light and Dark. Screenshots go to `.superpowers/rail`.

```sh
node scripts/radar/rail.mjs
BROWSER=webkit node scripts/radar/rail.mjs
```

The Today check covers the phone at 390px and desktop at 1000, 1200 and 1440px: order and columns, the first two tasks in view on the phone and the first on desktop, the day switch, Schedule and target sizes. Screenshots go to `.superpowers/today` or `RADAR_OUTPUT`.

```sh
node scripts/radar/today.mjs
BROWSER=webkit node scripts/radar/today.mjs
```

The agent question check covers phone and desktop, including scrolled confirmations, short link targets and unavailable recovery storage. It also simulates a synced delivery question and a reload without the feed. It writes local screenshots under `.superpowers/decisions/`. The expiry check uses two fictional questions to verify counts at the exact deadline and All clear after resuming.

```sh
node scripts/radar/decisions.mjs
BROWSER=webkit node scripts/radar/decisions.mjs
node scripts/radar/decision-expiry.mjs
BROWSER=webkit node scripts/radar/decision-expiry.mjs
node scripts/radar/brief-fold.mjs
BROWSER=webkit node scripts/radar/brief-fold.mjs
```

`brief-fold.mjs` checks the phone's one open brief item and the folded updates row on both layouts, and writes screenshots to `.superpowers/brief-fold` or `RADAR_OUTPUT`.

`brief-look.mjs` checks how the brief and Up next look: the radar clear of the words at every width and with larger text, contacts and progress in the part that shows, one filled action, contrast, focus rings, and long names in Up next. Screenshots go to `.superpowers/brief-look` or `RADAR_OUTPUT`.

```sh
node scripts/radar/brief-look.mjs
BROWSER=webkit node scripts/radar/brief-look.mjs
```

### Two signed-in sessions

Run `npx tsx scripts/lambda-runtimes-check.ts` locally and keep the generated directory for the synthesized GraphQL schema and model metadata. Use a disposable network namespace with only loopback, DynamoDB Local on port 18888 with `-sharedDb`, telemetry disabled and a fresh disk directory. Use fictional credentials and no Amplify outputs. Make the Playwright browsers available inside the namespace.

```sh
export DYNAMODB_TEST_ENDPOINT=http://127.0.0.1:18888
node_modules/.bin/vitest run amplify/functions/decision/decision-write.test.ts
node --import tsx scripts/radar/decision-sync.mjs "$SYNTH_DIRECTORY"
```

Set `SYNTH_DIRECTORY` to the directory printed by the runtime check. The script starts two independent Playwright contexts. A local adapter accepts only their two fictional tokens, executes operations against the synthesized schema, and uses the real response handler and MCP key authentication. Test tables hold only fictional data. Discard the database after the checks. The script simulates connectivity because a loopback-only browser can report itself offline. It exercises refreshes without subscription events, competing answers, dismissal, snooze, lost responses, independent recovery of two outstanding checks across reload, an unrelated answer while both checks remain unresolved, and local cleanup. Live AppSync, Cognito and physical devices are outside this check.

## Integrated verification

[Ticket 08](../../.scratch/radar-redesign/evidence/08/README.md) records the original failures, the integrated recheck, paired captures and the full workflow matrix. Each of these four checks should pass on the corrected integration.

```sh
for engine in chromium webkit; do
  for check in 08-access 08-readability phone-targets 07-cost-days; do
    BROWSER="$engine" node "scripts/radar/$check.mjs"
  done
done
```

- `08-access` compares the original and current app, including the lower-edge Move to Today tap, News and the category strip. Original News reports 43 px for comparison.
- `08-readability` samples contrast and checks each destination for overflow at default size, 115% CSS zoom and 125% text. Chromium also simulates 59 px top and 48 px bottom insets.
- `task-reorder.mjs` (`node scripts/radar/task-reorder.mjs` and `BROWSER=webkit node scripts/radar/task-reorder.mjs`) checks phone touch drag-to-reorder on Today's task card and the Tasks tab in Light and Dark, covering upward/downward moves, first/last slots, unequal row heights, group boundaries, swipe gestures, filter guards and auto-scroll.
- `aws-problems` (`node scripts/radar/aws-problems.mjs` and `BROWSER=webkit node scripts/radar/aws-problems.mjs`) checks the AWS problem card, how the sections start and close, and its targets, contrast and overflow in Light and Dark. Screenshots go to `.superpowers/aws-problems`.
- `add-line.mjs` (`node scripts/radar/add-line.mjs` and `BROWSER=webkit node scripts/radar/add-line.mjs`) checks desktop Tasks' one-line add at 900, 1000 and 1440 px in Light and Dark: highlights and their alignment, turning parts back into words, More options, N, the Added by menu and what each tab says when it hides everything, target sizes and overflow.
- `task-details.mjs` (`node scripts/radar/task-details.mjs` and `BROWSER=webkit node scripts/radar/task-details.mjs`) checks desktop Tasks' quiet rows, row buttons on hover, keyboard focus and screens without hover, Move to today, and selecting, editing, saving, completing, deleting and closing a task in the panel (1440 px) or sheet (1000 px), plus a save that fails and is sent again.
- `phone-targets` checks the whole 44 × 44 px square on Today's late count, Tasks and Schedule switch and day switch, Move to Today, the first overdue task, all five categories and Back to More. It taps the first task and Back near their top edge and scrolls enlarged categories to both ends.
- `07-cost-days` checks every available bar and its date control when the bar is narrower than 44 px. It tests selection, readouts, disabled days, keyboard focus, zoom and overflow. See [07's month-end setup](../../.scratch/radar-redesign/evidence/07/README.md#aws-daily-cost-targets) for all 31 dates.
- Run `node scripts/radar/briefings-notes.mjs` without arguments for the 12-edition density check and screenshots. Use `--replay --notes --layout` for behaviour and last-row access, and `--columns` for desktop note cards (height, gaps, Tab order) and Search before + on phone headers. `08-pulses.mjs` measures visible contact growth relative to the rendered beam. `08-states.mjs` delays a fictional article, fails it and restores it on reopen, with paired captures of loading, failure, validation and all-clear states.

## Adding an independent replay

Use a separate script per ticket. The optional `before(page)` callback runs before navigation, for example to seed a saved appearance. Pass `path: '?note=n5'` for a deep link or `motion: true` for a live sweep. For the reference, pass `prototype: 'Briefings'` and scope actions and screenshots to the returned `surface`, which excludes the surrounding preview.

```js
import { withDemo } from './demo.mjs'

for (const version of ['baseline', 'current']) {
  await withDemo(version, async open => {
    const { page, surface } = await open({ width: 390, theme: 'dark' })
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /^Briefings/ }).click()
    await page.getByRole('heading', { name: 'Briefings' }).waitFor()
    await surface.screenshot({ path: '.superpowers/' + version + '-briefings.png' })
    await page.close()
  })
}
```

## Pull request regressions

The [testing guide](../../docs/reference/testing.md#browser-checks-on-pull-requests) lists the required scenarios. Run one or more by name, for example `npm run check:browser live-lists phone-targets`. The phone and cost scripts also support the complete manual runs above.

`live-lists.mjs` replaces the sign-in wrapper and the data client only in its Playwright contexts. Keep the inputs fictional. Change rows at the simulated service boundary and assert their effect through the rendered app. Use the browser clock for timers, a specific event for connectivity changes, and an observed result before checking that a side effect did not happen.

## Desktop week

`node scripts/radar/week-daytime.mjs` (and with `BROWSER=webkit`) opens the week at 1440 × 900 and 1000 × 844 in Light and Dark. It checks that every Standup is in view, the bars never overlap, and only a new week or its first events move the hours. A second fixture adds an early flight, a trip from last week and four more all-day events after opening. Screenshots go to `.superpowers/radar/week` or `RADAR_OUTPUT`.

## PR 109 review

Run the [review checks](./review.mjs) in a demo checkout. The default runs all scenarios. Pass `phone`, `week`, `reader`, `unread` or `compactDesktop` as the first argument to repeat just one.

```sh
for engine in chromium webkit; do
  BROWSER="$engine" RADAR_OUTPUT=".superpowers/radar/review-$engine" node scripts/radar/review.mjs
done
```

- Phone Calendar adds seven fictional all-day events alongside the demo birthday. It taps Standup before and after opening every all-day event at 375 × 667, 375 × 568 with 125% CSS zoom, and 375 × 430.
- Desktop Calendar enables touch in the local browser context at 900, 1216 and 1440 px. It checks that the camping trip is one bar above Saturday's market, samples the full central 44 × 44 square of each and taps near a corner to verify selection and details.
- Desktop Briefings checks Enter on X Trends, Enter on the newest Evening Edition, visible focus, the next Tab and pointer selection. Another fixture makes the fourth edition unread, switches categories, then checks that filtering leaves the reader alone and opening that edition lowers the unread count.
- `extractDemo` in [demo.mjs](./demo.mjs) extracts the same allowlist into caller-owned temporary folders. The ordinary replay serves the working tree directly for current. [more-updates.mjs](./more-updates.mjs) extracts both versions separately so its two local releases and fake native bridge stay isolated.
