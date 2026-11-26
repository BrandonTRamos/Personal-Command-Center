# 06: An agent records a Balance

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** An agent with the new `record_balance` permission can list Brandon's open Accounts and record a Balance on one, without ever reading a dollar amount back. Called with no arguments, the tool records nothing and returns each open Account's id, name, Kind, where it's held, the date it was last updated and whether it is Out of date. Called with an Account (its id, or its name matched exactly ignoring case), an amount and optionally a date, it records a Balance tagged with the agent's name, through the same rules the app uses. The app shows "by <agent>" on that Balance.

An agent's amount that is more than 25% and more than $1,000 away from the Balance in force is refused unless the call confirms it. The permission is off unless Brandon ticks it. Follow the spec's Agent tools section and the swing check under Rules.

**Blocked by:** 02, 03

**Status:** done

- [x] `record_balance` with no arguments returns the open Accounts with id, name, Kind, where held, date last updated and whether Out of date, and a test asserts no dollar amount appears anywhere in the result
- [x] It records a Balance by Account id or by exact name ignoring case, defaults the date to today in the app's timezone, tags it with the agent's name, and says whether it replaced one
- [x] It refuses an unknown Account (naming the open ones), a bad amount, a future date and unknown arguments, each with a plain message
- [x] An amount more than 25% and more than $1,000 away from the Balance in force on that date (else the next later one) is refused with instructions to resend with `confirm: true`; the refusal does not state the earlier figure; with `confirm: true` it is recorded; both edges are covered by tests
- [x] No swing check applies when the Account has no Balance yet or the one compared against is zero, and Balances typed in the app are never checked
- [x] A key without the permission is refused; in Settings' new-key form the permission starts unticked; a key made without naming it (the form's default, the terminal script's default) does not hold it; an old-style key given its permissions on first use does not get it; every other tool's default is unchanged
- [x] The tool cannot add, rename, close, reopen or delete an Account
- [x] The app shows "by <agent>" on a Balance an agent recorded, on the row and in the Account's history
- [x] The tool's description says to record only figures Brandon gave or that were read from a statement, never an estimate
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/security.md` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-11-26: Built in PR #66 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/66).
