# Net worth

`src/screens/NetWorth.tsx` lazy-loads with `src/networth.css`. Terms in `GLOSSARY.md`. Use Balances alone for Account values (`docs/adr/0002-net-worth-stores-balances-only.md`). Dollar amounts stay off Today, search and notifications. See [Fidelity and Holdings](net-worth-fidelity.md) for imports, privacy and cleanup.

## Overview and Account rows

- Phone opens from More with Back and Search. Desktop opens from the rail. Keep Import from Fidelity and + in the header even without Accounts. Put `importNote` under the empty state.
- Follow `NetWorth` and `KindBar` in `src/screens/NetWorth.tsx`. Put total, change, chart, period switch and Assets/Debts directly on the page, then banner, reminder and Kind cards with names and subtotals above. Kinds occupy the right column on desktop.
- Put Hide amounts beside the 44px total (`--size-total`). `TotalMoney` in `src/components/Money.tsx` quiets cents visually and reads the full amount as one. `formatMoney` shows nonzero cents and keeps total precision so figures reconcile.
- Use one `.nw-balance` bar above Assets and Debts. `debtRatioLabel` shows the Debt ratio only when both totals are positive. Keep it and Asset mix percentages visible when masked.
- After declining the reminder, Retirement and its first Account must fit above the tab bar at 390×844. See `.scratch/net-worth-tracker/spec.md` and `.scratch/net-worth-redesign/spec.md`.
- Order groups by `KINDS` in `src/lib/netWorth.ts`. Sort `AccountRowButton` rows by name. Right-align monthly change below the Balance (`.nw-row-figures`, `accountMonthlyDelta`, `formatAccountDelta`).
- Compare with the Balance in force a month ago (`monthsBefore` in `src/lib/dates.ts`, shared with `periodStart`). Omit for Closed Accounts, missing comparison or no newer Balance. Asset increases and Debt reductions use `--nw-good`, reverse red, unchanged muted.

## Hide amounts and privacy

- `src/lib/hideAmounts.ts` handles masking. `shownMoney` returns `HIDDEN_AMOUNT` (four dots) for every displayed amount. Leave no hidden amount in page markup.
- Cover total, `heroChange` (keep percentage, no red or green), Assets, Debts, subtotals, row Balances and muted monthly changes (“1-month change hidden”).
- Mask chart gridlines and readout (`chartGeometry`, `pointLabel`), current Balance, replacement hints and history. Preserve line, bars, percentages, names, dates and Out of date marks.
- `Money` in `src/components/Money.tsx` hides dots from screen readers and announces “Amount hidden”. `toggleLabel` names the next action. A status line announces the result.
- Show newly typed values. History editor starts empty when masked. Blank means unchanged, allowing day-only edits.
- `readAmountsHidden` and `saveAmountsHidden` use `deviceFlag` in `src/lib/deviceFlag.ts` with localStorage key `cc-networth-hidden`. Default to visible, including with blocked storage. Toggle still works. Remember across sign-out like theme and Not now.

## Accounts and Balance history

- `src/components/AccountSheet.tsx` opens from + or an existing Account. Write the Account only when `accountChanged`. Optional first Balance defaults to today, never future. Rhythm follows Kind until overridden (Property starts at six months).
- Warn before replacing a day's Balance. Changing Kind moves all history. Across Assets and Debts warn about changed past totals via `kindChangeWarning` and label Save “Move and save”.
- `src/components/BalanceHistory.tsx` uses `balanceHistory` newest first, five then Show all. Include date, `recordedBy` and amount.
- Tap for inline Amount, Date, Save, Delete and Cancel. Save or delete immediately, independently of sheet Save.
- `correctBalance` uses `recordBalance` checks and assigns user attribution. Moving days replaces any destination Balance and deletes the original (`deleteBalance` in `useNetWorth`).

## Chart, periods and change line

- `src/components/NetWorthChart.tsx` draws inline SVG, 150px phone and 200px desktop. `chartGeometry` in `src/lib/netWorthChart.ts` leaves a sixth free above and below the line. Use at least two round-value gridlines inside that space and `axisMoney` beside them.
- `netWorthChart` joins dated points with straight lines. Include period start, Balance days, closing dates and today. `netWorthHistory` passes once over ordered Balances and uses `netWorthOn` totals. Ignore deleted Accounts.
- `PERIODS` offers 3 months, 1 year (`DEFAULT_PERIOD`) and All. Show `shortLabel` and announce `label`. `periodStart` clamps three or 12 months back to month end.
- Never start before `historyStart` (later of first Balance and configured date). All begins there. Carry earlier Balances forward. A single point, including when start is today or later, uses `chartEmptyMessage`.
- Hover or drag sideways (`touch-action: pan-y`) to show crosshair and nearest dated amount over the change line via `nearestPoint` and `pointLabel`. Arrows step through points.
- `netWorthChange` and `heroChange` show direction, change, percentage and start date. Omit percentage for nonpositive start. Include year across years.
- Colour only the change (`data-dir`). Use text colour for flat or hidden `tone`. Announce `changeLine` with `sr-only`, saying “amount hidden” for dots.

## Chart history start date

- `src/lib/netWorthSettings.ts` uses one shared `NetWorthSettings` row (id “default”). Missing row means `DEFAULT_NET_WORTH_START_DATE` (2026-11-27). Explicit null means the first Balance. Demo starts cleared to show all 12 months.
- A 44px calendar button next to the period switch announces `startDateLabel` and opens `src/components/NetWorthStartDateSheet.tsx`. `checkStartDate` requires a real day through today or clearing.
- Save through `saveNetWorthSettingsRow`, `writeEither` and `useOptimisticList`. Cache as `netWorthSettings`.

