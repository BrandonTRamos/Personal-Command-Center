# 08: Up next in one line, and Today fits the screen

Spec: [spec.md](../spec.md), section Today.

Build to: [phone Today](../mockup-today.html), [phone Today in Dark](../mockup-today-dark.html) and [desktop Today](../mockup-desktop-today.html). The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** The current or next event is one quiet line that says what follows, on the phone and at a computer. With three things needing me, my first two tasks are on the phone's first screen. At a computer the brief sits beside my tasks and schedule, and the event that's on now is marked.

**Blocked by:** 05 (Plain row details), 06 (One phone header), 07 (The dark green brief)

**Status:** ready-for-agent

- [ ] Up next is a line at least 44px tall: a dot in the calendar's colour, the event, its countdown, and what follows at the right. A merged event shows both calendars' colours.
- [ ] Tapping it opens the event's details. Join is its own link beside it, and what follows then moves to a second line.
- [ ] Long names end in an ellipsis, the following event first. The countdown is never cut.
- [ ] With nothing left today it says so and names tomorrow's first event.
- [ ] Which event is next, what follows and the countdown come from the same rules as before, with their tests unchanged.
- [ ] At 390×844 with three items that need Brandon, the first two tasks are fully above the tab bar in Light and Dark.
- [ ] Desktop has two equal columns at 1200px and wider, with Up next and the brief on the left. Below that they stack in the order they do now.
- [ ] On desktop, the Tasks and Schedule headings sit outside their cards. Schedule tints the event that's on now and says when it ends, only when the day shown is today.
- [ ] Desktop task rows keep their notes and move-a-day buttons, and the research pill and latest briefing stay.
- [ ] The Today check is updated for Up next in each state, with and without Join, and for the new columns.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
