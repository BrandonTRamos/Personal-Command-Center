# 01: Upload a Fidelity file to Accounts Brandon already has

**Spec:** `.scratch/fidelity-positions-upload/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** An "Import from Fidelity" button on the Net worth page. Brandon picks the positions file he downloaded from Fidelity; the app reads it on the device, shows a review, and on Save records one Balance per checked Fidelity account for the day the file was downloaded, labelled "Fidelity file". The first time, he says which of his existing Accounts each Fidelity account goes to, and the app remembers by Fidelity account number.

Follow the spec's sections The file, Links, The review and Who recorded it. In this issue a Fidelity account can only go to an Account that already exists; one with nowhere to go is left out of the save. Making a new Account from the review, and Ignore, are issue 02. The link shown in the Account sheet is issue 03. Holdings are listed in the review but not stored yet (issue 04).

Brandon's real file is not in the repo and must not be committed. Build a made-up file in the same shape from the facts under The file.

**Infrastructure:** one new DynamoDB table (the links), well under a cent a month. Say so in the PR.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Picking a file reads it on the device; it is not uploaded, stored or logged
- [x] The reader handles the made-up file: the trailing comma, a byte order mark, cash rows with no quantity, a row with no symbol, `$`, `+`/`-` and `--`, thousands commas, the legal text after the rows, and a pending-activity row counted in its account's total
- [x] The day comes from the "Date downloaded" line, else the file name, else the review asks for it; a day after today is refused
- [x] A file without the needed columns saves nothing and says it isn't a Fidelity positions file or that Fidelity may have changed it
- [x] An account with an unreadable value, a negative total or a total over the Balance limit is shown as skipped with the reason, and the others still save
- [x] The review shows the day, then each Fidelity account with a checkbox, its name and masked number, where it goes, the new Balance and the change from the Balance in force that day; a row opens to list its Holdings
- [x] A linked Fidelity account's row is checked and names its Account
- [x] An unlinked Fidelity account offers each open unlinked Account of Kind Retirement, Investments or Cash; it starts on one whose name matches ignoring case and is then checked; with no match it starts with nowhere to go, unchecked, and can't be checked until an Account is picked
- [x] One Fidelity account goes to one Account: an Account already linked, or already picked on another row, isn't offered
- [x] A row is marked when it replaces a Balance already recorded that day, and marked "Large change" past 25% and $1,000 (both edges tested); neither blocks saving
- [x] A linked Account that is Closed on or before the file's day is skipped with that reason; linked open Accounts missing from the file are listed as "Not in this file" and nothing about them changes
- [x] Save writes, per checked row, the link and then the Balance for the file's day recorded by "Fidelity file"; an unchecked row with an Account picked writes no Balance but keeps its link; one row failing leaves the others saved and is named in the red message
- [x] A second file for the same day replaces that day's Balances; an older file records its earlier day
- [x] The Account row reads "Updated Nov 26 · Fidelity file", the Balance history says "Fidelity file", and `get_net_worth` reports it as `recordedBy`
- [x] An agent key can't be named "Fidelity file" (ignoring case)
- [x] Hide amounts covers every dollar figure and quantity in the review
- [x] Links are part of the saved copy on the device and cleared at sign-out; no account number appears in search, a log or an agent tool's result
- [x] Deleting an Account deletes its link; a link to a deleted Account counts as no link
- [x] Demo mode accepts a made-up file, and `scripts/net-worth-browser-check.mjs` covers picking it, the review, placing an unlinked account, saving, the label, and a wrong file refused, at phone and desktop widths in both themes
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/architecture.svg`, `docs/security.md` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-11-26: Built in PR #68 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/68).
