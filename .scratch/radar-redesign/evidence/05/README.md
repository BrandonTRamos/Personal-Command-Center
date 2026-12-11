# More, Settings and calendar sync

Compare the middle and right columns for appearance. The left column shows the original app at `74bda09`. All app captures use the [same local demo records and clock](../../../../scripts/radar/README.md) in Chromium with reduced motion. The middle column is the [approved Radar prototype](../../../../docs/mockups/radar/index.html), which has different fictional records and a simulated safe area. Open the PNGs at full size.

## Reproduce

Use a demo checkout without `amplify_outputs.json`, Node 22.24.0, npm 10 and local Playwright browsers. From the repository root, run each command separately.

```sh
node scripts/radar/more.mjs
BROWSER=webkit node scripts/radar/more.mjs
RADAR_OUTPUT=.scratch/radar-redesign/evidence/05 node scripts/radar/more.mjs
node scripts/radar/more-updates.mjs
```

The first two commands replay the workflows. Setting `RADAR_OUTPUT` runs the capture pass alone. The final command checks both versions with local production Web builds, the iPhone banner on the fake bridge, and the isolated [saved-copy and failure scenarios](../../../../scripts/radar/more-states.mjs). It needs neither a signed app nor a deployed backend. The [ticket](../../issues/05-more-settings-sync-and-dialogs.md) records results and limits.

## More

Both phone apps open More from Today. Wait for the Orders count before capturing. On desktop the rail links directly to each destination.

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline More 390 light](./more-390-light-baseline.png) | ![prototype More 390 light](./more-390-light-prototype.png) | ![current More 390 light](./more-390-light-current.png) |
| 390 × 844 Dark | ![baseline More 390 dark](./more-390-dark-baseline.png) | ![prototype More 390 dark](./more-390-dark-prototype.png) | ![current More 390 dark](./more-390-dark-current.png) |

## Settings

Open Notifications & Settings from More or Settings from the desktop rail. The app keeps the existing sheet and its real controls. The prototype uses a separate page.

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline Settings 390 light](./settings-390-light-baseline.png) | ![prototype Settings 390 light](./settings-390-light-prototype.png) | ![current Settings 390 light](./settings-390-light-current.png) |
| 390 × 844 Dark | ![baseline Settings 390 dark](./settings-390-dark-baseline.png) | ![prototype Settings 390 dark](./settings-390-dark-prototype.png) | ![current Settings 390 dark](./settings-390-dark-current.png) |
| 1216 × 844 Light | ![baseline Settings 1216 light](./settings-1216-light-baseline.png) | ![prototype Settings 1216 light](./settings-1216-light-prototype.png) | ![current Settings 1216 light](./settings-1216-light-current.png) |
| 1216 × 844 Dark | ![baseline Settings 1216 dark](./settings-1216-dark-baseline.png) | ![prototype Settings 1216 dark](./settings-1216-dark-prototype.png) | ![current Settings 1216 dark](./settings-1216-dark-current.png) |

## Calendar sync

Tap Calendar sync in More or click the rail refresh icon and leave the pointer there. Both app versions show the in-progress state. The prototype has a separate page with a sample timestamp and a preview button.

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline Calendar sync 390 light](./calendar-sync-390-light-baseline.png) | ![prototype Calendar sync 390 light](./calendar-sync-390-light-prototype.png) | ![current Calendar sync 390 light](./calendar-sync-390-light-current.png) |
| 390 × 844 Dark | ![baseline Calendar sync 390 dark](./calendar-sync-390-dark-baseline.png) | ![prototype Calendar sync 390 dark](./calendar-sync-390-dark-prototype.png) | ![current Calendar sync 390 dark](./calendar-sync-390-dark-current.png) |
| 1216 × 844 Light | ![baseline Calendar sync 1216 light](./calendar-sync-1216-light-baseline.png) | ![prototype Calendar sync 1216 light](./calendar-sync-1216-light-prototype.png) | ![current Calendar sync 1216 light](./calendar-sync-1216-light-current.png) |
| 1216 × 844 Dark | ![baseline Calendar sync 1216 dark](./calendar-sync-1216-dark-baseline.png) | ![prototype Calendar sync 1216 dark](./calendar-sync-1216-dark-prototype.png) | ![current Calendar sync 1216 dark](./calendar-sync-1216-dark-current.png) |
