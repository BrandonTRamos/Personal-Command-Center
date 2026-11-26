# 04: Close, reopen and delete an Account

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** An Account that has ended can be Closed on a date from its sheet. Its earlier Balances stay in the history and the chart, it counts as nothing from its closing date on, and it moves to a collapsed Closed list at the bottom of the page. It can be reopened. An Account added by mistake can be deleted, after a confirmation saying how many Balances go with it and that the chart will change.

Follow the spec's Rules and Page sections.

**Blocked by:** 02

**Status:** done

- [x] Closing an Account takes a date, today or earlier; from that date it counts as nothing, and Net worth on earlier days is unchanged; covered by tests
- [x] Closing a 401k and recording its amount on an IRA the same day leaves the chart level; covered by a test
- [x] A Closed Account leaves its Kind's group and subtotal and appears in a collapsed Closed list
- [x] A Balance dated on or after the closing date is refused; one dated earlier is still accepted
- [x] A Closed Account is never marked Out of date or counted as needing an update
- [x] Reopening clears the closing date and the Account counts again from its latest Balance; reopening is refused with a plain message while another open Account has the same name
- [x] A Closed Account's name can be reused by a new open Account
- [x] Delete asks first, says how many Balances will go and that the chart will change, then removes the Account and its Balances; a failed delete puts the Account back with the red message
- [x] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass, and the change has been looked at in demo mode at phone and desktop widths in both themes

## Comments

- 2026-11-26 (implementation): two readings to confirm. (1) Closing is refused on a day on or before a Balance the Account already has ("Old 401k has a balance on Nov 1. Close it after its last balance, or delete that balance first."), so a Closed Account never holds a Balance that can't count; the spec only says new ones on or after the closing date are refused. Closing on the same day as the IRA's new Balance still works as long as the 401k's last Balance is earlier. (2) Name uniqueness is among open Accounts: a Closed Account can also be renamed to an open one's name (only reopening checks the clash). Close and Reopen are saved at once, like the Balance history's edits, and keep the sheet open on the new state. The Closed list's rows show no amount (they count as nothing); the sheet still shows the last Balance with "Closed Oct 15 · Updated Oct 1". For 06: `isClosed(account, day)` and `isOpen(account)` are exported from `netWorth.ts`; `recordBalance` already refuses a Balance on or after the closing date, and `freshness` returns 'closed' for a Closed Account.

- 2026-11-26: Built in PR #66 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/66).
