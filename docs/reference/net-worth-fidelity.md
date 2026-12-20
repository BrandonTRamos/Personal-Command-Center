# Fidelity files and Holdings

See [Net worth](net-worth.md) for Account rules, the chart, masking and browser checks. Fidelity positions sum to the imported Balance (`problemOf` in `src/lib/fidelityFile.ts`, `uploadWrites` in `src/lib/fidelityUpload.ts`). Net worth uses Balances alone for Account values (`netWorthOn` in `src/lib/netWorth.ts`).

## Import from Fidelity

- Import from Fidelity (spec `.scratch/fidelity-positions-upload/spec.md`, issues 01 and 02; `docs/adr/0003-holdings-kept-with-each-fidelity-file.md`): the header's Import from Fidelity button (upload icon, beside Hide amounts and +) opens a file picker for Fidelity's positions file (Positions page > download).
- The file is read in the browser (`file.text()`) and never uploaded, stored or logged.
- In `src/lib/fidelityFile.ts`, see `COLUMNS` and `readFidelityFile` for required headers and `NOT_A_POSITIONS_FILE`. Use only the made-up `src/lib/fixtures/fidelity-positions-made-up.csv` in tests. Allow quoted fields, BOM, Windows line ends and reordered or differently cased headers after a preamble.
- Stop at a blank or short row. Data rows have a trailing comma and legal text may follow immediately.
- Group by account number (`FidelityAccount`). Sum in cents, including Pending activity. Flag unreadable values and totals below zero or above $1,000,000,000. Individual values may be negative.
- See `holdingOf` and `parseNumber` for field mapping and number formats. Missing values are null and symbols may be empty after stripping trailing stars.
- Prefer Date downloaded anywhere in the file, then the filename, then null (`downloadedDay`, `fileNameDay`).
- `maskNumber` shows "••0001".
- A wrong file or one dated after today shows a red line under the hero card (`.nw-import-note`) and opens nothing.

### Reviewing a file

- `src/components/FidelityReviewSheet.tsx` renders the review. Require a day if missing and reject future dates (`checkUploadDay`).
- Linked destinations are locked. `offeredAccounts` excludes closed, linked or already chosen Accounts and limits choices to Retirement, Investments and Cash.
- New Accounts use Fidelity's name, `guessKind`, `NEW_ACCOUNT_HELD_AT` and the Kind's rhythm. See `src/lib/fidelityUpload.ts` for matching and Kind guesses.
- `reviewErrors` blocks Save on a checked new name matching an open Account (`checkAccount`) or an earlier checked new row. Fix or uncheck it.
- `rowView` compares against the Balance in force on that day and warns before replacement. A swing above both 25% and $1,000 (`swings` in `netWorth.ts`) only flags the change. See `reviewHoldings` for the breakdown.
- `planUpload` skips unreadable accounts and links closed by that day or changed to Property or Debt. Missing linked open Accounts stay untouched. Mask ignored numbers.
- Hide amounts turns every figure and quantity into dots.

### Upload rules

