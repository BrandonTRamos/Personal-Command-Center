# Fidelity files and Holdings

Read files locally with `file.text()`. Never upload, store or log the file. Test only with `src/lib/fixtures/fidelity-positions-made-up.csv`.
Fidelity positions sum to a Balance. Only Balances set Account values (`netWorthOn` in `src/lib/netWorth.ts`). See [Net worth](net-worth.md) for Accounts, masking, chart and browser checks.

## Import from Fidelity

- The upload icon before + selects a positions download. See `.scratch/fidelity-positions-upload/spec.md` and `docs/adr/0003-holdings-kept-with-each-fidelity-file.md`.
- `readFidelityFile` in `src/lib/fidelityFile.ts` accepts preambles, quoted fields, BOM, Windows line ends and reordered or case-varied `COLUMNS`. Use `NOT_A_POSITIONS_FILE` for a missing header.
- Stop at the first blank or short row. Rows have a trailing comma and may run straight into legal text.
- Group by account number (`FidelityAccount`). Sum cents including Pending activity. `problemOf` flags unreadable values and totals outside 0–$1,000,000,000. Individual values can be negative.
- `holdingOf` and `parseNumber` map fields. Use null for missing values. Stripping trailing stars can leave an empty symbol.
- Prefer Date downloaded anywhere, then filename, then null (`downloadedDay` and `fileNameDay`). `maskNumber` shows only the last four digits.
- Wrong or future-dated files show a red `.nw-import-note` under the hero and open nothing.

## Reviewing a file

- `src/components/FidelityReviewSheet.tsx` requires a day if missing and rejects future dates (`checkUploadDay`).
- Lock linked destinations. `offeredAccounts` excludes closed, linked and already selected Accounts. Limit choices to Retirement, Investments and Cash (`LINKABLE_KINDS`).
- `src/lib/fidelityUpload.ts` defaults new Accounts to Fidelity name, `guessKind`, `NEW_ACCOUNT_HELD_AT` and the Kind's rhythm.
- `reviewErrors` blocks Save for checked new names conflicting with any open Account (`checkAccount`) or earlier checked new row. Fix or uncheck.
- `rowView` warns before replacing the Balance in force that day. A swing above both 25% and $1,000 (`swings` in `netWorth.ts`) only flags the change. `reviewHoldings` shows the breakdown.
- `planUpload` skips unreadable accounts and linked Accounts closed by that date or moved to Property or Debt. Keep missing linked Accounts untouched.
- Mask ignored numbers. Hide amounts replaces all figures and quantities with dots.

## Upload rules and save order

- `planUpload` and `Choice` in `src/lib/fidelityUpload.ts` group rows. `linkedAccount` treats a deleted destination as unlinked.
- `initialChoices` checks linked rows and matches unlinked names to offered Accounts ignoring case, otherwise New account.
- `choose` checks an Account or New account and unchecks Ignore. Refuse unavailable destinations and edits to linked rows. `editNew` accepts name or linkable Kind. `toggle` cannot check Ignore.
- `uploadWrites` creates a checked New account with `createAccount` and random `newId`, never a Fidelity number. Unchecked new rows and rows refused by `reviewErrors` write nothing.
- Write changed or new links (Account, ignored state or Fidelity name). `exists` marks a stored number. Ignore writes only `{ id, ignored: true, name }`. Other ignored, skipped or unchecked linked rows in `UploadPlan.file` can refresh only a changed name.
- Checked rows call `recordBalance` with `by: FIDELITY_FILE` and `confirm: true` to bypass swing confirmation.
- `useNetWorth().importFidelity(writes)` calls `saveUpload` in `src/lib/fidelitySave.ts` with injected writes (in-memory in demo). Start rows concurrently in review order. Within each row save new Account, link, Holdings and Balance in order, stopping on failure. `saveLinkRow` in `netWorthRows.ts` tries create/update then the other.
- Name the failed step without undoing other rows. `uploadLabel` and `fidelityAccountLabel` in `fidelityLinks.ts` prefer Account name, then Fidelity name, never the number.
- Once settled, `savedMessage` uses `UploadOutcome` to count only saved Balances. Distinguish choices-only saves from failures with nothing saved, which show just the error.

## Fidelity links and ignored accounts

- Cache the live list as `fidelityLinks` in `dataCache`. Clear on sign-out. Delete links only after the Account.
- `balanceUpdated`, `recordedBy` and `get_net_worth` identify imported Balances as “Fidelity file”. Reserve `FIDELITY_FILE` in `agentName` and `scripts/new-agent-key.sh` regardless of case or spacing (`isFidelityFileName`).
- `src/components/FidelityLinkSection.tsx` shows Fidelity name and masked number even for Closed Accounts (`accountLink` and `linkLabel` in `src/lib/fidelityLinks.ts`). Confirm removal inline with `removeLinkMessage`.
- Stop ignoring in review and link removal both immediately delete `FidelityLink` through `useNetWorth().removeLink(link)`. On failure restore the row with a red message. Preserve Accounts, Balances and attribution.
- Offer the unlinked Account again on next upload. An open review replans from live links. `initialChoices(plan, context, made)` preserves other choices and defaults only the returning row.
- See `mockFidelityLinks` in `src/data/mockNetWorth.ts`.

## Holdings writes and cleanup

- `uploadWrites` includes `UploadWrite.holdings`. Write `NetWorthHoldings` before that day's Balance. `saveHoldingsRow` in `netWorthRows.ts` tries create/update then the other. Failure blocks the Balance and shows an error.
- `holdingsCount` in `src/lib/holdings.ts` requires a Balance with the same ID, “Fidelity file” source and equal total in whole cents. A correction, typed replacement, `record_balance` or deletion invalidates the record immediately.
- `dropsHoldings` and `tidy` in `useHoldings` queue deletion on the same row after Balance save so it cannot overtake a later import. `quiet: true` suppresses cleanup errors.

## Holdings display, loading and deletion

- The Account sheet shows the newest qualifying set (`holdingsSection` and `latestHoldings`) or omits the section. Mark newer Balances “Balance updated since”.
- `holdingLines` sorts by descending value. `reviewHoldings` keeps file order. Both use `holdingLine` and `HoldingLine` in `src/components/HoldingsList.tsx` for name, symbol, quantity (`quantityText`), value and Account share. Show gain or loss only for known positive cost basis.
- Label qualifying history rows “Fidelity file · Holdings” and open that day's list. Warn before changing date or amount, deleting or replacing those Balances (`correctionWarning` and `replacesText`).
- `loadHoldings` in `src/lib/useNetWorth.ts` delegates to `load` in `src/lib/useHoldings.ts`. Query the Account index on sheet open or deletion confirmation. `newestHoldings` caches each Account's latest qualifying set immediately and offline (`netWorthHoldings`, cleared at sign-out).
- `deleteAccountMessage` counts qualifying days. Use “and any Holdings kept with them” while loading or on failure (`holdings` null). Relist before deletion. Remove records after deleting the Account.
- Hide amounts masks quantities, values and gains. Keep names, symbols and shares. Search excludes Holdings. Earlier uploads have none.
- `mockNetWorth().holdings` in `src/data/mockNetWorth.ts` covers cases with and without a newer Balance.
