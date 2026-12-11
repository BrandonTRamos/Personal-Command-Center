# House and Orders

Compare the middle and right columns for appearance. The outer columns use the same demo input. The [ticket](../../issues/06-house-and-orders.md) explains the differences. Click a still to inspect the full image.

Chromium, local Manrope, America/New_York, December 11, 2026 at 09:41, reduced motion, scale 1. Each image starts in a fresh context with System following the indicated appearance. Both app revisions use the stock demo records. House shows Upcoming immediately after importing all 27 Jobs. Orders shows On the way without a filter. The offline prototype has its own sample records, including one due Job and three outstanding Orders.

## House

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | [![House 390 light baseline](./house-390-light-baseline.png)](./house-390-light-baseline.png) | [![House 390 light prototype](./house-390-light-prototype.png)](./house-390-light-prototype.png) | [![House 390 light current](./house-390-light-current.png)](./house-390-light-current.png) |
| 390 × 844 Dark | [![House 390 dark baseline](./house-390-dark-baseline.png)](./house-390-dark-baseline.png) | [![House 390 dark prototype](./house-390-dark-prototype.png)](./house-390-dark-prototype.png) | [![House 390 dark current](./house-390-dark-current.png)](./house-390-dark-current.png) |
| 1216 × 844 Light | [![House 1216 light baseline](./house-1216-light-baseline.png)](./house-1216-light-baseline.png) | [![House 1216 light prototype](./house-1216-light-prototype.png)](./house-1216-light-prototype.png) | [![House 1216 light current](./house-1216-light-current.png)](./house-1216-light-current.png) |
| 1216 × 844 Dark | [![House 1216 dark baseline](./house-1216-dark-baseline.png)](./house-1216-dark-baseline.png) | [![House 1216 dark prototype](./house-1216-dark-prototype.png)](./house-1216-dark-prototype.png) | [![House 1216 dark current](./house-1216-dark-current.png)](./house-1216-dark-current.png) |

## Orders

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | [![Orders 390 light baseline](./orders-390-light-baseline.png)](./orders-390-light-baseline.png) | [![Orders 390 light prototype](./orders-390-light-prototype.png)](./orders-390-light-prototype.png) | [![Orders 390 light current](./orders-390-light-current.png)](./orders-390-light-current.png) |
| 390 × 844 Dark | [![Orders 390 dark baseline](./orders-390-dark-baseline.png)](./orders-390-dark-baseline.png) | [![Orders 390 dark prototype](./orders-390-dark-prototype.png)](./orders-390-dark-prototype.png) | [![Orders 390 dark current](./orders-390-dark-current.png)](./orders-390-dark-current.png) |
| 1216 × 844 Light | [![Orders 1216 light baseline](./orders-1216-light-baseline.png)](./orders-1216-light-baseline.png) | [![Orders 1216 light prototype](./orders-1216-light-prototype.png)](./orders-1216-light-prototype.png) | [![Orders 1216 light current](./orders-1216-light-current.png)](./orders-1216-light-current.png) |
| 1216 × 844 Dark | [![Orders 1216 dark baseline](./orders-1216-dark-baseline.png)](./orders-1216-dark-baseline.png) | [![Orders 1216 dark prototype](./orders-1216-dark-prototype.png)](./orders-1216-dark-prototype.png) | [![Orders 1216 dark current](./orders-1216-dark-current.png)](./orders-1216-dark-current.png) |

## Reproduction

Use the [Radar demo prerequisites](../../../../scripts/radar/README.md) in a checkout with no production configuration. Run from the repository root. The [ticket script](../../../../scripts/radar/house-orders.mjs) uses the same archived baseline as navigation. The two external link popups receive local responses.

```sh
node scripts/radar/house-orders.mjs
BROWSER=webkit node scripts/radar/house-orders.mjs
COVERAGE=1 node scripts/radar/house-orders.mjs
VERSION=current LAYOUT=1 node scripts/radar/house-orders.mjs
MAINTENANCE=1 node scripts/radar/house-orders.mjs
for source in baseline prototype current; do
  VERSION="$source" CAPTURE=1 RADAR_OUTPUT=.superpowers/radar/06 node scripts/radar/house-orders.mjs
done
```

The default run checks both versions at 390 and 1216. COVERAGE archives the five Fall Jobs to show Schedule coverage. LAYOUT checks the current screens at 375, 430, 899, 900 and 1440. MAINTENANCE runs the repository’s [full House walkthrough](../../../../scripts/maintenance-browser-check.mjs) separately against the two loopback servers. That walkthrough launches its own Chromium, uses the actual Eastern day and writes extra local images under `.superpowers/radar/06`.
