# 07: A larger total and chart

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec section "Net worth", on both layouts. Stories 53 to 62.

**Blocked by:** 02, 03

**Status:** done

- [x] The total, change, chart, period switch and totals sit on the page as in the mockups. The total is 44px with quieter cents.
- [x] The phone chart is about 150px tall and keeps its amounts, touch, hover and arrow-key reading.
- [x] Assets and Debts are one bar over two figures, with the Debt ratio beside Debts.
- [x] History starts is a 44px calendar button beside the period switch, named with its current value.
- [x] Out of date is amber on the banner and rows.
- [x] Hiding amounts leaves none of the spec's listed figures showing, including to a screen reader.
- [x] With the monthly reminder declined, Retirement and its first Account fit above the tab bar at 390x844.
- [x] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [x] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [x] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.

## Comments

- 2026-12-22: Done in #145.
