# 02: Net worth over time

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Brandon can record a Balance for today or any earlier day, see and correct each Account's past Balances, and see his Net worth as a line chart over 3 months, a year or all time, with how much it changed over that period.

The Account sheet's Update balance gains a date (default today) and a history of that Account's Balances, newest first, each editable and deletable. The page gains the chart, the period switch and the change line. Net worth on any past day uses each Account's latest Balance up to that day. Follow the spec's Rules and Page sections.

**Blocked by:** 01

**Status:** done

- [x] A Balance can be dated today (app timezone) or earlier; a future date is refused with a plain message
- [x] Each Account's sheet lists its Balances newest first with the date, the amount and who recorded it; editing or deleting one changes the figure and the chart
- [x] Net worth on a day uses each Account's latest Balance dated on or before that day, and nothing for an Account with none yet; covered by tests
- [x] An Account added late with a backdated first Balance causes no jump in the chart; covered by a test
- [x] The chart has one point for each day a Balance was recorded, plus the start of the period and today, joined by straight lines; "All" starts at the earliest Balance; the default period is 1 year
- [x] Touching or hovering the chart shows the date and Net worth at that point
- [x] The change line reads like "Up $12,400 (1.5%) since Oct 26" for the chosen period, says "Down" for a fall, and leaves out the percentage when the starting figure is zero or negative
- [x] The chart is one line in the text colour with light gridlines, readable in both themes
- [x] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass, and the change has been looked at in demo mode at phone and desktop widths in both themes

## Comments

- 2026-11-26 (implementation): one reading of the Chart points rule to confirm. No period starts before the first Balance: with less history than the period, "3 months" and "1 year" start where "All" does, so the line doesn't climb from $0 to the first figure and the change line doesn't read "Up $480,000". Otherwise the points are as the spec says (start, each Balance day, today). Account-level history shows the 5 newest Balances with "Show all N balances", so a long history doesn't push the Account's details down.

- 2026-11-26: Built in PR #66 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/66).
