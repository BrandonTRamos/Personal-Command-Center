# Navigation and Search

Compare the two right columns for appearance. The left column shows the starting behaviour and records. These local Chromium captures use the [fixed demo setup](../../../../scripts/radar/README.md). The current app is the implementation at `5c88501`, before the individual screen redesigns. Use Today to compare the rail and tabs only. The [ticket](../../issues/01-radar-design-system-navigation-and-search.md) explains differences.

The original app and Radar use the same mock records. The prototype has its own sample day. Results use the same query in all three sources. Open a PNG to inspect it at full resolution.

## Navigation on Today

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline today 390 light](./today-390-light-baseline.png) | ![prototype today 390 light](./today-390-light-prototype.png) | ![current today 390 light](./today-390-light-current.png) |
| 390 × 844 Dark | ![baseline today 390 dark](./today-390-dark-baseline.png) | ![prototype today 390 dark](./today-390-dark-prototype.png) | ![current today 390 dark](./today-390-dark-current.png) |
| 1216 × 844 Light | ![baseline today 1216 light](./today-1216-light-baseline.png) | ![prototype today 1216 light](./today-1216-light-prototype.png) | ![current today 1216 light](./today-1216-light-current.png) |
| 1216 × 844 Dark | ![baseline today 1216 dark](./today-1216-dark-baseline.png) | ![prototype today 1216 dark](./today-1216-dark-prototype.png) | ![current today 1216 dark](./today-1216-dark-current.png) |

## Search for Calendar

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline search 390 light](./search-390-light-baseline.png) | ![prototype search 390 light](./search-390-light-prototype.png) | ![current search 390 light](./search-390-light-current.png) |
| 390 × 844 Dark | ![baseline search 390 dark](./search-390-dark-baseline.png) | ![prototype search 390 dark](./search-390-dark-prototype.png) | ![current search 390 dark](./search-390-dark-current.png) |
| 1216 × 844 Light | ![baseline search 1216 light](./search-1216-light-baseline.png) | ![prototype search 1216 light](./search-1216-light-prototype.png) | ![current search 1216 light](./search-1216-light-current.png) |
| 1216 × 844 Dark | ![baseline search 1216 dark](./search-1216-dark-baseline.png) | ![prototype search 1216 dark](./search-1216-dark-prototype.png) | ![current search 1216 dark](./search-1216-dark-current.png) |

## Search for zzzzzz

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline empty 390 light](./empty-390-light-baseline.png) | ![prototype empty 390 light](./empty-390-light-prototype.png) | ![current empty 390 light](./empty-390-light-current.png) |
| 390 × 844 Dark | ![baseline empty 390 dark](./empty-390-dark-baseline.png) | ![prototype empty 390 dark](./empty-390-dark-prototype.png) | ![current empty 390 dark](./empty-390-dark-current.png) |
| 1216 × 844 Light | ![baseline empty 1216 light](./empty-1216-light-baseline.png) | ![prototype empty 1216 light](./empty-1216-light-prototype.png) | ![current empty 1216 light](./empty-1216-light-current.png) |
| 1216 × 844 Dark | ![baseline empty 1216 dark](./empty-1216-dark-baseline.png) | ![prototype empty 1216 dark](./empty-1216-dark-prototype.png) | ![current empty 1216 dark](./empty-1216-dark-current.png) |

## Desktop mark

Samples approximately one quarter turn apart. The final three columns show Reduce Motion switched on, still on after half a second, and switched off again. The starting angle here depends on when the page finished loading.

| Scheme | Start | +1.3 s | +2.6 s | +3.9 s | +5.2 s | Reduced | Held | Resumed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Light | ![light mark 0](./mark-light-0.png) | ![light mark 1](./mark-light-1.png) | ![light mark 2](./mark-light-2.png) | ![light mark 3](./mark-light-3.png) | ![light mark 4](./mark-light-4.png) | ![light mark reduced](./mark-light-reduced.png) | ![light mark held](./mark-light-held.png) | ![light mark resumed](./mark-light-resumed.png) |
| Dark | ![dark mark 0](./mark-dark-0.png) | ![dark mark 1](./mark-dark-1.png) | ![dark mark 2](./mark-dark-2.png) | ![dark mark 3](./mark-dark-3.png) | ![dark mark 4](./mark-dark-4.png) | ![dark mark reduced](./mark-dark-reduced.png) | ![dark mark held](./mark-dark-held.png) | ![dark mark resumed](./mark-dark-resumed.png) |
