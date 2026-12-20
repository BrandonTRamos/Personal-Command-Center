# Fidelity files and Holdings

See [Net worth](net-worth.md) for Account rules, the chart, masking and browser checks.
Fidelity positions sum to the imported Balance (`problemOf` in `src/lib/fidelityFile.ts`, `uploadWrites` in `src/lib/fidelityUpload.ts`).
Net worth uses Balances alone for Account values (`netWorthOn` in `src/lib/netWorth.ts`).

## Import from Fidelity

- Import from Fidelity (spec `.scratch/fidelity-positions-upload/spec.md`, issues 01 and 02; `docs/adr/0003-holdings-kept-with-each-fidelity-file.md`): the header's Import from Fidelity button (upload icon, beside Hide amounts and `+`) opens a file picker for Fidelity's positions file (Positions page > download).
- The file is read in the browser (`file.text()`) and never uploaded, stored or logged.
- In `src/lib/fidelityFile.ts`, see `COLUMNS` and `readFidelityFile` for required headers and `NOT_A_POSITIONS_FILE`.
  Use only the made-up `src/lib/fixtures/fidelity-positions-made-up.csv` in tests.
  Allow quoted fields, BOM, Windows line ends and reordered or differently cased headers after a preamble.
- Stop at a blank or short row.
  Data rows have a trailing comma and legal text may follow immediately.
- Group by account number (`FidelityAccount`).
  Sum in cents, including Pending activity.
  Flag unreadable values and totals below zero or above $1,000,000,000.
  Individual values may be negative.
- See `holdingOf` and `parseNumber` for field mapping and number formats.
  Missing values are null and symbols may be empty after stripping trailing stars.
- Prefer Date downloaded anywhere in the file, then the filename, then null (`downloadedDay`, `fileNameDay`).
- `maskNumber` shows "••0001".
- A wrong file or one dated after today shows a red line under the hero card (`.nw-import-note`) and opens nothing.

### Reviewing a file

- `src/components/FidelityReviewSheet.tsx` renders the review.
  Require a day if missing and reject future dates (`checkUploadDay`).
- Linked destinations are locked.
  `offeredAccounts` excludes closed, linked or already chosen Accounts and limits choices to Retirement, Investments and Cash.
- New Accounts use Fidelity's name, `guessKind`, `NEW_ACCOUNT_HELD_AT` and the Kind's rhythm.
  See `src/lib/fidelityUpload.ts` for matching and Kind guesses.
- `reviewErrors` blocks Save on a checked new name matching an open Account (`checkAccount`) or an earlier checked new row.
  Fix or uncheck it.
- `rowView` compares against the Balance in force on that day and warns before replacement.
  A swing above both 25% and $1,000 (`swings` in `netWorth.ts`) only flags the change.
  See `reviewHoldings` for the breakdown.
- `planUpload` skips unreadable accounts and linked Accounts closed by that day or moved to Property or Debt.
  Missing linked open Accounts stay untouched.
  Mask ignored numbers.
- Hide amounts turns every figure and quantity into dots.

### Upload rules

- In `src/lib/fidelityUpload.ts`, see `planUpload` and `Choice` for review groups and destinations.
  - `initialChoices` starts linked rows checked.
    Unlinked rows start checked on an offered Account matching the name regardless of case, otherwise on New account.
  - `choose(…, destination)` checks an Account or New account and unchecks Ignore.
    It refuses unavailable Accounts and changes to linked rows.
    `editNew` accepts a name or linkable Kind.
    `toggle` cannot check Ignore.
    See `rowView` for the resulting display.
  - `uploadWrites` starts a checked New account row with `createAccount` and a random `newId` so the ID contains no Fidelity number.
    An unchecked New account writes nothing.
    Write the link if new or changed (Account, ignored state or Fidelity name).
    `exists` indicates a stored row for the number.
    - Ignore writes only `{ id, ignored: true, name }` regardless of check state.
      A row refused by `reviewErrors` writes nothing.
    - Each checked row uses `recordBalance` with `by: FIDELITY_FILE` and `confirm: true` to bypass the swing check.
    - For other linked accounts in `UploadPlan.file` (ignored, skipped or unchecked), write only a changed Fidelity name.
  - After all rows settle, `savedMessage` counts saved Balances only.
    Distinguish choices alone from a failure with nothing recorded, where the error stands alone.
  - `linkedAccount`: a link to a deleted Account counts as no link.
- `useNetWorth().importFidelity(writes)` calls the pure, tested `saveUpload(writes, saves)` in `src/lib/fidelitySave.ts` with injected writes (in memory for demo).
  Rows start together in review order.
  Within each row, save the new Account, link, Holdings and Balance in sequence, stopping at the first failure.
  `saveLinkRow` in `netWorthRows.ts` tries create or update, then the other.
  - The red message names the failed step (“add …”, “save the Fidelity link for …” or “save the balance for …”) without rolling back other rows.
    `uploadLabel` and `fidelityAccountLabel` in `fidelityLinks.ts` prefer the Account name, then Fidelity’s name, never the number.
