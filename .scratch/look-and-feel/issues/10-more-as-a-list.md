# 10: More as a list

Spec: [spec.md](../spec.md), sections More; Colour.

Build to: [phone More](../mockup-more.html). For Dark, take the colours from [phone Today in Dark](../mockup-today-dark.html). The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** More is one list of five pages, always in the same order. Each says what's waiting in words, such as "1 late" or "1 failed", matching the desktop rail.

**Blocked by:** 02 (Seven text sizes on the main pages)

**Status:** ready-for-agent

- [ ] One card has five rows in this order: Notes, House, Orders, Net worth, AWS. Each has an icon in the text colour, a name, a description and, if anything is waiting, its status.
- [ ] More's summaries return one shape for every page: a description and an optional status with its words and a tone of new, late or failed, or out of date.
- [ ] Notes, Orders and AWS take their status from the same rules as the rail's counts. A test shows they agree for the same records.
- [ ] The words are "1 answer" or "2 new", "1 overdue", "1 late", "1 out of date", and "1 failed", "1 unhealthy" or "2 problems". "Stale" is gone.
- [ ] Researching, booked and deploying are in the description, not the status.
- [ ] A page not opened on this device yet describes itself.
- [ ] No Net worth amount shows. More still makes no queries, subscriptions or AWS checks, and still refreshes from saved copies when it appears and when the day changes.
- [ ] Notifications & Settings, Appearance and Calendar sync stay below, working as before. AWS still opens full screen.
- [ ] Tests cover each page with nothing saved, nothing waiting, one thing and several.
- [ ] The More check is updated for the rows, their words and the missing dollar sign.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
