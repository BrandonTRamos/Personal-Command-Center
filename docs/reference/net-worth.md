# Net worth

`src/screens/NetWorth.tsx`, lazy-loaded with its own `src/networth.css`; phone: More > Net worth, desktop: Net worth in the sidebar. Spec: `.scratch/net-worth-tracker/spec.md` (redesign, and its visual target: `.scratch/net-worth-redesign/spec.md`); terms in `GLOSSARY.md`; balances only, `docs/adr/0002-net-worth-stores-balances-only.md`

See [Import from Fidelity and Holdings](net-worth-fidelity.md) for file privacy, review, links and how edits affect Holdings.

## Overview and amounts

- What Brandon owns minus what's owed.
- Header: Import from Fidelity and +, with Back and Search too on the phone.
- The figure, change line, chart, period switch and Assets and Debts sit on the page, not in a card, on both layouts. Under them come the banner and the reminder, then a card for each Kind with its name and subtotal above it. On desktop the Kinds are the right column.
- Hide amounts is on the total's line. The total's cents are smaller and quieter (`TotalMoney` in `src/components/Money.tsx`), and screen readers get the amount in one piece.
- Assets and Debts are one bar (`.nw-balance`) over their two figures, with the Debt ratio beside Debts ("Debts, 39%").
- See `NetWorth` and `KindBar` in `src/screens/NetWorth.tsx` for the order on each layout.
  Import stays available even without Accounts.
  The total is 44px on both layouts (`--size-total`). The period switch shows `PERIODS[].shortLabel` and announces `label`.
- Keep Asset mix percentages and the Debt ratio visible when masked (`debtRatioLabel` in `src/lib/netWorth.ts`, only when both totals are positive).
  With no Accounts, put `importNote` under the empty state.
- With the reminder declined, Retirement and its first Account must fit above the tab bar at 390×844.
- See `KINDS` in `src/lib/netWorth.ts` for group order and `AccountRowButton` for rows by name.
  Keep the monthly change right-aligned below the Balance (`.nw-row-figures`, `accountMonthlyDelta` / `formatAccountDelta`).
  Compare today's Balance with the one in force a month ago (`monthsBefore` in `src/lib/dates.ts`, shared with `periodStart`).
- Use green (`--nw-good`) for an Asset increase or Debt reduction, red for the reverse and muted text for no change.
  Omit the delta for a Closed Account, one with no Balance a month ago, or no new Balance since (the stale Student loan).
- Amounts show cents only when there are some (`formatMoney`), and totals keep theirs, so the figure, tiles and subtotals always add up exactly.
- Dollar amounts appear only on this page: not on Today, in search results or in notifications
- Hide amounts (`src/lib/hideAmounts.ts`, pure, tested): an eye button beside the total swaps every dollar figure for dots (`HIDDEN_AMOUNT` "••••", `shownMoney`): the figure, the change line's amount ("Up •••• (1.5%) since Oct 26", `heroChange(…, hidden)`, and neither green nor red while hidden),
  - Assets, Debts, subtotals, row Balances and their 1-month changes ("•••• (1M)" in muted ink, read out as "1-month change hidden"),
  - the chart's gridline labels (`chartGeometry(…, { hidden })`) and readout (`pointLabel(…, hidden)`), and in the Account sheet the current Balance, the "This replaces…" hints and the Balance history.
