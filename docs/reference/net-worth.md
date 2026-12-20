# Net worth

`src/screens/NetWorth.tsx`, lazy-loaded with its own `src/networth.css`; phone: More > Net worth, desktop: Net worth in the sidebar. Spec: `.scratch/net-worth-tracker/spec.md` (redesign, and its visual target: `.scratch/net-worth-redesign/spec.md`); terms in `GLOSSARY.md`; balances only, `docs/adr/0002-net-worth-stores-balances-only.md`

## Overview and amounts

- What Brandon owns minus what's owed.
- Phone: Back to More and Search share a slim row (`.nw-top-bar`) above the title, so the title row has room for its three 44px buttons (6px apart) without "Net worth" wrapping at 375px.
- The header shows the number of open and Closed Accounts, Import from Fidelity (even with none), Hide amounts (once there are Accounts, tinted while hidden) and + (New account on desktop).
- The Radar card shows today's figure (34px phone, 40px desktop), change and chart, then the full-width `3M | 1Y | All` switch (`PERIODS[].shortLabel`, read out by `label`, touch areas at least 44px tall), Assets and Debts totals, and History starts.
- Debts reads "Debts · 37% ratio" (`debtRatioLabel` in `netWorth.ts`) when both are above zero.
- The separate Asset mix card (`KindBar`) shows the bar, names, percentages and the same masked or visible Asset subtotals as Accounts.
- It follows Accounts on phone and sits below the figure on desktop.
- Both percentages stay with Hide amounts on.
- Under the card: the needs-updating banner (below), then any Import from Fidelity message (`importNote`; under the empty state with no Accounts) and the reminder offer.
- With the reminder turned down, the Retirement group and its first Account show above the tab bar on a 390×844 phone;
- then a group per Kind (Retirement, Investments, Cash, Property, Debt) with its subtotal and one row per Account by name: name, where it's held · "Updated Nov 1" ("by <agent>" for an agent's Balance; "No balance yet"; "Out of date · Updated Sep 1", see below),
  - and the Balance with its 1-month change under it, right-aligned (`.nw-row-figures`; `accountMonthlyDelta`/`formatAccountDelta` in `netWorth.ts`: "+$2,180 (1M)", "-$620 (1M)", "$0 (1M)", from the Balance in force a month ago (`monthsBefore` in `src/lib/dates.ts`, shared with the chart's `periodStart`) to today's;
  - green (`--ok`) when it's good news, an Asset up or a Debt paid down, red when not, muted when flat; none for a Closed Account, one with no Balance a month ago, or no new Balance since (the stale Student loan)).
- Desktop: the figure, Asset mix, the needs-updating banner and the reminder offer on the left, grouped Accounts on the right.
- With no Accounts it invites adding the first one
- Amounts show cents only when there are some (`formatMoney`), and totals keep theirs, so the figure, tiles and subtotals always add up exactly.
- Dollar amounts appear only on this page: not on Today, in search results or in notifications
- Hide amounts (`src/lib/hideAmounts.ts`, pure, tested): an eye button beside + swaps every dollar figure for dots (`HIDDEN_AMOUNT` "••••", `shownMoney`): the figure, the change line's amount ("▲ •••• (+1.5%) · since Oct 26", `heroChange(…, hidden)`, and neither green nor red while hidden),
  - the Assets and Debts tiles, subtotals, row Balances and their 1-month changes ("•••• (1M)" in muted ink, read out as "1-month change hidden"),
  - the chart's gridline labels (`chartGeometry(…, { hidden })`) and readout (`pointLabel(…, hidden)`), and in the Account sheet the current Balance, the "This replaces…" hints and the Balance history.
- The line, the Kind bar and its percentages, names, dates and Out of date marks stay, and a hidden figure isn't red when negative.
- `Money` (`src/components/Money.tsx`) renders the dots hidden from screen readers with "Amount hidden" for them.
- The Update balance box still shows what's typed; a history entry's editor starts empty ("Unchanged"; left empty, the amount stays and only the day changes).
- The label says what a tap will do (`toggleLabel`: Hide amounts / Show amounts) and a status line announces "Amounts hidden" / "Amounts shown" after a tap.
- Remembered per device (`cc-networth-hidden` in localStorage, `readAmountsHidden`/`saveAmountsHidden` over `deviceFlag` in `src/lib/deviceFlag.ts`, which the reminder's Not now shares; try/catch: blocked storage opens showing amounts and the button still works; kept at sign-out like the theme); the page opens showing amounts unless they were last hidden

## Accounts and Balance history

- + opens `AccountSheet` (`src/components/AccountSheet.tsx`; Save writes the Account only when `accountChanged`) empty: Balance (optional) and its Date (today unless changed; a future day is refused), Name, Kind (chips), Held at, Update every (Month / 3 months / 6 months / Year; follows the Kind's default until picked, so Property starts at 6 months).
- Tapping a row opens it for that Account: its current Balance and when it was updated, Update balance and Date, the Balance history, then the same fields.
- A Balance on a day that already has one says "This replaces the Oct 1 balance of $X." first.
- Changing the Kind says first that its whole history moves to the other group, and across Assets and Debts that past Net worth changes (`kindChangeWarning`; Save becomes "Move and save").
- Balance history (`src/components/BalanceHistory.tsx`, in the Account sheet): the Account's Balances newest first (`balanceHistory`), the 5 newest then "Show all N balances": date, who recorded it ("You" or the agent, `recordedBy`) and the amount.
- Tapping one opens it in place: Amount and Date, Save, Delete, Cancel; each is saved at once, not with the sheet's Save.
- `correctBalance` checks it like `recordBalance` and makes it Brandon's; moved to another day, the old row is deleted (`deleteBalance` in `useNetWorth`) and any Balance on the new day replaced

## Chart

- Chart (`src/components/NetWorthChart.tsx`, inline SVG, no chart library; rules in `src/lib/netWorthChart.ts`, pure, tested): 100px tall on the phone, 114px on desktop.
- The line and marker match the soft fill fading down (an SVG `linearGradient`, `tone`: green for a rise, red for a fall, the text colour when flat or hidden) with light gridlines labelled in a right-hand gutter (`axisMoney`: "$812.4K"), start and end dates under it, and a marker on today.
- Points (`netWorthChart`): the start of the period, each day a Balance was recorded in it and today, each Net worth on that day (`netWorthHistory`, one pass over the ordered Balances using the same totals as `netWorthOn`), joined by straight lines and placed by date (`chartGeometry`).
- Periods (`PERIODS`): 3 months, 1 year (default, `DEFAULT_PERIOD`) and All; `periodStart` goes back 3 or 12 months clamped to a shorter month's end.
- No period starts before the first Balance or before the configured History start date (`historyStart`; with a shorter history 1 year and All match, and the line doesn't climb from $0); Balances recorded earlier than the start date still carry forward into it via `netWorthHistory`; "All" starts there; Balances of a deleted Account are ignored.
- Touching and dragging sideways (up-and-down still scrolls, `touch-action: pan-y`) or hovering reads the nearest point in place of the change line just above the chart ("Tue, Nov 24 · $812,400", `nearestPoint`/`pointLabel`; it covers that line rather than taking a row of its own), with a crosshair; arrow keys step through the points.
- With nothing before today (or a start date on/after today) it degrades to a single point and shows `chartEmptyMessage` instead.
- The change line (`netWorthChange`/`heroChange`): "▲ $12,400 (+1.5%) · since Oct 26" in green, "▼ $4,000 (-1%) · since …" in red, "No change · since …" in grey (`data-dir`; Light's green is deepened towards the text colour so the 13px line stays readable);
  - screen readers hear `changeLine`'s words instead ("Up $12,400 (1.5%) since Oct 26"; with Hide amounts on "Up, amount hidden (1.5%) since Oct 26", never the dots), the arrowed line itself being `aria-hidden` beside an `sr-only` copy of the words;
  - no percentage when the starting figure is zero or negative; the year when the start isn't this year.
- History start date (`src/lib/netWorthSettings.ts`, pure, tested; `src/components/NetWorthStartDateSheet.tsx`): stored in the single shared `NetWorthSettings` row (`id = "default"`), defaulting to `DEFAULT_NET_WORTH_START_DATE` (`2026-11-27`) when no row exists yet so history begins once all accounts were entered;
  - a "History starts" row at the bottom of the figure card (`startDateLabel`: "Nov 27" or "First balance") opens the sheet to pick any real day up to today (`checkStartDate`) or clear it back to the first Balance (`null`, written via `saveNetWorthSettingsRow` / `writeEither` through `useOptimisticList` and cached in `dataCache` part `netWorthSettings`);
  - demo mode starts cleared (`null`) so its 12-month history shows in full.

## Balances and reminders

- Rules (`src/lib/netWorth.ts`, pure, for the agent tools to reuse): `checkAccount` (name up to 100, unique among open Accounts ignoring case with the existing id on a clash, so a Closed Account's name can be reused and a Closed one renamed freely; one of `KINDS`; held at up to 100),
- `parseAmount` ("$268,400.50" or 268400.5, `$`/commas dropped; 0 to $1,000,000,000, at most 2 decimal places; a plain message otherwise),
- `recordBalance` (the Balance to write and the one it replaces that day, or why not: unknown Account, a date not a real day or in the future, a day on or after a Closed Account's closing date, a bad amount;
- `by` tags an agent and turns on the swing check: an agent's amount more than 25% and more than $1,000 (`SWING_SHARE`, `SWING_FLOOR`) from the Balance in force on that date, else the next later one, is refused with `needsConfirm` unless `confirm` is true, and the message never states that Balance; no check with no Balance yet or against zero, and never for Brandon's own),
- `balanceOn` (latest Balance on or before a day),
- `netWorthOn` (each Account at its Balance on the day, Assets minus Debts with a Debt entered as what's owed, groups and the bar's shares, added in whole cents; a Balance whose Account is gone is ignored), `balanceUpdated`
- Out of date (`freshness` in `netWorth.ts`): an Account whose latest Balance is more than 35, 100, 190 or 380 days old for a rhythm of 1, 3, 6 or 12 months (`rhythmOf`: its `updateEvery`, else `defaultRhythm`, monthly or 6 months for Property).
- It still counts toward Net worth at that Balance.
- Its row shows a clock marker with "Out of date · Updated Sep 1" on a line of its own under where it's held, so it's never cut off on the phone (only a long agent name after it is shortened) (`accountStatus`; an Account with no Balance yet gets the marker with "No balance yet");
- under the hero card, a full-width danger-tinted banner button (`.nw-needs-update`, at least 44px; a clock, the words and "Update →", never colour alone; a long name wraps onto a second line rather than being cut off, with the clock and "Update →" staying on one line; dims while pressed) names them (`staleBanner` in `netWorth.ts`): one Account as "Student loan out of date (2 mo)" (`staleAge`: "40d" under 45 days, "2 mo" under a year, then "1 yr") or "New loan has no balance yet", two or more as "2 accounts need updating".
- Tapping it opens that Account's sheet, or with several the one to do first: no Balance yet, then the oldest Balance, then by Kind and name.
- Recording a Balance moves it on to the next one, and it goes once none need updating (nothing shows when none do).
- A Closed Account is never Out of date (`freshness` 'closed') or counted
- Monthly reminder: while there are open Accounts and no open task (waiting counts as open) is titled "Update net worth", ignoring case (`offersReminder`), a card under the bar offers Remind me monthly / Not now.
- Remind me monthly adds an ordinary task through `useTasks().add` (App passes `tasks`/`add`; desktop `taskApi`): `reminderTask(today)`, "Update net worth" due the 1st of next month, `FREQ=MONTHLY;BYMONTHDAY=1` from its due date, no source, so it's moved, edited and deleted in Tasks like any other; the card then says "Added to Tasks: … due Tue, Dec 1".
- Not now is kept on the device (`cc-networth-reminder-off` in localStorage, `readReminderOff`/`saveReminderOff` in `netWorth.ts`, tested; survives sign-out like the theme)
- One Balance per Account per day: its id is `balanceId(account, date)`, so recording again replaces it.
- `saveBalanceRow` (`src/lib/netWorthRows.ts`, shared by `useNetWorth` and the MCP Lambda with the row-to-Account/Balance mapping `accountsFromRows`/`balanceFromRow`) tries create (update when it knows one) and, when the write is refused because another device created or deleted that row since (`existenceChanged`), the other one (`writeEither` in `src/lib/eitherWrite.ts`, as Settings' notification row does)

## Live lists

- Live lists saved on the device (`dataCache` parts `netWorthAccounts`, `netWorthBalances`, `netWorthSettings`; cleared at sign-out), changes shown at once and undone with the red message if saving fails (`useOptimisticList`, `src/lib/useNetWorth.ts`, started by the page); a new Account's first Balance is written once the Account has saved, so a failed add leaves no Balance behind.

### Demo and browser checks

- Demo: ten Accounts in every Kind with a Balance on the 1st of each of the last 12 months (`mockNetWorth`, `src/data/mockNetWorth.ts`), the latest brokerage one by an agent, the Student loan's stopping two months ago so it's Out of date, and Old checking Closed on the 15th five months ago.
- Browser check: `node scripts/net-worth-browser-check.mjs` against `VITE_DEMO=1 npm run dev` (`NET_WORTH_TEST_URL`; also covers the header's three buttons with at least 44px targets with the title on one line, the compact hero (short period switch, arrowed change line neutral while hidden, the Debts ratio, a separate Asset mix card) and Retirement above the fold at 390×844,
  - each row's 1-month change (good-news colours, none on the stale Student loan or a Closed row, right-aligned under the Balance at 375 and 390px, dots under Hide amounts),
  - Out of date, the needs-updating banner (its wording, a tap opening Student loan's sheet, or Old checking's with two to update, and recording Balances moving it on, then clearing it),
  - the rhythm picker, Remind me monthly making the task in Tasks, Not now kept after a reload, and Hide amounts: no `$` on the page or in a sheet, what stays, kept after a reload, and blocked storage; closing, reopening and deleting;
  - Import from Fidelity with the made-up file: a wrong file refused, the review's linked, matched and New account rows, placing one, a new Account with its Kind changed, a name clash holding Save, Ignore, Holdings, hidden amounts in the review, saving with the Fidelity file label on the row and in the history, and a second upload needing no setup with the ignored account listed;
  - Stop ignoring bringing it back into the open review; an Account's Fidelity link shown masked, Remove link asking first and keeping its Balances, and the next upload asking about it again;
  - Holdings: the section in the Account sheet, largest first and adding up, "Balance updated since", none without, an earlier day from the history, the correction warning and the Holdings gone after it, typing over a file's Balance, Hide amounts, the delete count, an upload's Holdings, phone and desktop in both themes)

## Import from Fidelity

- Import from Fidelity (spec `.scratch/fidelity-positions-upload/spec.md`, issues 01 and 02; `docs/adr/0003-holdings-kept-with-each-fidelity-file.md`): the header's Import from Fidelity button (upload icon, beside Hide amounts and +) opens a file picker for Fidelity's positions file (Positions page > download).
- The file is read in the browser (`file.text()`) and never uploaded, stored or logged.
- `readFidelityFile(text, fileName)` (`src/lib/fidelityFile.ts`, pure, tested with the made-up `src/lib/fixtures/fidelity-positions-made-up.csv`): CSV with quoted fields, an optional byte order mark and Windows line ends; the header (the first line with all the columns) found by name ignoring case and order (Account number, Account name, Symbol, Description, Quantity, Last price, Current value, Cost basis total; else `NOT_A_POSITIONS_FILE`, "This isn’t a Fidelity positions file, or Fidelity may have changed its layout. Nothing was saved.");
  - rows to the end of the table, the first line that is blank or too short to hold every column (rows end with an extra comma; legal text follows, with or without a blank line before it);
  - one `FidelityAccount` per account number (number, name, `holdings`, `total` in whole cents, `problem`: "Couldn’t read a value in this account", "Comes out negative", "Over the $1,000,000,000 limit for a balance");
  - a Holding is name (Description; "Pending activity" rows, counted in the total), symbol (trailing `*` dropped, may be ''), quantity, price, value (may be negative), cost basis, missing ones null (`$`, `+`/`-`, `--`, thousands commas);
  - `day` from the `"Date downloaded Nov-26-2026 …"` line wherever it is in the file, else the file name, else null.
- `maskNumber` shows "••0001".
- A wrong file or one dated after today shows a red line under the hero card (`.nw-import-note`) and opens nothing.

### Reviewing a file

- `FidelityReviewSheet` (`src/components/FidelityReviewSheet.tsx`): "Balances for Thu, Nov 26" (a date box when the file has no day; a future day refused, `checkUploadDay`),
  - then one row per readable Fidelity account: checkbox, name and "Fidelity ••0001", the new Balance, "Goes to <Account>" for a linked one or a Goes to select (New account, the `offeredAccounts` under "Your accounts": open, unlinked Retirement/Investments/Cash Accounts not picked on another row, and Ignore; a linked row can't be changed here);
  - on New account, Name and Kind fields (Retirement, Investments or Cash) pre-filled with Fidelity's name and `guessKind` (Retirement when the name contains 401, 403, IRA, Roth or HSA, Cash for Cash, else Investments, ignoring case), held at `NEW_ACCOUNT_HELD_AT` "Fidelity", the Kind's update rhythm;
  - `reviewErrors` refuses a checked new row whose name an open Account has (`checkAccount`'s message) or an earlier checked new row has ("Another new account here is called …"), in red on the row, holding Save until it's fixed or unchecked,
  - the change from the Balance in force that day ("+$2,327.05 since Nov 1", "No change", "First balance"), a "Large change" flag (`swings` from `netWorth.ts`: more than 25% and $1,000; a mark only), "Replaces your Nov 26 balance of $X", and an "N holdings" disclosure (`reviewHoldings`);
  - then Skipped (with the reason, incl. a linked Account Closed on or before the file's day, and one whose Kind was changed since to Property or Debt: "Roth IRA is a Property account now. Change its Kind, or remove its Fidelity link, to record it from a file"),
  - Not in this file (linked open Accounts the file doesn't mention; untouched) and Ignored (numbers whose link is `ignored`, left out of the rows, masked).
- Save N balances / Cancel.
- Hide amounts turns every figure and quantity into dots.

### Upload rules

- Rules in `src/lib/fidelityUpload.ts` (pure, tested): `planUpload(file, day, { accounts, balances, links, today })` → rows, skipped, notInFile, ignored; `Choice` is `{ to: 'account', accountId }`, `{ to: 'new', name, kind }` or `{ to: 'ignore' }`, each with `checked`;
  - `initialChoices` (linked: checked; unlinked: an offered Account with the same name ignoring case, else New account, both checked);
  - `choose(…, destination)` (an Account or New account checks, Ignore unchecks; an Account not offered, or any change to a linked row, is refused), `editNew` (name or a linkable Kind) and `toggle` (Ignore can't be checked); `rowView`;
  - `uploadWrites` (in order per row: a checked New account's Account (`createAccount`, random id from `newId`, so no Account id carries a number; an unchecked one writes nothing), the link when new or changed (Account, ignored or Fidelity's name), `exists` when a row with that number is there;
  - Ignore writes only `{ id, ignored: true, name }`, checked or not, with no Account or Balance; a row `reviewErrors` refuses writes nothing;
  - per checked row the Balance from `recordBalance` with `by: FIDELITY_FILE` and `confirm: true`, so no swing check;
  - then, for every other Fidelity account in the file with a link record (ignored, skipped, unchecked), a name-only link write when Fidelity's name changed, `UploadPlan.file`);
  - `savedMessage(outcome, day, today)` ("Updated 3 accounts from Fidelity · Nov 26", counting only the Balances that saved, or "Remembered your choices · no balances recorded" when there were none to record; none when something failed and nothing was recorded, the red message having said what), shown under the hero card once every row has settled.
  - `linkedAccount`: a link to a deleted Account counts as no link.
- `useNetWorth().importFidelity(writes)` hands its writes to `saveUpload(writes, saves)` (`src/lib/fidelitySave.ts`, pure, tested with the writes passed in; the demo passes in-memory ones), which saves each row on its own, every row's first write going out at once in the review's order: a new Account (`add “…”`; when it fails, nothing else for the row), then the link (`saveLinkRow` in `netWorthRows.ts`, create or update then the other), then its Holdings, then the Balance, each once the one before has saved;
  - a failure is named in the red message ("save the Fidelity link for “401k”", "save the balance for …", by `uploadLabel`/`fidelityAccountLabel` in `fidelityLinks.ts`: the Account's name, else Fidelity's, never the number) and the other rows stand.
- It resolves to an `UploadOutcome` (`planned`, `recorded`, `failed` row numbers) for `savedMessage`.

### Fidelity links

- Links are a live list saved on the device (`dataCache` part `fidelityLinks`, cleared at sign-out); deleting an Account deletes its link after the Account.
- A Balance from a file reads "Updated Nov 26 · Fidelity file" on the row (`balanceUpdated`) and "Fidelity file" in the history (`recordedBy`); `get_net_worth` reports it as `recordedBy`.
- `FIDELITY_FILE` is reserved: `agentName` and `scripts/new-agent-key.sh` refuse "Fidelity file" (any case or spacing, `isFidelityFileName`).
- Changing a link (issue 03; `src/lib/fidelityLinks.ts`, pure, tested): a linked Account's sheet (open or Closed) has a Fidelity link section (`src/components/FidelityLinkSection.tsx`, above Close and Delete): Fidelity's name and "Fidelity ••0001" (`accountLink`, `linkLabel`), and Remove link…, which asks first inline (`removeLinkMessage`: "The next Fidelity file will ask where … goes. 401k and its balances stay as they are.", Keep it / Remove link); an unlinked Account shows nothing.
- In the review, each Ignored account has Stop ignoring.
- Both delete the `FidelityLink` row through `useNetWorth().removeLink(link)` (at once, not with the sheet's Save; shown at once and put back with the red message if it fails, "remove the Fidelity link for “401k”" / "stop ignoring “RHRP®”"); the Account, its Balances and their "Fidelity file" labels are untouched.
- The next upload plans that number as unlinked, so the Account is offered again; an open review replans from the live links at once, and `initialChoices(plan, context, made)` keeps the choices already made, giving only the returning row its start (a matching name, else New account).
- Demo mode links the made-up file's brokerage (`Z00000001`) to Brokerage (`mockFidelityLinks`)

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
- Demo (`mockNetWorth().holdings`): the 401k's last two Balances and the brokerage's from last month are "Fidelity file" with Holdings (the brokerage has an agent's Balance since)

## Agent access and Closed Accounts

- Agents record Balances with the MCP `record_balance` tool (its own key permission, off by default; see `mcp.md`).
- It never returns an amount; the page shows its Balances "by <agent>" on the row and in the history (`balanceUpdated`, `recordedBy`)
- Close, reopen and delete (issue 04): Closed (`isClosed(account, day)`: `closedOn` set and the day on or after it) means it counts as nothing from its closing day; earlier days are unchanged, so its Balances stay in the history and the chart (`netWorthOn` leaves it out of the groups, subtotals and totals from then; `netWorthChart` adds the closing day as a point, so closing a 401k and recording its amount on an IRA the same day leaves the line level).
- The sheet's Close account… opens a Closing date (today unless changed) with Close account / Keep it open; `checkClose` refuses a future day and one on or before a Balance the Account has ("… has a balance on Nov 1. Close it after its last balance, or delete that balance first.").
- A Closed Account's sheet says "Closed Oct 15. It counts as nothing from then on…", offers "Add an earlier balance" with its Date starting on (and capped at) the day before it closed, and Reopen account (`checkReopen`: refused with a plain message while another open Account has its name).
- Close and Reopen are saved at once and write only `closedOn` (`setClosed` in `useNetWorth`).
- Closed Accounts sit in a collapsed Closed list (native `details`) under the groups, most recently closed first (`closedAccounts`), each row the name, where it's held, Kind and "Closed Sep 15" (`closedLine`), no amount; tapping one opens its sheet.
- Delete account (every Account's sheet) asks first (`ConfirmDeleteSheet`, `deleteAccountMessage`: "Old 401k and its 12 balances will be deleted. Your Net worth chart will change on every day they counted…", counting days of Holdings too), then `deleteAccount` deletes the Account row and, once that has saved, its Balances, Holdings and Fidelity link (a failed delete puts the Account back with the red message)
- Agents with the `get_net_worth` permission (also off by default) read the figures in one call: Net worth today, Assets, Debts, totals by Kind, each open Account with its Balance, date, who recorded it and Out of date, the Closed Accounts and month-end history, and on request each open Account's newest Holdings (see `mcp.md`).
- It's the only way an agent sees an amount, so Settings labels it "Read net worth figures and holdings" beside "Record net worth balances (no amounts shown)"
