# 04: Close, reopen and delete an Account

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** An Account that has ended can be Closed on a date from its sheet. Its earlier Balances stay in the history and the chart, it counts as nothing from its closing date on, and it moves to a collapsed Closed list at the bottom of the page. It can be reopened. An Account added by mistake can be deleted, after a confirmation saying how many Balances go with it and that the chart will change.

Follow the spec's Rules and Page sections.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Closing an Account takes a date, today or earlier; from that date it counts as nothing, and Net worth on earlier days is unchanged; covered by tests
- [ ] Closing a 401k and recording its amount on an IRA the same day leaves the chart level; covered by a test
- [ ] A Closed Account leaves its Kind's group and subtotal and appears in a collapsed Closed list
- [ ] A Balance dated on or after the closing date is refused; one dated earlier is still accepted
- [ ] A Closed Account is never marked Out of date or counted as needing an update
- [ ] Reopening clears the closing date and the Account counts again from its latest Balance; reopening is refused with a plain message while another open Account has the same name
- [ ] A Closed Account's name can be reused by a new open Account
- [ ] Delete asks first, says how many Balances will go and that the chart will change, then removes the Account and its Balances; a failed delete puts the Account back with the red message
- [ ] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass, and the change has been looked at in demo mode at phone and desktop widths in both themes

## Comments
