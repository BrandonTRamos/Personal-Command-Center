# Today comparison

[Ticket 02](../../issues/02-today-radar-brief-and-schedule.md) · [Demo setup](../../../../scripts/radar/README.md) · [Approved reference](../../../../docs/mockups/radar/index.html)

## Stills

The prototype is Radar (C). The other columns are Chromium running local demo builds at the same pixel ratio, Eastern clock, viewport, font and appearance, with Reduce Motion enabled. Click through for the original PNGs. The surrounding preview controls, device chrome and simulated status bar are excluded. The prototype still reserves its simulated top inset.

| View | Original app at 74bda09 | Approved prototype | Today |
| --- | --- | --- | --- |
| 390 × 844 Light | ![baseline 390 light](./today-390-light-baseline.png) | ![prototype 390 light](./today-390-light-prototype.png) | ![current 390 light](./today-390-light-current.png) |
| 390 × 844 Dark | ![baseline 390 dark](./today-390-dark-baseline.png) | ![prototype 390 dark](./today-390-dark-prototype.png) | ![current 390 dark](./today-390-dark-current.png) |
| 1216 × 844 Light | ![baseline 1216 light](./today-1216-light-baseline.png) | ![prototype 1216 light](./today-1216-light-prototype.png) | ![current 1216 light](./today-1216-light-current.png) |
| 1216 × 844 Dark | ![baseline 1216 dark](./today-1216-dark-baseline.png) | ![prototype 1216 dark](./today-1216-dark-prototype.png) | ![current 1216 dark](./today-1216-dark-current.png) |

The comparison fixture supplies the same six dated tasks, five Friday events, two agent messages and single research result to both app versions. The meeting link is fictional. Both apps retain the demo editions, their real unread count and actual metadata. The prototype uses two sample rows. These records exist only in the local capture script. The behaviour replay uses the larger stock demo day, including waiting and repeating tasks, inbox links and overlapping events.

## Below the fold

The stock demo shows the [phone task list](./phone-tasks.png), [phone schedule, research and newest unread edition](./phone-schedule.png) and [desktop all-day strip and timeline](./desktop-schedule.png). These are scrolled views of the live controls, separate from the matched fixture above.

## Motion

The filmstrips below use the stock day in Chromium. Read from left to right, then top to bottom. The first nine frames span a 5.2 second turn. The tenth changes the theme, then the phone clears the last item and undoes it, or the desktop advances a day. The last frame restores the theme with Reduce Motion enabled. In the small clear frame the only remaining light is the hub. Open the [Chromium](./motion.txt) and [WebKit](./motion-webkit.txt) measurements for the clock interval and leading edge angle in each frame.

### 390 × 844 Light

![0](./dial-390-light-0.png) ![1](./dial-390-light-1.png) ![2](./dial-390-light-2.png)

![3](./dial-390-light-3.png) ![4](./dial-390-light-4.png) ![5](./dial-390-light-5.png)

![6](./dial-390-light-6.png) ![7](./dial-390-light-7.png) ![8](./dial-390-light-8.png)

![switch](./dial-390-light-switch.png) ![clear](./dial-390-light-clear.png) ![undo](./dial-390-light-undo.png)

![still](./dial-390-light-still.png)

### 390 × 844 Dark

![0](./dial-390-dark-0.png) ![1](./dial-390-dark-1.png) ![2](./dial-390-dark-2.png)

![3](./dial-390-dark-3.png) ![4](./dial-390-dark-4.png) ![5](./dial-390-dark-5.png)

![6](./dial-390-dark-6.png) ![7](./dial-390-dark-7.png) ![8](./dial-390-dark-8.png)

![switch](./dial-390-dark-switch.png) ![clear](./dial-390-dark-clear.png) ![undo](./dial-390-dark-undo.png)

![still](./dial-390-dark-still.png)

### 1216 × 844 Light

![0](./dial-1216-light-0.png) ![1](./dial-1216-light-1.png) ![2](./dial-1216-light-2.png)