## Balance validation, totals and writes

- `checkAccount` in `src/lib/netWorth.ts` limits name and held-at to 100 characters each. Require a Kind in `KINDS` and a unique open name ignoring case. A conflict returns the existing ID. Closed names are reusable.
- `parseAmount` strips dollar signs and commas. Accept 0 to 1,000,000,000 dollars and at most two decimal places.
- `recordBalance` rejects unknown Accounts, invalid or future dates, dates from closing day onward and invalid amounts. Return the new Balance and any replacement. `by` records agent source and enables swing checks.
- Require `confirm` after `needsConfirm` if the change exceeds both 25% and $1,000 (`SWING_SHARE` and `SWING_FLOOR`). Compare with the Balance in force that day, otherwise the next later one. Never disclose that Balance. Skip the check when the comparison is missing or zero, or when Brandon records the new Balance.
- `balanceOn` picks the latest Balance on or before a day. `netWorthOn` totals Assets minus positive Debts in whole cents, groups Accounts and derives shares. Ignore orphan Balances. See `balanceUpdated` for attribution.
- `balanceId(account, date)` permits one Balance per Account per day. `saveBalanceRow` in `src/lib/netWorthRows.ts` creates or updates based on known existence. If `existenceChanged`, try the other operation through `writeEither` in `src/lib/eitherWrite.ts`.
- App and MCP share row conversion via `accountsFromRows` and `balanceFromRow`.

## Out of date and monthly reminders

- `freshness` in `src/lib/netWorth.ts` uses strictly more than 35, 100, 190 or 380 days for rhythms of 1, 3, 6 or 12 months. `rhythmOf` uses `updateEvery` or `defaultRhythm` (monthly, Property six months).
- Stale Balances still count. Never count Closed Accounts as stale. `accountStatus` puts a clock and Out of date plus updated day, or No balance yet, on a separate line. Truncate only a long agent name.
- `staleBanner` in `src/lib/netWorth.ts`, rendered by `src/screens/NetWorth.tsx`, names one Account and its age or missing Balance, otherwise gives a count. `staleAge` switches at 45 days to months and at one year to years.
- Keep `.nw-needs-update` full width and at least 48px tall. Use amber (`--high`), words, clock and Update. Wrap long names, preserve clock and action, dim on press.
- Open missing Balances first, then oldest, breaking ties by Kind and name. Recording advances the banner. Hide it when current.
- `offersReminder` needs an open Account and no open task named “Update net worth” ignoring case. Waiting counts as open.
- Remind me monthly calls `useTasks().add` (desktop `taskApi`) with `reminderTask(today)`, due the first of next month, `FREQ=MONTHLY;BYMONTHDAY=1` from due date and no source. Confirm the added task and due date. Normal task controls apply.
- Remember Not now even across sign-out (`cc-networth-reminder-off`, `readReminderOff` and `saveReminderOff`).

## Live lists

- `src/lib/useNetWorth.ts` starts on page open. `useOptimisticList` displays immediately, rolls back with an error on failure and saves `netWorthAccounts`, `netWorthBalances` and `netWorthSettings` on device through `dataCache`. Clear on sign-out.
- Save a new Account before its initial Balance to avoid orphan rows.

## Demo and browser checks

- `mockNetWorth` in `src/data/mockNetWorth.ts` provides ten Accounts and 12 months including agent entries, a stale loan and mid-month closure.
- `node scripts/radar/07-accounts.mjs` runs `scripts/net-worth-browser-check.mjs` on the fixed demo day, four scenarios at a time. For another day use `NET_WORTH_TEST_URL` with `VITE_DEMO=1 npm run dev`.
- Coverage includes 375 and 390px alignment, blocked storage, Fidelity review and Holdings in both themes and layouts.

## Closed Accounts and deletion

- `src/components/AccountSheet.tsx` controls closing and reopening. `src/screens/NetWorth.tsx` confirms deletion. `src/lib/useNetWorth.ts` persists changes.
- `isClosed` applies from `closedOn` inclusive. `netWorthOn` excludes the Account then, preserving earlier days. `netWorthChart` adds a closing-day point so an equal same-day rollover stays level.
- Default closing to today. `checkClose` requires a day after the last Balance and no later than today. Allow cancellation.
- Closed sheets show closing date and effect. Add an earlier balance defaults to and caps at the previous day. `checkReopen` blocks open name conflicts. `setClosed` writes only `closedOn` immediately.
- `closedAccounts` and `closedLine` show closures newest first, collapsed without amounts.
- `ConfirmDeleteSheet` uses `deleteAccountMessage` including Balance and Holdings counts and history impact. `deleteAccount` removes the Account first, then Balances, Holdings and Fidelity link. Failed Account deletion restores the row with a red error.

## Agent access and permissions

- `amplify/functions/mcp/netWorth.ts` implements two independent opt-ins, both off by default. See `mcp.md` for fields.
- `record_balance` returns no amounts. Show agent attribution through `balanceUpdated` and `recordedBy`.
- Only `get_net_worth` reads figures. Return current totals, assets, debts, Kind totals, open Accounts with Balance, date, source and freshness, Closed Accounts and month-end history. Include newest qualifying Holdings only on request.
- Settings distinguishes “Read net worth figures and holdings” from “Record net worth balances (no amounts shown)”.
