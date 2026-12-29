# 09: Tasks group names outside the cards

Spec: [spec.md](../spec.md), section Tasks.

Build to: [phone Tasks](../mockup-tasks.html); [desktop Today](../mockup-desktop-today.html) for the desktop headings. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** More tasks fit on a screen, and Late is easy to find while scrolling. Group names and counts sit above their cards on the phone and at a computer.

**Blocked by:** 05 (Plain row details)

**Status:** ready-for-agent

- [ ] Every group in Upcoming, Waiting and Done has its name and count above its card. Late is red, with Move to today beside it.
- [ ] Late, Today and Tomorrow, with two tasks each, fit above the tab bar at 390×844.
- [ ] Groups, their order, filters, search, Added by and the desktop details panel work as before.
- [ ] Swiping rows and dragging to reorder work as before, including at the first and last place in a group.
- [ ] Screen readers still find each group by its heading.
- [ ] The Tasks, reorder and task details checks are updated and pass.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