![3](./dial-1216-light-3.png) ![4](./dial-1216-light-4.png) ![5](./dial-1216-light-5.png)

![6](./dial-1216-light-6.png) ![7](./dial-1216-light-7.png) ![8](./dial-1216-light-8.png)

![switch](./dial-1216-light-switch.png) ![tomorrow](./dial-1216-light-tomorrow.png) ![still](./dial-1216-light-still.png)

### 1216 × 844 Dark

![0](./dial-1216-dark-0.png) ![1](./dial-1216-dark-1.png) ![2](./dial-1216-dark-2.png)

![3](./dial-1216-dark-3.png) ![4](./dial-1216-dark-4.png) ![5](./dial-1216-dark-5.png)

![6](./dial-1216-dark-6.png) ![7](./dial-1216-dark-7.png) ![8](./dial-1216-dark-8.png)

![switch](./dial-1216-dark-switch.png) ![tomorrow](./dial-1216-dark-tomorrow.png) ![still](./dial-1216-dark-still.png)

## Replay

Use the repository root, Node 22, npm 10, the locked dependencies, and local Playwright browsers. Keep production outputs absent. The scripts start a temporary loopback demo, reject external HTTP requests and use fresh contexts. To keep this evidence intact, the commands below write new captures under the ignored local output directory.

```sh
RADAR_OUTPUT=.superpowers/radar node scripts/radar/today.mjs
BROWSER=webkit node scripts/radar/today.mjs
node scripts/radar/today-replay.mjs
BROWSER=webkit node scripts/radar/today-replay.mjs
node scripts/radar/today-capture.mjs
node scripts/radar/today-motion.mjs
BROWSER=webkit RADAR_OUTPUT=.superpowers/radar-webkit node scripts/radar/today-motion.mjs
```

- **Layout.** At 390px, check the order of the header, meeting, agent brief, both day sections and research. Use both jump buttons and verify that Calendar is directly available before any jump. Check keyboard focus, last-row clearance and horizontal overflow at 375, 430, 899, 900 and 1440px. At 375px, check the card contents at 115% CSS zoom. Use the event and overdue shortcuts to open Calendar and Tasks. Check the Join Zoom label and pill size at 375px and 1216px. At 1216px, check column widths and gaps, complete a task, undo, advance the day and return.
- **Agent items.** On both layouts, cancel Snooze, make the inbox item a task while viewing tomorrow, return to today and inspect the task. Verify its source, both note links and date. Undo it, clear down to one, clear the last, undo, snooze to tomorrow, advance past midnight, check 07:59 and 08:00, snooze again, undo and check the last Undo expires. For an isolated arrival, one page receives a local Summary observer instead of a remote client. It emits a new linked record during a pending completion, then acknowledges changes. Check order, count and Undo through the rendered brief.
- **Days and meetings.** Open grocery notes. Hold and drag, swipe the row right and undo on the phone, or complete and undo on desktop. Advance groceries and the waiting follow-up. Swipe outside a row or use the arrows. Open Add task, cross midnight and compare the existing and next draft dates. Check Calendar on Sunday or the desktop Google Calendar link and All tasks. On the phone and the new desktop card, inspect Friday Standup, Tuesday Sprint planning before and during, conflicting Wednesday kickoffs, merged Saturday Farmers market and Monday’s end-of-day fallback. Inspect provider destinations without following external URLs. The original desktop has no Up next card.
- **Research and editions.** Open the newest unread edition, return and open the next. Check the preview disappears. Follow a single answer to Winter tires. In a fresh context, add a fictional research result and Work PTO record to the demo data. Check routing to Notes, the visible all-day birthday and exclusion of Work PTO.
- **Motion.** Sample only the rendered dial pixels. Locate the brightest green radius on dark or the strongest red-channel drop on light. Compare the angle with the document clock, allowing for screenshot duration and small-dial rounding. Check still pixels over 400 ms, then verify movement resumes. The stills illustrate the echoes. Sampling does not measure every animation frame.
