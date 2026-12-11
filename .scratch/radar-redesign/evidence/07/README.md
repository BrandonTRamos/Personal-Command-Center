# Net worth and AWS

Ticket 07 for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109), 2026-12-11. The source for the Radar screens is `d0b0524`. The screenshots use only local demo data.

## Reproduce

Use [the Radar setup](../../../../scripts/radar/README.md). Node 22 and npm 10, no production outputs, no connected accounts. The scripts start temporary loopback demo servers. They compare `74bda09` and the working tree at 09:41 Eastern on Friday, December 11, 2026, with local Manrope, en-US, reduced motion, and a fresh browser context per case. Browser timeouts and the simulated AWS actions still run. The reference is the offline Radar variant C with its own fictional records.

```sh
node scripts/radar/07.mjs
BROWSER=webkit node scripts/radar/07.mjs
node scripts/radar/07-accounts.mjs
RADAR_OUTPUT=.scratch/radar-redesign/evidence/07 node scripts/radar/07-capture.mjs
```

- `07.mjs` checks the chart and the amount mask, Search and direct entry, AWS disclosures, deployment history, projects, periods, costs, refresh and simulated control states. The empty/error case serves a local demo fixture with empty resource lists and a failed cost update alongside the last figures. It changes no application code.
- `07-accounts.mjs` runs the existing Chromium Account, Balance, reminder, Fidelity and Holdings workflows at 390 and 1280 in both themes with separate narrow checks. To run a single version, append `baseline` or `current`. The only CSV comes from the made-up fixture, dated to the fixed day. It writes additional intermediate screenshots to `.superpowers/07-current` and `.superpowers/07-baseline`. The two layout-specific expectations change from an inline picker and embedded bar to a picker below the plot and separate Asset mix. The account group sums and privacy checks still cover both layouts.
- `07-capture.mjs` saves all three sources. To repeat a single column append `baseline`, `prototype` or `current`. On the phone use More, then the named tile. On desktop use the rail. Choose Not now for Net worth on both app versions. Capture AWS as opened, then expand EC2 instances, Apps and Costs independently. Capture the phone chart at Costs and the full layout at the top.

The first column is the behaviour baseline. Compare the middle and right columns for appearance. The app uses actual safe-area insets, with no simulated status bar. The desktop rail has direct destinations, so the prototype’s Back to More row is absent. The approved sample omits some controls and uses different amounts, dates, histories and resource counts.

## Net worth

The app keeps Import from Fidelity, the open and Closed counts, 3M / 1Y / All, the arrowed change and spoken equivalent, labelled scale, actual history dates, debt ratio and History starts. It shows the update banner, monthly reminder when applicable, grouped subtotals, Balance dates and source, 1-month changes and Closed list. These take the space of the sample’s filters. The app retains positive amounts owed and whole percentages. Asset mix follows Accounts on the phone. Its dollar labels use the same mask as the chart and Account rows.

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![Net worth, 390, light, baseline](./worth-390-light-baseline.png) | ![Net worth, 390, light, prototype](./worth-390-light-prototype.png) | ![Net worth, 390, light, current](./worth-390-light-current.png) |
| 390 × 844 Dark | ![Net worth, 390, dark, baseline](./worth-390-dark-baseline.png) | ![Net worth, 390, dark, prototype](./worth-390-dark-prototype.png) | ![Net worth, 390, dark, current](./worth-390-dark-current.png) |
| 1216 × 844 Light | ![Net worth, 1216, light, baseline](./worth-1216-light-baseline.png) | ![Net worth, 1216, light, prototype](./worth-1216-light-prototype.png) | ![Net worth, 1216, light, current](./worth-1216-light-current.png) |
| 1216 × 844 Dark | ![Net worth, 1216, dark, baseline](./worth-1216-dark-baseline.png) | ![Net worth, 1216, dark, prototype](./worth-1216-dark-prototype.png) | ![Net worth, 1216, dark, current](./worth-1216-dark-current.png) |

## AWS, expanded

EC2 and Apps retain their separate live status lines, region, platform, checks, addresses, ids, build metadata and summaries. This needs more height than the sample rows. Refresh and Back remain available in the full-screen phone view. Search and the tab bar stay underneath it. The desktop rail remains present.

| View | Original app | Radar prototype | Current app |
| --- | --- | --- | --- |
| 390 × 844 Light | ![AWS, expanded, 390, light, baseline](./aws-390-light-baseline.png) | ![AWS, expanded, 390, light, prototype](./aws-390-light-prototype.png) | ![AWS, expanded, 390, light, current](./aws-390-light-current.png) |
| 390 × 844 Dark | ![AWS, expanded, 390, dark, baseline](./aws-390-dark-baseline.png) | ![AWS, expanded, 390, dark, prototype](./aws-390-dark-prototype.png) | ![AWS, expanded, 390, dark, current](./aws-390-dark-current.png) |
| 1216 × 844 Light | ![AWS, expanded, 1216, light, baseline](./aws-1216-light-baseline.png) | ![AWS, expanded, 1216, light, prototype](./aws-1216-light-prototype.png) | ![AWS, expanded, 1216, light, current](./aws-1216-light-current.png) |
| 1216 × 844 Dark | ![AWS, expanded, 1216, dark, baseline](./aws-1216-dark-baseline.png) | ![AWS, expanded, 1216, dark, prototype](./aws-1216-dark-prototype.png) | ![AWS, expanded, 1216, dark, current](./aws-1216-dark-current.png) |

## AWS, initial state

The prototype is always expanded. Both app versions open with independent closed sections and their summaries.

| View | Original app | Current app |
| --- | --- | --- |
| 390 × 844 Light | ![AWS, initial state, 390, light, baseline](./collapsed-390-light-baseline.png) | ![AWS, initial state, 390, light, current](./collapsed-390-light-current.png) |
| 390 × 844 Dark | ![AWS, initial state, 390, dark, baseline](./collapsed-390-dark-baseline.png) | ![AWS, initial state, 390, dark, current](./collapsed-390-dark-current.png) |
| 1216 × 844 Light | ![AWS, initial state, 1216, light, baseline](./collapsed-1216-light-baseline.png) | ![AWS, initial state, 1216, light, current](./collapsed-1216-light-current.png) |
| 1216 × 844 Dark | ![AWS, initial state, 1216, dark, baseline](./collapsed-1216-dark-baseline.png) | ![AWS, initial state, 1216, dark, current](./collapsed-1216-dark-current.png) |

## AWS, phone costs

The app retains the project and period controls, whole calendar month including unfilled days, partial-day fade, service shares and cost freshness. By service stays inside the Costs disclosure. The prototype has no corresponding controls or collapsed state.

| View | Original app | Current app |
| --- | --- | --- |
| 390 × 844 Light | ![AWS, phone costs, 390, light, baseline](./costs-390-light-baseline.png) | ![AWS, phone costs, 390, light, current](./costs-390-light-current.png) |
| 390 × 844 Dark | ![AWS, phone costs, 390, dark, baseline](./costs-390-dark-baseline.png) | ![AWS, phone costs, 390, dark, current](./costs-390-dark-current.png) |
