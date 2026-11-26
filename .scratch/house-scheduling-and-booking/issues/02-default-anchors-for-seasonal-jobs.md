# 02: Default Anchors, so seasonal Jobs are always scheduled

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** A Spring Job with no Anchor gets April 1 and a Fall Job gets October 1. A seasonal Job with no due date first comes due on the next Anchor date on or after today, so a default never makes a Job overdue. The rule applies wherever a seasonal Job is scheduled: a new Job from `add_house`, and a seasonal Job saved with its due date left blank.

The seasonal Jobs Brandon has already imported pick up the default through one idempotent fill-in. It runs when the app loads House (with the first-use import) and in the nightly cleanup, so agents see the dates even if the app isn't opened. It changes only open Occurrences of seasonal Jobs that have no Anchor and no due date, checks the row's version before writing, and never overwrites a date or Anchor that was chosen.

Jobs that aren't seasonal are untouched: a never-done one stays in Needs scheduling, and "Every few years" Jobs still need a number of years.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside 01, 03 and 04 (same small-conflict note as 01).

**Status:** done

- [x] On November 20, 2026 a never-done Spring Job gets due April 1, 2027 and a Fall Job gets due October 1, 2027; neither shows as overdue
- [x] On the Anchor day itself the first due date is that day; the day after, it is next year's
- [x] The fill-in schedules imported seasonal Jobs that have no Anchor and no due date, and running it again changes nothing
- [x] A seasonal Job that already has an Anchor or a due date is left exactly as it was
- [x] A seasonal Job saved with the due date cleared comes due on its next Anchor date and does not go to Needs scheduling
- [x] Completing a default-anchored Job schedules the next one on the same Anchor date the following year
- [x] Monthly, quarterly, yearly and every-few-years Jobs with no dates stay in Needs scheduling
- [x] The fill-in runs from both the app's House load and the nightly cleanup, and a failure in it does not stop the rest of the cleanup
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
