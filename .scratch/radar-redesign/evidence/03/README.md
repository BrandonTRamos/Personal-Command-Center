# Calendar and Tasks

The [PR #109 recheck](../08/README.md#review-follow-up) includes updated captures for Calendar grid sizing and the scrollable phone header. The gallery below records the earlier comparison.

[Ticket 03](../../issues/03-calendar-and-tasks.md) · [Approved prototype](../../../../docs/mockups/radar/index.html) · [Playwright replay](../../../../scripts/radar/calendar-tasks.mjs)

Compare the middle and right columns for appearance. The left and right columns use the same app records. The middle column uses the prototype's separate sample schedule and task list. The reference keeps the space for simulated system chrome. The browser has no safe-area inset.

The two current 390 px Tasks captures below were refreshed on 2026-12-11 after [the integrated review](../08/README.md). Move to Today now takes the full heading height. Only the first task’s contents moved, four pixels down in both themes. The card height, the action’s position and the following cards are unchanged. The original baseline and prototype stay alongside the new images.

## Reproduce

Use the [local demo setup](../../../../scripts/radar/README.md) without production outputs. From the repository root run the following commands.

```sh
node scripts/radar/calendar-tasks.mjs
BROWSER=webkit node scripts/radar/calendar-tasks.mjs
RADAR_OUTPUT=.superpowers/radar-03 node scripts/radar/capture.mjs Calendar Tasks
RADAR_OUTPUT=.superpowers/radar-03 node scripts/radar/calendar-tasks.mjs details
```

The baseline is the archived source at `74bda09`. The restyled app uses the ticket 03 implementation from `956e2eb` with Radar 06, 04, 05 and 02 integrated at `a605343`. Each browser context starts on Friday, December 11, 2026 at 9:41 AM Eastern with stock fictional records, no saved preferences and reduced motion. The capture commands use Chromium, local Manrope and a device scale of 1. The prototype is Radar (C), at native size. No live calendar, account or notification service is involved.

Use a check name as the first argument to repeat one workflow, for example `node scripts/radar/calendar-tasks.mjs phoneBooked`. The replay exercises the rendered controls. It dispatches touch sequences for swipes and holds, substitutes a browser clipboard for the success and denial paths, and cancels external clicks after observing each destination. Day changes use the browser clock and a visibility event.

## Integration comparison

All 13 current views were recaptured in Chromium at `a02017d`. Seven matched the original ticket images byte for byte. The four Tasks views, Waiting and the completed-work confirmation changed only around the Waiting label. Radar 04 updated the shared dot from 6 to 7 px and uses the badge colour. The baseline and prototype images are unchanged.

The original 13 Chromium images at `a605343` match the captures taken immediately after Radar 05 (`b39f9e6`) byte for byte. The shared dialogs changed the event sheet, task editor and confirmation, including their spacing, backdrop and action buttons. In the selected week view the only difference from `a02017d` was within two pixels of the right edge of the Calendars card. The eight main views and Waiting matched `a02017d` exactly.

## Calendar

| View | Before | Radar prototype | Ticket 03 |
| --- | --- | --- | --- |
| 390 × 844 Light | ![Calendar 390 Light baseline](./calendar-390-light-baseline.png) | ![Calendar 390 Light prototype](./calendar-390-light-prototype.png) | ![Calendar 390 Light current](./calendar-390-light-current.png) |
| 390 × 844 Dark | ![Calendar 390 Dark baseline](./calendar-390-dark-baseline.png) | ![Calendar 390 Dark prototype](./calendar-390-dark-prototype.png) | ![Calendar 390 Dark current](./calendar-390-dark-current.png) |
| 1216 × 844 Light | ![Calendar 1216 Light baseline](./calendar-1216-light-baseline.png) | ![Calendar 1216 Light prototype](./calendar-1216-light-prototype.png) | ![Calendar 1216 Light current](./calendar-1216-light-current.png) |
| 1216 × 844 Dark | ![Calendar 1216 Dark baseline](./calendar-1216-dark-baseline.png) | ![Calendar 1216 Dark prototype](./calendar-1216-dark-prototype.png) | ![Calendar 1216 Dark current](./calendar-1216-dark-current.png) |

## Tasks

| View | Before | Radar prototype | Ticket 03 |
| --- | --- | --- | --- |
| 390 × 844 Light | ![Tasks 390 Light baseline](./tasks-390-light-baseline.png) | ![Tasks 390 Light prototype](./tasks-390-light-prototype.png) | ![Tasks 390 Light current](./tasks-390-light-current.png) |
| 390 × 844 Dark | ![Tasks 390 Dark baseline](./tasks-390-dark-baseline.png) | ![Tasks 390 Dark prototype](./tasks-390-dark-prototype.png) | ![Tasks 390 Dark current](./tasks-390-dark-current.png) |
| 1216 × 844 Light | ![Tasks 1216 Light baseline](./tasks-1216-light-baseline.png) | ![Tasks 1216 Light prototype](./tasks-1216-light-prototype.png) | ![Tasks 1216 Light current](./tasks-1216-light-current.png) |
| 1216 × 844 Dark | ![Tasks 1216 Dark baseline](./tasks-1216-dark-baseline.png) | ![Tasks 1216 Dark prototype](./tasks-1216-dark-prototype.png) | ![Tasks 1216 Dark current](./tasks-1216-dark-current.png) |

## Other views

The prototype omits some of these controls. Compare the actual records and available actions in each pair.

| State | Before | Ticket 03 |
| --- | --- | --- |
| Event notes and meeting link | ![Event notes and meeting link baseline](./sprint-390-light-baseline.png) | ![Event notes and meeting link current](./sprint-390-light-current.png) |
| Task details and reminder | ![Task details and reminder baseline](./groceries-390-light-baseline.png) | ![Task details and reminder current](./groceries-390-light-current.png) |
| Waiting and follow-up | ![Waiting and follow-up baseline](./waiting-390-dark-baseline.png) | ![Waiting and follow-up current](./waiting-390-dark-current.png) |
| Confirm deletion of completed tasks | ![Confirm deletion of completed tasks baseline](./confirm-390-dark-baseline.png) | ![Confirm deletion of completed tasks current](./confirm-390-dark-current.png) |
| Week with Sprint planning selected | ![Week with Sprint planning selected baseline](./week-1216-dark-baseline.png) | ![Week with Sprint planning selected current](./week-1216-dark-current.png) |