- In `src/lib/fidelityUpload.ts`, see `planUpload` and `Choice` for review groups and destinations.
  - `initialChoices` (linked: checked; unlinked: an offered Account with the same name ignoring case, else New account, both checked);
  - `choose(…, destination)` (an Account or New account checks, Ignore unchecks; an Account not offered, or any change to a linked row, is refused), `editNew` (name or a linkable Kind) and `toggle` (Ignore can't be checked); `rowView`;
  - `uploadWrites` (in order per row: a checked New account's Account (`createAccount`, random id from `newId`, so no Account id carries a number; an unchecked one writes nothing), the link when new or changed (Account, ignored or Fidelity's name), `exists` when a row with that number is there;
    - Ignore writes only `{ id, ignored: true, name }`, checked or not, with no Account or Balance; a row `reviewErrors` refuses writes nothing;
    - per checked row the Balance from `recordBalance` with `by: FIDELITY_FILE` and `confirm: true`, so no swing check;
    - then, for every other Fidelity account in the file with a link record (ignored, skipped, unchecked), a name-only link write when Fidelity's name changed, `UploadPlan.file`);
  - After all rows settle, `savedMessage` counts saved Balances only. Distinguish choices alone from a failure with nothing recorded, where the error stands alone.
  - `linkedAccount`: a link to a deleted Account counts as no link.
- `useNetWorth().importFidelity(writes)` hands its writes to `saveUpload(writes, saves)` (`src/lib/fidelitySave.ts`, pure, tested with the writes passed in; the demo passes in-memory ones), which saves each row on its own, every row's first write going out at once in the review's order: a new Account (`add “…”`; when it fails, nothing else for the row), then the link (`saveLinkRow` in `netWorthRows.ts`, create or update then the other), then its Holdings, then the Balance, each once the one before has saved;
  - a failure is named in the red message ("save the Fidelity link for “401k”", "save the balance for …", by `uploadLabel`/`fidelityAccountLabel` in `fidelityLinks.ts`: the Account's name, else Fidelity's, never the number) and the other rows stand.
- See `UploadOutcome` in `src/lib/fidelitySave.ts` for the counts passed to `savedMessage`.

### Fidelity links

- Links are a live list saved on the device (`dataCache` part `fidelityLinks`, cleared at sign-out); deleting an Account deletes its link after the Account.
- A Balance from a file reads "Updated Nov 26 · Fidelity file" on the row (`balanceUpdated`) and "Fidelity file" in the history (`recordedBy`); `get_net_worth` reports it as `recordedBy`.
- `FIDELITY_FILE` is reserved: `agentName` and `scripts/new-agent-key.sh` refuse "Fidelity file" (any case or spacing, `isFidelityFileName`).
- Issue 03, `src/lib/fidelityLinks.ts` and `src/components/FidelityLinkSection.tsx`: on linked Accounts, even Closed ones, show Fidelity's name and masked number (`accountLink`, `linkLabel`). Confirm removal inline (`removeLinkMessage`).
- In the review, each Ignored account has Stop ignoring.
- Both delete the `FidelityLink` row through `useNetWorth().removeLink(link)` (at once, not with the sheet's Save; shown at once and put back with the red message if it fails, "remove the Fidelity link for “401k”" / "stop ignoring “RHRP®”"); the Account, its Balances and their "Fidelity file" labels are untouched.
- The next upload plans that number as unlinked, so the Account is offered again; an open review replans from the live links at once, and `initialChoices(plan, context, made)` keeps the choices already made, giving only the returning row its start (a matching name, else New account).
- Demo link for the made-up brokerage: `mockFidelityLinks` in `src/data/mockNetWorth.ts`.

## Holdings

- Holdings (issue 04; rules `src/lib/holdings.ts`, pure, tested): each checked review row also writes that day's `NetWorthHoldings` record before its Balance (chain new Account → link → Holdings → Balance in `saveUpload`; `UploadWrite.holdings` from `uploadWrites`, `saveHoldingsRow` in `netWorthRows.ts`, create or update then the other; a failed Holdings write is named in the red message and its Balance isn't written).
- The rule: a record counts only when a Balance with its id exists, `source` is "Fidelity file" and its amount equals the record's `total` in whole cents (`holdingsCount`); otherwise it's treated as absent everywhere, so a correction, a typed Balance, an agent's `record_balance` or a delete hides it at once.
- The app then deletes the record quietly as tidying (`dropsHoldings(old, next)`, `tidy` in `useHoldings`): the delete is queued on the record's row when the Balance change is made and runs once that change has saved, through the list's `write` with `quiet: true`, so it can't overtake a later file's record for that day and a failure (or the Balance not saving) shows nothing.
- Account sheet: "Holdings · Nov 26" from the newest counting record (`holdingsSection`/`latestHoldings`), "Balance updated since" when the latest Balance is newer, largest value first (`holdingLines`, each a `holdingLine`, the same `HoldingLine` the review's `reviewHoldings` lists in the file's order, with quantities through `quantityText`: name and symbol, quantity "N shares", value, share of the Account, total gain or loss only when the cost basis is known and above zero; `src/components/HoldingsList.tsx`); no section without Holdings.
- Balance history: an entry with Holdings reads "Fidelity file · Holdings" and opens with that day's list and "Changing this balance’s amount or day, or deleting it, removes its Holdings." (`correctionWarning`); typing a Balance (or moving one) onto such a day says "This replaces the Nov 26 balance of $X from the Fidelity file and removes its Holdings." (`replacesText`).
- Loaded per Account when its sheet opens or its delete is confirmed (`loadHoldings`, the index; `src/lib/useHoldings.ts`, the Holdings part of `useNetWorth`: loading, the device copy, saving, tidying and deleting them), not with the page; the newest counting set per Account (`newestHoldings`) is saved on the device (`dataCache` part `netWorthHoldings`, cleared at sign-out) and shows at once and offline.
- Deleting an Account lists its records afresh and deletes them after the Account; the confirmation loads the Account's records first and counts the counting ones ("Brokerage, its 12 balances and 1 day of Holdings will be deleted…", `deleteAccountMessage(account, balances, holdings)`), saying "and any Holdings kept with them" with no number while they're loading or couldn't be loaded (`holdings` null).
- Hide amounts turns quantities, values and gains into dots (names, symbols and shares stay).
- Not searched.
- Uploads from before this have no Holdings.
- For demo examples with and without a newer Balance, see `mockNetWorth().holdings` in `src/data/mockNetWorth.ts`.
