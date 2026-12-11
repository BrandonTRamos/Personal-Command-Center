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
- Both app versions use their stock fictional records from `src/data/mock*.ts`. Keep those inputs identical for behaviour replay. The phone starts with Answer ready, four brief items and a Standup in progress. House has not imported its checklist. Search for `Calendar` and `zzzzzz` to reproduce the result and empty states. For new scenarios, replay the same actions on both versions and document any additional setup.
- `capture.mjs` writes PNGs to `.superpowers/radar` or `RADAR_OUTPUT`, named by screen, width, appearance and source. Defaults are Today, Search and Empty. Each pair uses 390 × 844 or 1216 × 844, Light and Dark, with reduced motion. The third source is the offline prototype, variant C, at native scale with preview controls, device frame and simulated system chrome excluded. Its fictional records differ from the app's. Use it for appearance only. Desktop has direct destinations in place of More. Compare Settings and calendar sync where they live in each client. The script captures initial states, so check that any delayed data has appeared before using a shot as evidence.
- `navigation.mjs` replays actions on both versions and checks the current design. `layout.mjs` exercises scrolling, the breakpoint and reachability, then samples the rail mark at roughly 1.3 second intervals and checks the effect of changing Reduce Motion. The frames are visual evidence, not an exact speed measurement.

## Integrated verification

See [ticket 08's results and commands](../../.scratch/radar-redesign/evidence/08/README.md) for the full demo, update and failure matrix. Run `08-access.mjs` and `08-readability.mjs` separately to check tap targets and overflow. Run `node scripts/radar/phone-targets.mjs` with each browser to check the full 44 × 44 px area on Move to Today, the first overdue task, all five Briefings categories and Back to More. It also exercises sideways scrolling with enlarged category labels and applies simulated safe areas in Chromium. The scripts report the original app for comparison where appropriate. `08-pulses.mjs` measures visible contact growth relative to the rendered beam. `08-states.mjs` delays a fictional article, fails it and restores it on reopen, with paired captures of loading, failure, validation and all-clear states.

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
