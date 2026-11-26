# 01: Accounts and today's Net worth

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** A Net worth page, reached from More on the phone (with Back to More) and from the desktop sidebar beside Notes, Orders and AWS. Brandon adds an Account with a name, a Kind and optionally where it's held, types its Balance for today, and sees his Net worth: the figure, Assets and Debts totals, the bar of Asset Kinds, and the Accounts grouped by Kind with a subtotal each. Tapping an Account opens its sheet to rename it, change its Kind or where it's held, and record today's Balance. With no Accounts the page invites him to add the first one.

This is the first slice through every layer: the two new tables, the pure rules module the app and (later) the agent tools share, the page, the saved copy on the device and demo data. Balances are dated today only in this issue; past dates, the chart and the change line come in 02. Follow the spec's Rules, Page and Schema sections.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] An Account can be added with a name, a Kind and optionally where it's held, then renamed; a second open Account with the same name (ignoring case) is refused with a plain message
- [x] A Balance typed as "$268,400.50" or "268400.5" is accepted; a negative amount, more than 2 decimal places and an amount over $1,000,000,000 are refused with a plain message
- [x] Recording a Balance again on the same day for the same Account replaces the first, including from two devices at once
- [x] Net worth is Asset Balances minus Debt Balances, using each Account's latest Balance; a Debt is entered as the positive amount owed; an Account with no Balance counts as nothing and says "No balance yet"
- [x] Assets and Debts totals, the Kind bar's shares and each Kind's subtotal agree with the Accounts listed; Debts are not in the bar; each is covered by a test of the rules
- [x] Changing an Account's Kind says first that its whole history moves to the other group
- [x] Each row shows the name, where it's held, when its Balance was last updated, and the Balance
- [x] The page is under More on the phone and in the desktop sidebar; search's "Go to" list includes Net worth; no dollar amount appears on Today, in search results or in any notification
- [x] The page opens from the copy saved on the device, changes show at once and are undone with the red message if saving fails, and the saved copy is cleared at sign-out
- [x] Demo mode shows made-up Accounts in every Kind with a year of monthly Balances behind them
- [x] The PR description names the two new tables and their cost, as `AGENTS.md` requires
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/architecture.svg` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass, and the change has been looked at in demo mode at phone and desktop widths in both themes

## Comments

- 2026-11-26: Built in PR #66 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/66).
