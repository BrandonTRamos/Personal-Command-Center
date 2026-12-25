# 03: Seven text sizes on Briefings, Notes, Orders and House

Spec: [spec.md](../spec.md), sections Text, corners and spacing; Other pages.

Build to: [shared rules](../mockup-shared-rules.html), third column. These pages aren't drawn, so their layout stays as it is. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** Briefings, Notes, Orders and House read like the main pages: the same seven sizes, three weights and spacing.

**Blocked by:** 02 (Seven text sizes on the main pages)

**Status:** ready-for-agent

- [ ] Briefings, Notes, Orders and House, on both layouts, use only the text and corner tokens.
- [ ] This includes the sheets only those pages open, such as an order, a note, a Job, a Vendor and a Home fact.
- [ ] The content of a briefing inside its sandboxed reader doesn't change.
- [ ] Labels in all capitals become sentence case at normal spacing.
- [ ] House is checked with its Jobs imported as well as empty.
- [ ] The browser check covers the text sizes on these pages.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows one phone page and one desktop page before and after, in Light and Dark.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
