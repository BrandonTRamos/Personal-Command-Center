# 04: Holdings kept with each upload

**Spec:** `.scratch/fidelity-positions-upload/spec.md`. Terms in capitals are defined in `GLOSSARY.md`. The decision is `docs/adr/0003-holdings-kept-with-each-fidelity-file.md`.

**What to build:** Each upload also keeps what every Account held that day. The Account's sheet lists its newest Holdings with their day; a "Fidelity file" entry in the Balance history opens that day's. A day's Holdings always add up to that day's Balance: they stop counting the moment that Balance is corrected, typed over, recorded over by an agent or deleted, and the app says so before Brandon does any of those.

Follow the spec's Holdings section, in particular the rule that ties a Holdings record to its Balance.

Balances uploaded before this issue ships have no Holdings; that's expected.

**Infrastructure:** one new DynamoDB table (a day's Holdings per Account), well under a cent a month. Say so in the PR.

**Blocked by:** 01

**Status:** done

- [x] Saving a review row writes that Account's Holdings for the file's day (name, symbol, quantity, price, value, cost basis, and the total) before its Balance
- [x] A Holdings record counts only when a Balance with its id exists, was recorded by "Fidelity file" and its amount equals the record's total, in whole cents; tests cover no Balance, another recorder and a different amount
- [x] The Account sheet shows "Holdings · <day>" from the Account's newest Balance that has Holdings, largest value first, each with name and symbol, quantity, value, share of the Account, and total gain or loss only when the cost basis is known and above zero
- [x] When the Account's latest Balance is newer than its Holdings, the section says the Balance was updated since
- [x] An Account with no Holdings shows no section
- [x] A "Fidelity file" entry in the Balance history opens to show that day's Holdings
- [x] Correcting the amount or day of a Balance that has Holdings, or deleting it, says first that its Holdings will be removed; afterwards they no longer show and the record is deleted
- [x] Typing a Balance on a day that has one from a file says it replaces that Balance and removes its Holdings
- [x] A second file for the same day replaces that day's Holdings
- [x] `record_balance` over a file's Balance for the same day deletes that day's Holdings record; the Holdings stop showing even if that delete fails
- [x] Deleting an Account deletes its Holdings records, and the confirmation counts them with its Balances
- [x] Holdings load when a sheet needs them, not with the page; the newest set per Account is saved on the device (cleared at sign-out) and shows at once and offline
- [x] Hide amounts swaps quantities, values and gains for dots; names, symbols and shares stay
- [x] Holdings are not in search results
- [x] Demo mode has Holdings on two Accounts, and the browser check covers the section, an earlier day from the history, the correction warning and Hide amounts, at phone and desktop widths in both themes
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/architecture.svg` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-11-26: Built in PR #68 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/68).
