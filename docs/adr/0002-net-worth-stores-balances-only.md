# Net worth stores dated Balances only

Net worth keeps one dollar Balance per Account per day, entered by Brandon or an agent, and nothing about what an investment account holds or what moved in and out of it. Fidelity, where most of his money is, has no API for retail customers, and the tracker's job is one figure and its trend, so we chose the input that always works and can be kept up by hand in a few minutes a month.

Changed in part by [ADR 0003](0003-holdings-kept-with-each-fidelity-file.md): Holdings are now kept as a dated record with each uploaded Fidelity file. Net worth is still added up from Balances, and the options rejected below stay rejected.

## Considered Options

- **Share counts repriced nightly from a price feed.** Rejected: share counts change with every paycheck and dividend, so the figure drifts wrong between uploads of Fidelity's positions file without saying so, and a 401k fund with no ticker can't be priced. A Balance that plainly says when it was recorded is more honest.
- **A read-only connection (SnapTrade or Plaid) as the source.** Not rejected, but not depended on: neither is confirmed to accept a personal project or to cover a 401k. If one works it records ordinary Balances like any other source.
- **Recording deposits and withdrawals** to split a change into money added and market movement. Rejected: it turns a monthly update into bookkeeping, and Fidelity's own app already shows contributions and returns.

## Consequences

- The app cannot show allocation, gains, or how much of a change was saving. Holdings and transactions that were never recorded can't be rebuilt later, so adding those views would start their history from that day.
- The figure is only as fresh as the last update. Each Account has an update rhythm and is marked Out of date past it; it still counts at its last Balance.
- Scraping Fidelity is ruled out whatever else changes: it would hold Brandon's login, and Fidelity blocks it.
