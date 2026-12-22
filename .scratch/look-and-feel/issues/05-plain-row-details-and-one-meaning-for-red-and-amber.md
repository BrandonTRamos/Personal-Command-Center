# 05: Plain row details, and one meaning for red and amber

Spec: [spec.md](../spec.md), sections Colour; Switches, chips and rows.

Build to: [shared rules](../mockup-shared-rules.html), fourth column; [phone Tasks](../mockup-tasks.html) and [desktop Today](../mockup-desktop-today.html) for rows; [phone Net worth](../mockup-net-worth.html) and [phone Net worth in Dark](../mockup-net-worth-dark.html) for the Out of date banner. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** Rows are calm and easy to scan. High, category, repeat, reminder, note and agent sit on one line as plain words, and "2 days late" is red words at the right with no pill around it. Red in lists and counts means only late or failed, and an Out of date Account is amber.

**Blocked by:** 02 (Seven text sizes on the main pages)

**Status:** ready-for-agent

- [ ] Task rows on Today and Tasks, on both layouts, show their details as 14px words on one baseline, separated by dots or a small icon, with no pills. High is an amber word.
- [ ] How late something is shows as red words at the right, without a pill, for Tasks, Jobs and orders.
- [ ] Notes, reminders and repeats still show on phone rows.
- [ ] A task that's both High and late shows both. The full due date is still read with the late label.
- [ ] Out of date Accounts and the banner on Net worth are amber, and keep their clock, words and action.
- [ ] New research or answers no longer show in red anywhere, including the badge on More until ticket 10 replaces it.
- [ ] Red stays for errors, failed saves, destructive buttons and money going the wrong way.
- [ ] Phone rows still have no checkbox. Swiping, dragging and row buttons work as before.
- [ ] The check for late wording and the High label's contrast is updated and passes.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
