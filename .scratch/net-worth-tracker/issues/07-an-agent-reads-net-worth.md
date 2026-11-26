# 07: An agent reads Net worth

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** An agent with the new `get_net_worth` permission can read Brandon's figures in one call: Net worth today, Assets and Debts totals, totals by Kind, each open Account with its Balance, its date, who recorded it and whether it is Out of date, the Closed Accounts, and Net worth at each month end for a number of months. It is a separate permission from recording, and off unless Brandon ticks it, so he decides per agent who may see the figures.

Follow the spec's Agent tools section.

**Blocked by:** 04, 06

**Status:** ready-for-agent

- [ ] `get_net_worth` returns Net worth, Assets and Debts totals, totals by Kind, the open Accounts (Balance, date, who recorded it, Out of date), the Closed Accounts with their closing dates, and month-end Net worth for `months` (1 to 120, default 24)
- [ ] Its totals reconcile with its Accounts, and its history agrees with what the page's chart shows for the same days; covered by tests
- [ ] `months` outside 1 to 120, a non-number and any unknown argument are refused with a plain message
- [ ] A key holding only `record_balance` is refused; a key holding only `get_net_worth` cannot record
- [ ] The permission starts unticked in Settings' new-key form, is not held by a key made without naming it or by an old-style key given its permissions on first use, and Settings labels the two permissions so it is plain which one exposes the figures
- [ ] The tool cannot change anything
- [ ] `AGENTS.md`, `docs/architecture.html`, `docs/security.md` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
