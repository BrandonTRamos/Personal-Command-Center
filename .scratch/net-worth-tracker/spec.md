# Net worth tracker

**Status:** done (issues 01–07; 08 is ready-for-human)

Terms in capitals (Net worth, Account, Kind, Asset / Debt, Balance, Out of date, Closed) are defined in `GLOSSARY.md`. The choice to store Balances only follows `docs/adr/0002-net-worth-stores-balances-only.md`.

## Problem Statement

Brandon has no single place that says what he is worth and whether that is going up. Most of his money is at Fidelity, spread over several accounts; the rest is bank cash, the house, the mortgage and a loan or two. Fidelity's app shows only Fidelity, and nothing adds the house and the debts to it or keeps the figure over time.

Fidelity has no API for retail customers. The sanctioned read-only connections (SnapTrade, Plaid) are not confirmed to accept a personal project or to cover a 401k, so the tracker can't depend on one.

## Solution

A Net worth page in Command Center: one figure, its trend over time, and the Accounts behind it grouped by Kind.

- **Accounts and Balances.** Brandon adds each Account once and records its Balance when he likes, for today or any earlier day. Net worth on any day is Assets minus Debts, using each Account's latest Balance up to that day.
- **Agents.** An agent can record a Balance through a new tool. Reading the figures is a separate permission. Both are off unless Brandon grants them on a key.
- **Staying current.** Each Account has an update rhythm and is marked Out of date once its latest Balance is older than that. An optional ordinary monthly task reminds him.
- **Endings.** An Account that ends is Closed, which keeps its history.
- **Privacy.** Dollar amounts appear only on the Net worth page, which has a button to hide them.
- **Later.** A separate test finds out whether a SnapTrade connection can keep the Fidelity Accounts current. Nothing here depends on its result.

## User Stories

### Accounts

1. As Brandon, I want to add an Account with a name, a Kind and optionally where it is held, so that everything that counts toward my Net worth is listed once.
2. As Brandon, I want to add the house and the mortgage as Accounts like any other, so that my Net worth isn't just my investments.
3. As Brandon, I want each Account to be an Asset or a Debt by its Kind, so that I never have to enter a negative number for what I owe.
4. As Brandon, I want to rename an Account or change where it is held, so that a mistake at setup is easy to fix.
5. As Brandon, I want two open Accounts with the same name refused, so that an agent recording by name can't pick the wrong one.
6. As Brandon, I want to Close an Account on a date, so that a paid-off loan or a rolled-over 401k stops counting from then and my earlier Net worth stays as it was.
7. As Brandon, I want to reopen a Closed Account, so that closing the wrong one isn't permanent.
8. As Brandon, I want to delete an Account I added by mistake, after a warning that this removes it from the history, so that junk doesn't stay in my chart.

### Balances

9. As Brandon, I want to record an Account's Balance with the date defaulting to today, so that a monthly update is a few numbers and nothing else.
10. As Brandon, I want to record a Balance for an earlier date, so that I can fill in history from old statements and add an Account late without a false jump in the chart.
11. As Brandon, I want a second Balance on the same day to replace the first, so that correcting a typo doesn't leave two figures for one day.
12. As Brandon, I want each Balance to show who recorded it and when, so that I know whether a figure is mine or an agent's.
13. As Brandon, I want to see an Account's past Balances and edit or delete any of them, so that I can fix a wrong figure wherever it is.
14. As Brandon, I want to type an amount as "$268,400.50" or "268400.5", so that I can paste from a statement.
15. As Brandon, I want a future-dated or negative Balance refused with a plain message, so that the history holds only real readings.

### The page

16. As Brandon, I want my Net worth as one large figure at the top, so that I get the answer at a glance.
17. As Brandon, I want a line chart of Net worth over 3 months, a year or all time, so that I see the trend.
18. As Brandon, I want to see how much it changed over the chosen period, in dollars and percent, so that I know the direction without reading the chart.
19. As Brandon, I want to touch the chart to read the figure for a day, so that I can check a specific point.
20. As Brandon, I want Assets and Debts totals under the figure, so that I see both sides.
21. As Brandon, I want one bar showing how my Assets split across Retirement, Investments, Cash and Property, so that I know how much is locked up until retirement.
22. As Brandon, I want Accounts grouped by Kind with a subtotal for each, so that the list reads in the same terms as the bar.
23. As Brandon, I want each Account row to show its Balance, when it was last updated and by whom, so that I can judge how fresh it is.
24. As Brandon, I want Closed Accounts in their own collapsed list at the bottom, so that they stay out of the way.
25. As Brandon, I want the page under More on the phone and in the sidebar on desktop, so that it sits with Notes, Orders and House.
26. As Brandon, I want the page to open at once from what's saved on the device, so that it behaves like the rest of the app.

