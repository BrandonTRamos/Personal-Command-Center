# 03: Remove unused exports and style rules

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 2).

**What to build:** The code and the stylesheet describe only what the app does. Nothing Brandon sees changes.

Start by re-running a dead-code scan over the app, backend and scripts, once counting tests as callers and once not, and a scan of every style rule's class name against the app's code. Treat that output as the truth; the spec's list is what the audit found on 2026-12-08:

- Exports nothing calls: `monthYear`, `ASSET_KINDS`, `rhythmLabel`, `dueLabelShort`. The `RowQueue` type is used only inside its own module, so it stops being exported.
- Exports only their own tests call: `needsUpdatingLabel` (replaced by the needs-updating banner's wording) and `toCostDays`. Each goes together with its tests.
- Style rules whose class names appear nowhere: `brief-dot`, `event-chip`, `event-chip-time`, `event-chip-title`, `event-chips`, `more-events`, `nowrap`, `row-tags`, `row-tall`, `row-text`, `section-actions`.

A class name can be put together while the app runs, so confirm each rule is unused against the built Web app, not only the source.

Three small corrections ride along:

- Comments that call live code legacy are corrected, and the code is left alone: reading a notification device that has no kind (the Web app still saves devices that way), and adopting an existing next occurrence of a repeating task (it also serves Undo and failed runs).
- The test push script stops telling Brandon to copy his phone's address from a Settings row that no longer exists.
- The client builds test stops asserting the absence of a diagnostics row that was removed long ago.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The pull request includes both scans' output from before the change, and from after, where they report nothing left to remove (packages the scan can't see used are named as such: the font, the Amplify command line tool, Capacitor's iOS package)
- [x] Each removed export has no caller left; the two that only tests called are gone with those tests
- [x] Each removed style rule's class name appears nowhere in the built Web app
- [ ] The built scripts of the Web app and iPhone app are identical to builds from `main`; the stylesheet differs only by the removed rules; the backend comparison shows at most a changed code hash for the function that held the removed cost helper. The pull request lists the differences
- [x] The Web app in demo mode looks the same as before at phone and desktop widths, in both themes, on Today, Calendar, Tasks and Briefings
- [x] The two corrected comments now say what the code is for; the code under them is unchanged
- [x] The test push script's instructions can be followed as written
- [x] The agent instructions no longer mention anything this ticket removed
- [x] The changelog has a Behind the scenes line in plain words
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
- 2026-12-08: The scripts box is left unticked because the built scripts are not byte for byte the same, though they behave the same. Two of the removed exports were values worked out when their module loads (`monthYear`'s month-and-year date formatter and `ASSET_KINDS`), which the bundlers keep even when nothing uses them. Removing them drops those two statements from the Web app's `dates` and main chunks, the iPhone app's `dates` and `netWorth` chunks, and five functions' bundles (agent-keys, cleanup, mcp, notify, task-repeat; besides minifier renames). aws-monitor's code is unchanged (only its source map). The stylesheet differs only by the removed rules. The scan also found two more `event-chip` rules written as `button.event-chip`, which the audit's list missed; they went with the rest. Details in the PR.
