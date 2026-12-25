# 04: Seven text sizes on AWS, Search, Settings and the sheets

Spec: [spec.md](../spec.md), sections Text, corners and spacing; Other pages.

Build to: [shared rules](../mockup-shared-rules.html), third column. These aren't drawn, so their layout stays as it is. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** AWS, Search, Settings and the remaining sheets read like the main pages: the same seven sizes, three weights and spacing.

**Blocked by:** 02 (Seven text sizes on the main pages)

**Status:** ready-for-agent

- [ ] AWS, Search and Settings, on both layouts, use only the text and corner tokens. So do the task, waiting, event, instance and app sheets.
- [ ] Labels on the AWS cost chart are at least 12px and still don't overlap at 375px.
- [ ] The sign-in and launch screens don't change.
- [ ] Net worth and its sheets are left to ticket 11, so that page isn't restyled twice.
- [ ] The browser check covers the text sizes on AWS, and on Search and Settings when open.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows one phone page and one desktop page before and after, in Light and Dark.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
