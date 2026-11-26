# 03: Out of date and the monthly reminder

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Brandon can tell which figures to distrust and is nudged to refresh them. Each Account has an update rhythm (every 1, 3, 6 or 12 months; monthly by default, every 6 months for Property), set in its sheet. An open Account whose latest Balance is older than its rhythm allows is marked Out of date on its row, and the page says how many Accounts need updating. It still counts toward Net worth at its last Balance.

While open Accounts exist and no open task is titled "Update net worth", the page offers "Remind me monthly", which creates an ordinary repeating task that shows on Today and in Tasks like any other. Follow the spec's Rules and Page sections.

**Blocked by:** 01

**Status:** done

- [x] An Account's rhythm can be set to every 1, 3, 6 or 12 months; a new Account starts monthly, or every 6 months when its Kind is Property
- [x] An open Account is Out of date once its latest Balance is more than 35, 100, 190 or 380 days old for those rhythms; the day before and the day after each boundary are covered by tests
- [x] An open Account with no Balance yet counts among those needing an update
- [x] The page shows "N accounts need updating" when any do and nothing when none do; an Out of date row shows a marker and the words together with the date of its last Balance
- [x] An Out of date Account still counts toward Net worth at its last Balance
- [x] "Remind me monthly" creates an ordinary task titled "Update net worth", due the 1st of next month and repeating monthly on the 1st; it can be moved, edited and deleted in Tasks
- [x] The offer is gone once such an open task exists, and a Not now is remembered on that device
- [x] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass, and the change has been looked at in demo mode at phone and desktop widths in both themes

## Comments

- 2026-11-26: Built in PR #66 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/66).