### Staying current

27. As Brandon, I want each Account to have an update rhythm (monthly by default, every 6 months for Property), so that the house isn't flagged all year.
28. As Brandon, I want an Account past its rhythm marked Out of date, so that I know which figures to distrust.
29. As Brandon, I want the page to say how many Accounts need updating, so that I see it without scrolling.
30. As Brandon, I want an Out of date Account to keep counting at its last Balance, so that the total doesn't drop because I'm late.
31. As Brandon, I want the page to offer a monthly "Update net worth" task once, so that a reminder reaches me through Today like any other task.
32. As Brandon, I want that task to be an ordinary repeating task, so that I can move, edit or delete it in Tasks.

### Privacy

33. As Brandon, I want dollar amounts to appear only on the Net worth page, so that opening the app in front of someone shows nothing about my money.
34. As Brandon, I want a button that hides every amount on the page, remembered on that device, so that I can open the page on a shared screen.
35. As Brandon, I want search to offer the Net worth page but never list Accounts or amounts, so that typing in search can't expose them.
36. As Brandon, I want the saved copy cleared when I sign out, so that nothing is left on a device I've signed out of.

### Agents

37. As an agent, I want to list Brandon's open Accounts by name with when each was last updated, so that I know what to record against.
38. As an agent with only the recording permission, I want that list to carry no dollar amounts, so that I can do my job without learning his Net worth.
39. As an agent, I want to record a Balance on an Account by its id or exact name, with an optional date, so that I can enter a figure Brandon gives me or one I read from a statement.
40. As Brandon, I want an agent's Balance that is more than 25% away from the Account's last one refused unless the agent confirms it, so that a dropped digit never reaches my history.
41. As an agent, I want that refusal to tell me how to confirm, so that a real large change costs one extra call.
42. As Brandon, I want that refusal to leave out the previous figure, so that a recording-only agent can't use it to learn my Balances.
43. As an agent with the reading permission, I want Net worth, its totals by Kind, each Account's Balance and a monthly history in one call, so that I can summarise it for Brandon when he asks.
44. As Brandon, I want recording and reading to be separate permissions on each agent key, so that I decide per agent who may see the figures.
45. As Brandon, I want both permissions left unticked when I make a new key, so that no agent gets either by accident.
46. As Brandon, I want adding, renaming, closing and deleting Accounts to stay in the app, so that an agent can't change what counts toward my Net worth.

### Demo

47. As Brandon, I want demo mode to show made-up Accounts and a year of history, so that the page can be looked at and tested without my real figures.

## Implementation Decisions

### Build order

Eight issues under `issues/`, each deployable and useful without the ones after it.

1. **Accounts and today's Net worth** (01): the two tables, the rules, the page, the Account sheet, search's page entry, the saved copy, demo data.
2. **Net worth over time** (02), **Out of date and the monthly reminder** (03): both need only 01 and can be built side by side.
3. **Close, reopen and delete** (04), **Hide amounts** (05): both need 02.
4. **An agent records a Balance** (06, needs 02 and 03), then **An agent reads Net worth** (07, needs 04 and 06). Brandon makes one new key after 07 if he wants an agent to have both permissions.
5. **SnapTrade test** (08, needs 01): a time-boxed trial with Brandon's own Fidelity login. A research task, not a build.

### Rules

One pure module holds every rule and is shared by the app and the agent tools, with no DOM or AWS imports.

