# Briefings and Notes

The [PR #109 recheck](../08/README.md#review-follow-up) includes updated captures for keyboard focus, older unread editions and the shared heading. The gallery below records the earlier comparison.

[Ticket 04](../../issues/04-briefings-and-notes.md) · [Replay and capture script](../../../../scripts/radar/briefings-notes.mjs) · [Local demo setup](../../../../scripts/radar/README.md)

The left column shows the frozen Radar prototype. The right shows the app with matching fictional editions and notes. Open each image for the original size. Chromium used the fixed clock, 1× scale, reduced motion and fresh contexts described in the demo setup. The app code came from `5c18917` with ticket 01’s closing notes merged from `1427dab`.

## Repeat the checks

Run from the repository root in a demo checkout. The first command writes new comparison images under `.superpowers/radar/04/`. To refresh these files instead, set `RADAR_OUTPUT=.scratch/radar-redesign/evidence/04` for that command.

```sh
node scripts/radar/briefings-notes.mjs
node scripts/radar/briefings-notes.mjs --replay --notes --layout
BROWSER=webkit node scripts/radar/briefings-notes.mjs --replay --notes --layout
npm run test:browser
```

- With no arguments the script reads the fictional records from the local prototype, including all 12 editions. The app receives those records through a browser-only substitution of the demo fixture module. No product data, backend or published content changes. Each sample article is its own plain HTML paragraph. The first two editions start unread. The five notes include one set of new findings and one pending request.
- `--replay` runs the same actions against `74bda09` and the current app at 390 and 1216 px. It uses the stock demo for interactive articles and an isolated rejected body for the missing-page case. It also takes the first 0, 1, 3, 4 and 12 sample editions. For the oldest of 12 on desktop, select Personal in both clients. In Radar it is already visible under All. The linked article opens on a local intercepted response.
- `--notes` repeats capture, filters, editing, deletion, follow-ups, Search and conversion in both versions. Winter tires has an answer. Heat pump starts pending. In the two-update case the fixture adds findings to Heat pump. Questions created at the same fixed time can sort by ID, so the check verifies both in the full thread.
- `--layout` checks the restyled screens at 375, 430, 899, 900 and 1440 px. It opens the last edition directly, changes theme with an active reader and a draft, checks widths, and opens the last note by touch or keyboard.

## Briefings

| Size and theme | Prototype | App |
| --- | --- | --- |
| 390 × 844 Light | ![Briefings reference 390 light](./briefings-390-light-prototype.png) | ![Briefings app 390 light](./briefings-390-light-current.png) |
| 390 × 844 Dark | ![Briefings reference 390 dark](./briefings-390-dark-prototype.png) | ![Briefings app 390 dark](./briefings-390-dark-current.png) |
| 1216 × 844 Light | ![Briefings reference 1216 light](./briefings-1216-light-prototype.png) | ![Briefings app 1216 light](./briefings-1216-light-current.png) |
| 1216 × 844 Dark | ![Briefings reference 1216 dark](./briefings-1216-dark-prototype.png) | ![Briefings app 1216 dark](./briefings-1216-dark-current.png) |

## Notes

| Size and theme | Prototype | App |
| --- | --- | --- |
| 390 × 844 Light | ![Notes reference 390 light](./notes-390-light-prototype.png) | ![Notes app 390 light](./notes-390-light-current.png) |
| 390 × 844 Dark | ![Notes reference 390 dark](./notes-390-dark-prototype.png) | ![Notes app 390 dark](./notes-390-dark-current.png) |
| 1216 × 844 Light | ![Notes reference 1216 light](./notes-1216-light-prototype.png) | ![Notes app 1216 light](./notes-1216-light-current.png) |
| 1216 × 844 Dark | ![Notes reference 1216 dark](./notes-1216-dark-prototype.png) | ![Notes app 1216 dark](./notes-1216-dark-current.png) |

## Reading the differences

- Phone captures retain the prototype’s reserved status area. The app uses the device safe area. The app header retains Mark all read and the three-day retention line. Real author names and read times stay visible beside the illustrations. A single-line row preview, the category strip and day labels use some space the sample leaves open. The sample still fits five complete editions above the tabs.
- Desktop opens the newest edition immediately. The unread count therefore falls from two to one. The actual isolated article and Delete control replace the sample’s Read briefing action and deck. Even on a dark device a plain unstyled HTML article can have a white background. Its author controls the page. The app keeps the reader tall and the right column scrollable. The Latest label, day labels and category switch require tighter rows to fit seven complete editions.
- Notes keeps the header + for the full editor. The quick-capture + appears when the text is nonblank. Research remains a pressed button with a check mark. The summary prioritizes new research. Ready retains its unread dot. Actual days, source, new findings or answer labels, follow-up count, Ask and Make task stay in place. This makes the phone dossier taller. Desktop goes directly to Notes from the rail, so there is no More breadcrumb. The shared rail also keeps every real destination and utility from ticket 01.
