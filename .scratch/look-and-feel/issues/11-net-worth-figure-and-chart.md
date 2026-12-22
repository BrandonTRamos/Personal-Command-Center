# 11: Net worth's larger figure and chart

Spec: [spec.md](../spec.md), sections Net worth; Text, corners and spacing.

Build to: [phone Net worth](../mockup-net-worth.html) and [phone Net worth in Dark](../mockup-net-worth-dark.html). Desktop isn't drawn: keep its two columns and use the same pieces. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** Net worth opens on a large total, a taller chart and one bar for Assets against Debts, with my first Accounts still on the phone's first screen.

**Blocked by:** 01 (One switch), 06 (One phone header)

**Status:** ready-for-agent

- [ ] The total is 44px on both layouts, with smaller, quieter cents that are always there. It sits on the page with its change line, chart and period switch, not in a card.
- [ ] The chart is about 150px tall on the phone. It keeps its amounts at the side, and reading it by touch, hover and arrow keys.
- [ ] Assets and Debts are one bar over their two figures, with the Debt ratio beside Debts. Asset mix stays where it is on each layout.
- [ ] History starts is a 44px calendar button beside the period switch. Its accessible name includes the current value, and it opens the same sheet.
- [ ] Each Kind has its name and subtotal above its card. Closed Accounts still fold away.
- [ ] With amounts hidden, no figure shows: the total and its cents, the change, the chart's amounts, both totals, subtotals, Balances and monthly changes.
- [ ] The Out of date banner comes first below the totals, then the monthly reminder. With the reminder declined, Retirement and its first Account are above the tab bar at 390×844.
- [ ] With no Accounts, one Balance or a negative Net worth, the page still reads well.
- [ ] The page and its sheets, Fidelity import included, use only the text and corner tokens.
- [ ] The Net worth and Account checks are updated, and the browser check covers this page's text sizes.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.

## Notes

- Ticket 05 turns the Out of date banner amber. If it hasn't landed, leave the banner's colour to it.