- **Account.** Name (required, up to 100 characters; unique among open Accounts ignoring case), Kind (exactly one of Retirement, Investments, Cash, Property, Debt), held at (optional, up to 100 characters, such as "Fidelity"), update rhythm (1, 3, 6 or 12 months; default 1, or 6 for Property), closing date (unset while open).
- **Kind decides the side.** Debt Accounts are Debts; all others are Assets. A Debt's Balance is entered as the positive amount owed.
- **Changing a Kind** is allowed and moves the Account's whole history to the other group. The sheet says so before saving.
- **Balance.** Account, date (`YYYY-MM-DD`, today in the app's timezone or earlier), amount (dollars, 0 to 1,000,000,000, at most 2 decimal places; `$` and commas accepted and dropped), who recorded it (the agent's name; unset means Brandon). One per Account per day: recording again replaces it.
- **A Balance on a Closed Account** is refused when dated on or after its closing date; earlier dates are still allowed, for filling in history.
- **An Account's Balance on a day** is its latest Balance dated on or before that day. With none yet, it counts as nothing. From its closing date on, it counts as nothing.
- **Net worth on a day** is the sum of Asset Balances minus the sum of Debt Balances on that day.
- **Chart points.** One per day on which any Balance was recorded, plus the start of the chosen period and today, joined by straight lines. "All" starts at the earliest Balance. Periods are 3 months, 1 year and All; the default is 1 year.
- **Change.** Net worth today minus Net worth at the start of the period, with "since <date>". The percentage is left out when the starting figure is zero or negative.
- **Kind shares.** Each Asset Kind's share of total Assets, for the bar. Debts are not in the bar.
- **Out of date.** An open Account whose latest Balance is more than its rhythm plus a few days old: 35, 100, 190 and 380 days for 1, 3, 6 and 12 months. An open Account with no Balance yet says "No balance yet" and counts among those needing an update. Closed Accounts are never Out of date.
- **Swing check (agents only).** An agent's Balance is refused when it differs from the Balance in force on that date (else the next later one) by more than 25% and by more than $1,000, unless the call carries `confirm: true`. No check when the Account has no Balance yet or the one compared against is zero. The $1,000 floor is an addition to what was agreed, so a checking account's ordinary swings aren't refused; the refusal never states the earlier figure.

### Page

- Reached from More on the phone (with Back to More, More staying selected) and from the desktop sidebar under the tabs, beside Notes, Orders and AWS. Lazy-loaded with its own stylesheet, as House and AWS are.
- Top to bottom: the title with the hide-amounts button and +; the Net worth figure and the change line; the chart; the period switch; Assets and Debts tiles; the Kind bar with its key; "N accounts need updating" when any do; a group per Kind (Retirement, Investments, Cash, Property, Debt) with its subtotal and one row per Account; a collapsed Closed list.
- A row shows the name, where it's held, "Updated Nov 1" (with "by <agent>" for an agent's Balance) or the Out of date mark with its date, and the Balance.
- Tapping a row opens the Account sheet: Update balance (amount, and a date defaulting to today), the Balance history newest first (each entry editable and deletable), the Account's details, Close account (with a date) or Reopen, and Delete (confirmed, saying how many Balances go and that the chart will change).
- \+ opens the same sheet empty: name, Kind, held at, and an optional first Balance with its date.
- The chart is one line in the text colour (one series needs no legend), with light gridlines and a touch-and-drag readout. The Kind bar uses the existing `--series-1` to `--series-4` tokens in that fixed order. Out of date uses a marker and the words together, never colour alone.
- **Hide amounts** swaps every dollar figure on the page, the chart's axis labels and its readout for dots. The choice is kept per device and the page opens showing amounts unless they were last hidden.
- **Monthly task offer.** While open Accounts exist and no open task is titled "Update net worth", the page offers "Remind me monthly". It creates an ordinary task of that title, due the 1st of next month, repeating monthly on the 1st from its due date. A Not now is remembered per device.
- Nothing outside this page shows an amount: not Today, not search results, not notifications. Search's "Go to" list gains Net worth.
- Changes go through the existing instant-change layer, and the lists are saved on the device and cleared at sign-out like the app's other data.

### Agent tools

- **`record_balance`** (its own key permission). With no arguments it records nothing and returns the open Accounts: id, name, Kind, held at, the date last updated and whether each is Out of date, with no amounts. With `account` (an id, or a name matched exactly ignoring case), `amount`, optional `date` (default today) and optional `confirm`, it records a Balance tagged with the agent's name and returns the same list plus what was recorded and whether it replaced one. It refuses an unknown or Closed Account (naming the open ones), a bad amount or date, unknown arguments, and a swing that needs confirming.
- **`get_net_worth`** (its own key permission). Returns Net worth today, Assets and Debts totals, totals by Kind, each open Account with its Balance, date, who recorded it and whether it is Out of date, the Closed Accounts, and Net worth at each month end for the last `months` (1 to 120, default 24).
- Neither tool adds, edits, closes or deletes an Account.
- **New keys.** Today a new key gets every tool ticked in Settings, and a key made without a list gets them all. Both change for these two tools: they start unticked in Settings, and a key made without naming them does not include them. Existing keys can use neither until replaced, as with every tool added after a key was made. An old-style key that is given its permissions on first use gets every other tool, as now, but neither of these.
- The tool descriptions tell the agent to record only figures Brandon gave it or that it read from a statement, never an estimate.

