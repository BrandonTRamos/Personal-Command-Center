# Fidelity positions upload

**Status:** done (issues 01–05 built in PR #68)

Terms in capitals (Net worth, Account, Kind, Balance, Holding, Out of date, Closed) are defined in `GLOSSARY.md`. Keeping Holdings follows `docs/adr/0003-holdings-kept-with-each-fidelity-file.md`, which changes `docs/adr/0002-net-worth-stores-balances-only.md` in part. This builds on the Net worth tracker (`.scratch/net-worth-tracker/spec.md`) and replaces two lines of its Out of Scope list: what is inside an investment account, and uploading Fidelity's positions file.

## Problem Statement

Most of Brandon's Accounts are at Fidelity: nine of them, the 401k included. Keeping their Balances current means opening each one in Fidelity and typing its figure into the Net worth page. Fidelity has no API for retail customers, and whether a read-only connection (SnapTrade) will be approved and will cover the 401k is still unknown.

Fidelity's website does offer one download, the positions file, that lists every account with every Holding in it and each one's dollar value. It covers all nine accounts in one file, and nothing in the app can read it.

## Solution

An "Import from Fidelity" button on the Net worth page takes that file.

- **One upload updates every Fidelity Account.** Each Fidelity account's Holdings are added up into one Balance for the day the file was downloaded.
- **A review comes first.** The app lists each Fidelity account with its new Balance and the change, a checkbox beside each. Nothing is saved until Brandon confirms.
- **Links are remembered.** The first time, Brandon says which Account each Fidelity account goes to: an existing one, a new one, or none. The app remembers by Fidelity account number.
- **Holdings are kept.** Each upload also keeps what every Account held that day, shown in the Account's sheet. Net worth is still added up from Balances.
- **Agents.** An agent that may read Net worth figures can also ask for Holdings.
- **Privacy.** The file is read on the device and never stored or sent anywhere. Only the Balances, the Holdings and the account links are saved.

## User Stories

### Uploading

1. As Brandon, I want to pick Fidelity's positions file on the Net worth page, so that one download updates all my Fidelity Accounts.
2. As Brandon, I want the file read on my device and not kept, so that a file listing all my accounts never sits on a server.
3. As Brandon, I want the Balances recorded for the day the file says it was downloaded, so that uploading it a day late doesn't put the figures on the wrong day.
4. As Brandon, I want an older file to fill in that earlier day, so that I can add history from files I already have.
5. As Brandon, I want a second file for the same day to replace the first, so that a re-download doesn't leave two figures.
6. As Brandon, I want a file dated in the future refused, so that the history holds only real readings.
7. As Brandon, I want a file that isn't a Fidelity positions file refused with a plain reason and nothing saved, so that a wrong file can't damage my figures.

### The review

8. As Brandon, I want to see each Fidelity account, the Account it goes to, its new Balance and the change before anything is saved, so that I can catch a mistake.
9. As Brandon, I want a checkbox on each Fidelity account, all checked to start, so that I can leave one out this time.
10. As Brandon, I want each account's Holdings listed under it in the review, so that I can see what the Balance is made of.
11. As Brandon, I want an account to go in whole or not at all, so that its Balance always matches what Fidelity shows.
12. As Brandon, I want the review to say when a Balance replaces one already recorded that day, so that I know what I'm overwriting.
13. As Brandon, I want an unusually large change marked, so that a broken file doesn't slip through.
14. As Brandon, I want an account that can't be read, or that comes out negative, flagged and skipped while the others save, so that one bad account doesn't block the rest.
15. As Brandon, I want Fidelity's "Pending activity" row counted, so that the Balance matches Fidelity's own total.

### Links

16. As Brandon, I want to choose where each Fidelity account goes the first time (an existing Account, a new one, or none), so that the file's accounts line up with mine.
17. As Brandon, I want that choice remembered by Fidelity account number, so that later uploads need no setup and a renamed account still matches.
18. As Brandon, I want a new Account pre-filled with Fidelity's name, "Fidelity" as where it's held and a guessed Kind that I can change, so that setting up nine accounts takes a minute.
19. As Brandon, I want one Fidelity account to go to exactly one Account, so that each Account's history and Holdings stay clean.
20. As Brandon, I want a Fidelity account I chose to ignore left out of later reviews but listed where I can bring it back, so that the choice isn't permanent.
21. As Brandon, I want a linked Account that's missing from a file listed as "Not in this file" and left alone, so that nothing is Closed or zeroed for me.
22. As Brandon, I want a Fidelity account the app hasn't seen asked about in the review, so that a new account isn't silently dropped.
23. As Brandon, I want the Account's sheet to show its Fidelity link with the number masked, and to let me remove it, so that I can fix a wrong link.
24. As Brandon, I want a Closed Account skipped for a file dated on or after its closing day, so that it keeps counting as nothing.

### Holdings

25. As Brandon, I want each upload to keep what every Account held that day (name, symbol, quantity, price, value and cost basis), so that I can see what's inside an Account.
26. As Brandon, I want an Account's sheet to list its Holdings largest first, with value, share of the Account and total gain or loss, so that I see what it's made of.
27. As Brandon, I want the Holdings to carry their own date, so that I know how old they are when I've typed a newer Balance since.
28. As Brandon, I want every day's Holdings kept, and to open an earlier day's from the Balance history, so that I can look back.
29. As Brandon, I want a day's Holdings always to add up to that day's Balance, so that the two never disagree.
30. As Brandon, I want to be told before a change removes Holdings (correcting or deleting that Balance, or typing over it), so that I don't lose them by accident.
31. As Brandon, I want Hide amounts to cover Holdings' quantities, values and gains, and the review, so that the page stays safe on a shared screen.
32. As Brandon, I want a Balance from a file labelled "Fidelity file" on the row and in the history, so that I know where the figure came from.

### Agents

33. As an agent that may read Net worth figures, I want to ask for each Account's latest Holdings with their date, so that I can answer questions about what Brandon holds.
34. As Brandon, I want Holdings left out unless the agent asks, so that an ordinary Net worth read stays small.
35. As Brandon, I want no agent ever given a Fidelity account number, and no agent able to upload a file, so that those stay with me.
36. As Brandon, I want an agent's Balance recorded over a file's Balance for the same day to drop that day's Holdings, so that Holdings never disagree with the Balance.

### Demo

37. As Brandon, I want demo mode to have made-up Holdings and to accept a made-up file, so that the upload can be looked at and tested without my real figures.

## Implementation Decisions

### Build order

Five issues under `issues/`, each deployable and useful without the ones after it.

1. **Upload a Fidelity file to Accounts Brandon already has** (01): reading the file, the review, linking each Fidelity account to an existing Account, saving, the "Fidelity file" label.
2. **New Accounts and Ignore from the review** (02, needs 01): making an Account from a Fidelity account, and leaving one out for good.
3. **Change a Fidelity link** (03, needs 02): the link in the Account sheet, removing it, bringing back an ignored account.
4. **Holdings** (04, needs 01): kept with each upload, shown in the Account sheet and the Balance history, removed with their Balance.
5. **An agent reads Holdings** (05, needs 04).

04 can be built alongside 02 and 03.

### The file

Facts from Brandon's file of 2026-11-26 (`Portfolio_Positions_Nov-26-2026.csv`), which is not committed; tests use a made-up file in the same shape.

- A header row of 16 columns: Account number, Account name, Symbol, Description, Quantity, Last price, Last price change, Current value, Today's gain/loss dollar, Today's gain/loss percent, Total gain/loss dollar, Total gain/loss percent, Percent of account, Cost basis total, Average cost basis, Type.
- One row per Holding. Rows end with an extra comma, so they have one more field than the header. The file may start with a byte order mark.
- Money is written like `$4172.36`, `+$148.50`, `-$187.40` (made-up amounts in the file's shape); `--` and an empty field mean none. Accept thousands commas too.
- Cash rows (`SPAXX**`, `CORE**`, `USD***`) have no quantity, price or cost basis, only a value. One row (the RHRP account) has no symbol.
- Account names can carry marks such as `®`.
- After the rows: a blank line, quoted paragraphs of legal text, and a last line `"Date downloaded Nov-26-2026 10:05 p.m ET"`.
- The file name carries the same date.

Rules:

- **It is a Fidelity positions file** when the header has the columns Account number, Account name, Symbol, Description, Quantity, Last price, Current value and Cost basis total, found by name, in any order, with others ignored. Otherwise nothing is saved and the message says the file isn't one, or that Fidelity may have changed it.
- **The day** is the date on the "Date downloaded" line, as written (the app's timezone is Eastern, as Fidelity's line is). Without that line, the date in the file name. With neither, the review asks for the day. A day after today is refused.
- **A Fidelity account** is the rows sharing an account number. Its Balance is the sum of its rows' Current value, added in whole cents.
- **A Holding** is one row: name (Description), symbol (without Fidelity's trailing `*` marks; may be empty), quantity, price, value and cost basis; quantity, price and cost basis may be missing.
- **Pending activity** rows count toward the Balance and are kept as a Holding. A single Holding's value may be negative.
- **An account is flagged and skipped** when any of its rows has no readable Current value, or its total is negative or over the Balance limit. The others are unaffected.

### Links

- A link record joins one Fidelity account number to one Account, or marks the number as ignored. It also keeps Fidelity's name for the account, refreshed on each upload.
- One Fidelity account, one Account: an Account with a link isn't offered to another Fidelity account. Only open Accounts of Kind Retirement, Investments or Cash can be linked.
- An unlinked Fidelity account starts on an existing unlinked Account whose name matches ignoring case, else on "New account".
- **A new Account** is pre-filled: Fidelity's name, held at "Fidelity", and a Kind guessed from the name: Retirement when it contains 401, 403, IRA, Roth or HSA; Cash when it contains Cash; otherwise Investments. Name and Kind can be changed in the review, and the existing Account checks apply (a name already used by an open Account is refused there).
- A link whose Account has been deleted counts as no link. Deleting an Account deletes its link.
- The number is shown masked to its last four characters ("Fidelity ••1234"). It is stored in full, is part of the saved copy on the device (cleared at sign-out), and never appears in search, a notification, a log or any agent tool's result.

### The review

A sheet (dialog on desktop) opened by picking a file. Top to bottom:

- The day the Balances are for ("Balances for Thu, Nov 26").
- One row per Fidelity account in the file that isn't ignored: a checkbox (checked), Fidelity's name and masked number, where it goes (the linked Account's name, or a choice of New account / an existing unlinked Account / Ignore), the new Balance, and the change from the Balance in force on that day ("+$1,240 since Nov 1", "No change", "First balance"). A row can be opened to list its Holdings.
- Marks on a row: "Replaces your Nov 26 balance of $X" when one is recorded for that day; "Large change" when the new Balance differs from the one compared against by more than 25% and more than $1,000 (the swing check's limits, as a mark only, never a refusal).
- Skipped rows, with no checkbox and the reason: couldn't be read, comes out negative, or its Account is Closed on or before the file's day.
- "Not in this file": linked open Accounts the file doesn't mention.
- Ignored Fidelity accounts, at the bottom.
- "Save N balances" and Cancel. Hide amounts applies to every dollar figure and quantity in the sheet.

Saving, per checked row: the Account when it's new, then the link, then the Balance, through the existing recording rule with the file's day and "Fidelity file" as who recorded it. An unchecked row saves nothing, but a link chosen on it (including Ignore) is still remembered. Rows are saved independently: one that fails is named in the existing red message and the rest stand. Afterwards the page says "Updated 9 accounts from Fidelity · Nov 26".

### Who recorded it

- A Balance from a file carries the recorder "Fidelity file". The row reads "Updated Nov 26 · Fidelity file" and the Balance history says "Fidelity file" where it says "You" or an agent's name.
- No swing check applies to a file; the review's mark stands in for it.
- "Fidelity file" is reserved: an agent key can't be given that name (ignoring case).
- Correcting such a Balance by hand makes it Brandon's, as correcting an agent's does today.
- `get_net_worth` reports "Fidelity file" as `recordedBy`.

### Holdings

- A day's Holdings for an Account are stored as one record of their own, with the same id as that day's Balance, the list of Holdings and the total they add up to. They are not put on the Balance itself: every Balance loads with the page, and Holdings history would grow that load with every upload.
- **The rule that ties them together:** a Holdings record counts only when a Balance with its id exists, was recorded by "Fidelity file", and its amount equals the record's total. A record that fails this is treated as absent everywhere. So a Balance corrected by hand, typed over, or recorded over by an agent loses its Holdings at once, whatever happens to the record itself; the record is then deleted as tidying. No sweep for leftovers is needed.
- An upload writes a row's Holdings record before its Balance.
- **Shown in the Account sheet:** a "Holdings" section headed with their day ("Holdings · Nov 26"), from the Account's newest Balance that has Holdings. When the Account's latest Balance is newer, it says so ("Balance updated since"). Each Holding: name and symbol, quantity, value, share of the Account, and total gain or loss (value minus cost basis, shown only when the cost basis is known and above zero). Largest value first.
- **Earlier days:** a Balance history entry recorded by "Fidelity file" can be opened to show that day's Holdings.
- **Warnings:** correcting or deleting a Balance that has Holdings says first that its Holdings will be removed. Typing a Balance on a day that has one from a file adds that to the existing "This replaces…" line.
- Holdings are loaded when a sheet needs them, not with the page. The newest set per Account is saved on the device with the rest of the Net worth data, so the sheet shows it at once and offline.
- Deleting an Account deletes its Holdings records with its Balances.
- Hide amounts swaps quantities, values and gains for dots; names, symbols and shares stay.
- Holdings are not searched and never appear outside the Net worth page.
- `record_balance` over a file's Balance for the same day deletes that day's Holdings record after recording.

### Agent tool

- `get_net_worth` gains an optional `holdings` argument (true or false, default false). With true, each open Account in `accounts` gains `holdings`: `{ date, items: [{ name, symbol, quantity, price, value, costBasis }] }` from its newest Balance that has Holdings, or null. Missing values are null.
- It uses the same permission, so a key that can already read Net worth figures needs no replacement.
- No Fidelity account number or link appears in any tool's result. No tool uploads a file.

### Schema and infrastructure

- Two new models in the data schema, for the signed-in user and the agent function: one for links (id = the Fidelity account number) and one for a day's Holdings (id = the Balance's id).
- Two more DynamoDB tables at this size cost well under a cent a month. No new functions, schedules, secrets or outside services.
- The agent function reads Holdings only for `get_net_worth` with `holdings: true`, and deletes a record only when `record_balance` replaces a file's Balance. It never reads links.

### Modules

Logic stays in pure modules with no DOM or AWS imports, as the Net worth rules are:

- **Reading the file.** Text in; the day, the Fidelity accounts with their Holdings and totals, and per-account problems out; or a refusal.
- **Planning the upload.** The read file, the Accounts, Balances, links and today in; the review's rows, marks and lists out. Then the review's choices in; the Accounts, links, Holdings records and Balances to write out.
- **Holdings rules.** Whether a record counts for a Balance, the Account sheet's list (order, shares, gains) and the warnings' wording.

### Docs

- `AGENTS.md`, `docs/architecture.html`, `docs/architecture.svg` (two new tables) and `CHANGELOG.md` are updated with each piece. `docs/security.md` gains a note that Fidelity account numbers are stored, where they can appear, and that the file is read on the device.

## Testing Decisions

Test what a caller can observe: what a file reads as, what the review shows, what gets written, a refusal and its wording.

1. **Reading the file.** A made-up file in the real one's shape: every account and total, cash rows, a row with no symbol, signs and `--`, the trailing comma, a byte order mark, the legal text, the day from the last line and from the file name, a pending-activity row, a negative Holding in a positive account; each refusal and each flagged account.
2. **Planning the upload.** First upload with nothing linked, a later one fully linked, a name match, the Kind guess, a new Account's name clash, an ignored account, "Not in this file", a Closed Account, a same-day replacement, the large-change mark at its edges, an older file, an unchecked row, and the writes in order.
3. **Holdings rules.** A record counting and not counting (no Balance, another recorder, a different amount), the list's order, shares and gains, hidden amounts, the warnings.
4. **The agent endpoint.** `get_net_worth` with and without `holdings`, the newest set per Account, null where there is none, a record that no longer counts left out, no account number anywhere in a result, `record_balance` over a file's Balance removing its Holdings.
5. **The page in a browser, in demo mode.** The Net worth browser check gains: picking a made-up file, the review, a new Account, ignoring one, saving, the label on the row, the Holdings in the sheet and in the history, a correction's warning, Hide amounts in the review and the Holdings list, a wrong file refused; phone and desktop widths in both themes.

Prior art: the Outlook calendar file's parsing tests, the Net worth rule tests, the agent tool tests and `scripts/net-worth-browser-check.mjs`.

## Out of Scope

- Files from other brokers or banks.
- Repricing Holdings between uploads, and any market data feed.
- A view across Accounts (such as everything held in one fund) and allocation charts. The records kept here allow them later.
- Leaving single Holdings out of an upload, a Holding as its own Account, and two Fidelity accounts combined into one Account.
- Transactions, deposits and withdrawals, lots and today's gain or loss.
- Agents uploading files or seeing Fidelity account numbers.
- A SnapTrade or Plaid connection. Issue 08 of the Net worth tracker stays open as it is.
- Closing an Account because it's missing from a file.

## Further Notes

- **What Brandon's file holds:** nine accounts, the 401(k) and the RHRP account included; he counts all nine toward Net worth and will set the RHRP's Kind himself.
- **If SnapTrade works later**, it records Balances under its own name through the same rules, and could keep Holdings the same way.
- **Getting the file:** on Fidelity's website, the Positions page's download button. Fidelity's phone app doesn't offer it, so uploads will mostly come from a computer, though the button works on both.