- See `UploadOutcome` in `src/lib/fidelitySave.ts` for the counts passed to `savedMessage`.

### Fidelity links

- Links are a live list saved on the device (`dataCache` part `fidelityLinks`, cleared at sign-out).
  Deleting an Account deletes its link after the Account.
- A Balance from a file reads "Updated Nov 26 · Fidelity file" on the row (`balanceUpdated`) and "Fidelity file" in the history (`recordedBy`).
  `get_net_worth` reports it as `recordedBy`.
- `FIDELITY_FILE` is reserved: `agentName` and `scripts/new-agent-key.sh` refuse "Fidelity file" (any case or spacing, `isFidelityFileName`).
- Issue 03, `src/lib/fidelityLinks.ts` and `src/components/FidelityLinkSection.tsx`: on linked Accounts, even Closed ones, show Fidelity's name and masked number (`accountLink`, `linkLabel`).
  Confirm removal inline (`removeLinkMessage`).
- In the review, each Ignored account has Stop ignoring.
- Both actions delete the `FidelityLink` immediately through `useNetWorth().removeLink(link)` without waiting for Save.
  On failure, restore the row and show the red error (“remove the Fidelity link for …” or “stop ignoring …”).
  The Account, Balances and “Fidelity file” labels stay untouched.
- The next upload plans that number as unlinked, so the Account is offered again.
  An open review replans from the live links at once, and `initialChoices(plan, context, made)` keeps the choices already made, giving only the returning row its start (a matching name, else New account).
- Demo link for the made-up brokerage: `mockFidelityLinks` in `src/data/mockNetWorth.ts`.

## Holdings

- Each checked row writes that day's `NetWorthHoldings` before its Balance (issue 04, tested rules in `src/lib/holdings.ts`).
  `uploadWrites` supplies `UploadWrite.holdings`.
  `saveHoldingsRow` in `netWorthRows.ts` tries create or update, then the other.
  A failed Holdings write appears in the red message and blocks the Balance.
- The rule: a record counts only when a Balance with its id exists, `source` is "Fidelity file" and its amount equals the record's `total` in whole cents (`holdingsCount`).
  Otherwise it's treated as absent everywhere, so a correction, a typed Balance, an agent's `record_balance` or a delete hides it at once.
- `dropsHoldings(old, next)` and `tidy` in `useHoldings` queue deletion on the record’s row when the Balance changes, so it cannot overtake a later import for that day.
  Deletion runs only after the Balance saves.
  The list’s `write` uses `quiet: true` so a failed cleanup or unsaved Balance produces no cleanup message.
- The Account sheet shows “Holdings · Nov 26” for the newest counting record (`holdingsSection`/`latestHoldings`) and omits the section without Holdings.
  “Balance updated since” marks a newer Balance.
  `holdingLines` sorts largest value first, while `reviewHoldings` keeps file order.
  Both use `holdingLine` and `HoldingLine` in the list rendered by `src/components/HoldingsList.tsx` for name, symbol, quantity (“N shares” via `quantityText`), value and share of the Account.
  Show total gain or loss only for a known positive cost basis.
- Balance history: an entry with Holdings reads "Fidelity file · Holdings" and opens with that day's list and "Changing this balance’s amount or day, or deleting it, removes its Holdings." (`correctionWarning`).
  Typing a Balance (or moving one) onto such a day says "This replaces the Nov 26 balance of $X from the Fidelity file and removes its Holdings." (`replacesText`).
- `loadHoldings` queries the index per Account when the sheet opens or deletion is confirmed, not on page load.
  `src/lib/useHoldings.ts` handles loading, device copies, saves, cleanup and deletion for `useNetWorth`.
  `newestHoldings` keeps each Account’s newest counting set available immediately and offline (`dataCache` part `netWorthHoldings`, cleared at sign-out).
- Deletion confirmation loads the Account’s records and counts qualifying days in `deleteAccountMessage(account, balances, holdings)` (“Brokerage, its 12 balances and 1 day of Holdings will be deleted…”).
  While loading or on failure (`holdings` null), it says “and any Holdings kept with them” without a count.
  Deletion lists records afresh and removes them after the Account.
- Hide amounts turns quantities, values and gains into dots (names, symbols and shares stay).
- Search excludes Holdings.
- Uploads from before this have no Holdings.
- For demo examples with and without a newer Balance, see `mockNetWorth().holdings` in `src/data/mockNetWorth.ts`.