### Schema and infrastructure

- Two new models in the data schema, readable and writable by the signed-in user and by the MCP function: one for Accounts and one for Balances. A Balance's id is built from its Account's id and its date, which is what makes one per Account per day hold across devices and agents.
- Deleting an Account deletes its Balances once the Account's own delete has saved; the rules ignore any Balance whose Account is gone.
- No new functions, schedules, secrets or outside services. Two more DynamoDB tables at this size cost well under a cent a month.
- No push notification for an agent's Balance.
- US dollars only.

### Docs

- `AGENTS.md`, `docs/architecture.html`, `docs/architecture.svg` and `CHANGELOG.md` are updated with each piece, as the Working preferences require. `docs/security.md` gains a note on the two permissions and their defaults.

## Testing Decisions

Test what a caller can observe: the figure for a day, the points of a chart, a refusal and its wording. Not how a module arranges its internals.

No new kind of test is needed. The feature is tested at four places that already exist in this codebase:

1. **The rules module (the main one).** Pure functions, as for orders and Vendors. In: the Accounts, the Balances, today's date and a period. Out: everything the page shows. Also in: a proposed Account or Balance, with who is recording it. Out: the row to write, or a refusal. Recording a Balance is decided here as a pure "what to write" result (same-day replacement, a Closed Account, the swing check), so the app and the agent tool share one rule and it is tested without a database. Covers: Account and Balance checks, amount parsing, the Balance in force on a day, Net worth on a day with late-added and Closed Accounts, chart points and periods, the change figure and its missing percentage, Kind shares, Out of date at each rhythm's boundary, and the swing check at its 25% and $1,000 edges.
2. **The agent endpoint.** A tool call in, its JSON result out, against the in-memory store the existing tool tests use, which gains Accounts and Balances. Covers: the list without amounts (asserting no amount appears anywhere in the result), recording by id and by name, each refusal, the confirm path, the reading tool's totals reconciling with its Accounts, and both permissions.
3. **Key permissions.** The existing key policy tests. Covers: a key made without naming the two permissions holds neither, and every other tool's default is unchanged.
4. **The page in a browser, in demo mode.** A script like the House one, at phone and desktop widths in both themes. Covers: the hide button, adding an Account, recording and correcting a Balance, closing and reopening, and the monthly task offer.

Prior art: the orders and Vendors rule tests, the booking rules' "what to write" tests, the agent endpoint's tool tests, the key policy tests, and the House browser check.

## Out of Scope

- What is inside an investment account: funds, share counts, allocation across stocks and bonds, gains.
- Splitting a change into money added and market movement. It needs every deposit and withdrawal recorded.
- Downloading or uploading Fidelity's positions file, and pricing funds from a market data feed.
- Scraping Fidelity. It would hold Brandon's login and Fidelity blocks it.
- Building a SnapTrade or Plaid connection. Issue 08 only finds out whether one would work.
- Credit cards and belongings such as cars.
- A Net worth line on Today, a push about Net worth, goals, projections and estimates of the house's value.
- Agents managing Accounts.
- Currencies other than US dollars.

## Further Notes

- **Fidelity, as researched on 2026-11-26.** No retail API. SnapTrade lists Fidelity as supported, read-only, signed in on Fidelity's own page, refreshed at least daily, with a free personal plan; but Fidelity is on its "available after broker approval" list, no page says a personal project is approved, and none mentions 401k, IRA or HSA accounts. One app using it reported unstable Fidelity connections. Plaid added Fidelity for its free trial in August 2026 behind an access request, capped at 10 connections for good.
- **If a connection is adopted later**, it records ordinary Balances under its own name through the same rules, so nothing built in issues 01 to 07 changes. It would add a scheduled function and a stored secret, to be costed in its own spec.
- **Layout.** Brandon picked "trend first" from three mockups (the others led with Assets against Debts, and with a tile per Kind). Per-Kind trends from the third could be added to the group headings later.
- **Design references (Mobbin, iOS):** Monarch's Accounts screen and Origin's home for the figure, chart and period switch; Copilot's Accounts tab for Assets beside Debts; Origin's brokerage screen for the single allocation bar; Copilot's add sheet for "track balances manually" as a first-class route; Wealthsimple's home for the hide-amounts button.