- The line, both bars and their percentages, names, dates and Out of date marks stay. The page's markup holds no amount while they're hidden.
- `Money` (`src/components/Money.tsx`) renders the dots hidden from screen readers with "Amount hidden" for them.
- The Update balance box still shows what's typed; a history entry's editor starts empty ("Unchanged"; left empty, the amount stays and only the day changes).
- The label says what a tap will do (`toggleLabel`: Hide amounts / Show amounts) and a status line announces "Amounts hidden" / "Amounts shown" after a tap.
- Remembered per device (`cc-networth-hidden` in localStorage, `readAmountsHidden`/`saveAmountsHidden` over `deviceFlag` in `src/lib/deviceFlag.ts`, which the reminder's Not now shares; try/catch: blocked storage opens showing amounts and the button still works; kept at sign-out like the theme); the page opens showing amounts unless they were last hidden

## Accounts and Balance history

- Tap `+` to open `AccountSheet`.
  See `src/components/AccountSheet.tsx` for add and edit fields.
  Only write the Account when `accountChanged`.
  The initial Balance is optional.
  Its date defaults to today and cannot be in the future.
  Rhythm follows Kind until explicitly picked (Property starts at 6 months).
- A Balance on a day that already has one says "This replaces the Oct 1 balance of $X." first.
- Changing the Kind says first that its whole history moves to the other group, and across Assets and Debts that past Net worth changes (`kindChangeWarning`; Save becomes "Move and save").
- Balance history (`src/components/BalanceHistory.tsx`, in the Account sheet): the Account's Balances newest first (`balanceHistory`), the 5 newest then "Show all N balances": date, who recorded it ("You" or the agent, `recordedBy`) and the amount.
- Tapping one opens it in place: Amount and Date, Save, Delete, Cancel; each is saved at once, not with the sheet's Save.
- `correctBalance` checks it like `recordBalance` and makes it Brandon's; moved to another day, the old row is deleted (`deleteBalance` in `useNetWorth`) and any Balance on the new day replaced

## Chart

- Chart (`src/components/NetWorthChart.tsx`, inline SVG, no chart library; rules in `src/lib/netWorthChart.ts`, pure, tested): 150px tall on the phone, 200px on desktop.
- The line has a sixth of its own height free above and below, and gridlines only at round amounts inside that, at least two (`chartGeometry`). Their amounts are at the side (`axisMoney`).
  Match `tone` to direction, using text colour for flat or hidden.
- Points (`netWorthChart`): the start of the period, each day a Balance was recorded in it and today, each Net worth on that day (`netWorthHistory`, one pass over the ordered Balances using the same totals as `netWorthOn`), joined by straight lines and placed by date (`chartGeometry`).
- Periods (`PERIODS`): 3 months, 1 year (default, `DEFAULT_PERIOD`) and All; `periodStart` goes back 3 or 12 months clamped to a shorter month's end.
- No period starts before the first Balance or before the configured History start date (`historyStart`; with a shorter history 1 year and All match, and the line doesn't climb from $0); Balances recorded earlier than the start date still carry forward into it via `netWorthHistory`; "All" starts there; Balances of a deleted Account are ignored.
- Touching and dragging sideways (up-and-down still scrolls, `touch-action: pan-y`) or hovering reads the nearest point in place of the change line just above the chart ("Tue, Nov 24 · $812,400", `nearestPoint`/`pointLabel`; it covers that line rather than taking a row of its own), with a crosshair; arrow keys step through the points.
- With nothing before today (or a start date on/after today) it degrades to a single point and shows `chartEmptyMessage` instead.
- Change line (`netWorthChange` / `heroChange`): see `data-dir` in `src/networth.css`.
  It reads "Up $12,400 (1.5%) since Oct 26", with only the change coloured.
  Screen readers get `changeLine` through `sr-only`, which says "amount hidden" instead of dots.
  - no percentage when the starting figure is zero or negative; the year when the start isn't this year.
- History start date (`src/lib/netWorthSettings.ts`, pure, tested; `src/components/NetWorthStartDateSheet.tsx`): stored in the single shared `NetWorthSettings` row (`id = "default"`), defaulting to `DEFAULT_NET_WORTH_START_DATE` (`2026-11-27`) when no row exists yet so history begins once all accounts were entered;
  - a 44px calendar button beside the period switch, named with its value (`startDateLabel`: "History starts: Nov 27" or "History starts: First balance"), opens the sheet to pick any real day up to today (`checkStartDate`) or clear it back to the first Balance (`null`, written via `saveNetWorthSettingsRow` / `writeEither` through `useOptimisticList` and cached in `dataCache` part `netWorthSettings`);
  - demo mode starts cleared (`null`) so its 12-month history shows in full.

## Balances and reminders

- Rules (`src/lib/netWorth.ts`, pure, for the agent tools to reuse): `checkAccount` (name up to 100, unique among open Accounts ignoring case with the existing id on a clash, so a Closed Account's name can be reused and a Closed one renamed freely; one of `KINDS`; held at up to 100),
- `parseAmount` ("$268,400.50" or 268400.5, `$`/commas dropped; 0 to $1,000,000,000, at most 2 decimal places; a plain message otherwise),
- `recordBalance` (the Balance to write and the one it replaces that day, or why not: unknown Account, a date not a real day or in the future, a day on or after a Closed Account's closing date, a bad amount; `by` tags an agent and turns on the swing check: an agent's amount more than 25% and more than $1,000 (`SWING_SHARE`, `SWING_FLOOR`) from the Balance in force on that date, else the next later one, is refused with `needsConfirm` unless `confirm` is true, and the message never states that Balance; no check with no Balance yet or against zero, and never for Brandon's own),
- `balanceOn` (latest Balance on or before a day),
- `netWorthOn` (each Account at its Balance on the day, Assets minus Debts with a Debt entered as what's owed, groups and the bar's shares, added in whole cents; a Balance whose Account is gone is ignored), `balanceUpdated`
- Out of date (`freshness` in `netWorth.ts`): an Account whose latest Balance is more than 35, 100, 190 or 380 days old for a rhythm of 1, 3, 6 or 12 months (`rhythmOf`: its `updateEvery`, else `defaultRhythm`, monthly or 6 months for Property).
- It still counts toward Net worth at that Balance.
- Its row shows a clock marker with "Out of date · Updated Sep 1" on a line of its own under where it's held, so it's never cut off on the phone (only a long agent name after it is shortened) (`accountStatus`; an Account with no Balance yet gets the marker with "No balance yet");
- `staleBanner` in `netWorth.ts` names one Account with age or missing Balance, otherwise gives a count.
  `staleAge` switches from days to months at 45 days and years at one year.
  It is amber (`--high`), like the mark on an Out of date row.
  Keep `.nw-needs-update` full width, at least 48px, with text and clock alongside colour.
  Wrap long names without breaking the clock or Update action.
  Dim on press.
- Tapping it opens that Account's sheet, or with several the one to do first: no Balance yet, then the oldest Balance, then by Kind and name.
- Recording a Balance moves it on to the next one, and it goes once none need updating (nothing shows when none do).
- A Closed Account is never Out of date (`freshness` 'closed') or counted
- Monthly reminder: while there are open Accounts and no open task (waiting counts as open) is titled "Update net worth", ignoring case (`offersReminder`), a card under the banner offers Remind me monthly / Not now.
- Remind me monthly adds an ordinary task through `useTasks().add` (App passes `tasks`/`add`; desktop `taskApi`): `reminderTask(today)`, "Update net worth" due the 1st of next month, `FREQ=MONTHLY;BYMONTHDAY=1` from its due date, no source, so it's moved, edited and deleted in Tasks like any other; the card then says "Added to Tasks: … due Tue, Dec 1".
- Not now is kept on the device (`cc-networth-reminder-off` in localStorage, `readReminderOff`/`saveReminderOff` in `netWorth.ts`, tested; survives sign-out like the theme)
- One Balance per Account per day: its id is `balanceId(account, date)`, so recording again replaces it.
- `saveBalanceRow` (`src/lib/netWorthRows.ts`, shared by `useNetWorth` and the MCP Lambda with the row-to-Account/Balance mapping `accountsFromRows`/`balanceFromRow`) tries create (update when it knows one) and, when the write is refused because another device created or deleted that row since (`existenceChanged`), the other one (`writeEither` in `src/lib/eitherWrite.ts`, as Settings' notification row does)

## Live lists

- Live lists saved on the device (`dataCache` parts `netWorthAccounts`, `netWorthBalances`, `netWorthSettings`; cleared at sign-out), changes shown at once and undone with the red message if saving fails (`useOptimisticList`, `src/lib/useNetWorth.ts`, started by the page); a new Account's first Balance is written once the Account has saved, so a failed add leaves no Balance behind.

## Demo and browser checks

- See `mockNetWorth` in `src/data/mockNetWorth.ts` for the ten Accounts and 12 months, including agent attribution, a stale loan and a mid-month closure.
- Run `node scripts/radar/07-accounts.mjs`, which starts the demo on its fixed day and runs `scripts/net-worth-browser-check.mjs`, four scenarios at a time. For another day, run that script against `VITE_DEMO=1 npm run dev` (`NET_WORTH_TEST_URL`).
  It owns the scenarios, including 375 and 390px alignment, blocked storage, Fidelity review and Holdings in both themes on phone and desktop.

## Agent access and Closed Accounts

- Agents record Balances with the MCP `record_balance` tool (its own key permission, off by default; see `mcp.md`).
- It never returns an amount; the page shows its Balances "by <agent>" on the row and in the history (`balanceUpdated`, `recordedBy`)
- Close, reopen and delete (issue 04): Closed (`isClosed(account, day)`: `closedOn` set and the day on or after it) means it counts as nothing from its closing day; earlier days are unchanged, so its Balances stay in the history and the chart (`netWorthOn` leaves it out of the groups, subtotals and totals from then; `netWorthChart` adds the closing day as a point, so closing a 401k and recording its amount on an IRA the same day leaves the line level).
- The sheet's Close account… opens a Closing date (today unless changed) with Close account / Keep it open; `checkClose` refuses a future day and one on or before a Balance the Account has ("… has a balance on Nov 1. Close it after its last balance, or delete that balance first.").
- A Closed Account's sheet says "Closed Oct 15. It counts as nothing from then on…", offers "Add an earlier balance" with its Date starting on (and capped at) the day before it closed, and Reopen account (`checkReopen`: refused with a plain message while another open Account has its name).
- Close and Reopen are saved at once and write only `closedOn` (`setClosed` in `useNetWorth`).
- See `closedAccounts` and `closedLine` for the collapsed Closed list.
  List closures newest first and omit amounts.
- Delete account (every Account's sheet) asks first (`ConfirmDeleteSheet`, `deleteAccountMessage`: "Old 401k and its 12 balances will be deleted. Your Net worth chart will change on every day they counted…", counting days of Holdings too), then `deleteAccount` deletes the Account row and, once that has saved, its Balances, Holdings and Fidelity link (a failed delete puts the Account back with the red message)
- Agents with the `get_net_worth` permission (also off by default) read the figures in one call: Net worth today, Assets, Debts, totals by Kind, each open Account with its Balance, date, who recorded it and Out of date, the Closed Accounts and month-end history, and on request each open Account's newest Holdings (see `mcp.md`).
- It's the only way an agent sees an amount, so Settings labels it "Read net worth figures and holdings" beside "Record net worth balances (no amounts shown)"
