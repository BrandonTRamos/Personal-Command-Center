# 02: Seven text sizes on the main pages

Spec: [spec.md](../spec.md), section Text, corners and spacing.

Build to: [shared rules](../mockup-shared-rules.html), third column; [phone Today](../mockup-today.html), [phone Tasks](../mockup-tasks.html) and [desktop Today](../mockup-desktop-today.html) for the sizes in use. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** Text on Today, Tasks, Calendar and More comes in seven sizes and three weights, at normal spacing, so words like "2 days late" no longer run together. The tab bar, rail, buttons and other shared pieces change with them, on every page.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The seven sizes, three weights and the corner sizes are tokens, with the values in the spec.
- [ ] Shared pieces (tab bar, rail, buttons, chips, switches, rows, cards, the sheet frame) and Today, Tasks, Calendar and More, on both layouts, use only those tokens.
- [ ] Nothing on those pages is smaller than 12px. Text under 20px has no letter spacing.
- [ ] Labels in all capitals become sentence case at normal spacing.
- [ ] Tab bar labels are 12px, and all five tabs fit at 375px, also with text 25% larger.
- [ ] Pages not yet moved still look finished: their own styles keep working beside the tokens.
- [ ] The browser check from ticket 01 also checks the text sizes on these pages. If ticket 01 hasn't landed, this ticket starts that check.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows one phone page and one desktop page before and after, in Light and Dark.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.

## Notes

- Can run at the same time as ticket 01, but both edit the main stylesheet. Landing one before starting the other avoids conflicts.
