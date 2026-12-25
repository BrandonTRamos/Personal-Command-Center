# 01: One switch, and selected things turn dark

Spec: [spec.md](../spec.md), sections Colour; Switches, chips and rows.

Build to: [shared rules](../mockup-shared-rules.html), second and fourth columns; [phone Tasks](../mockup-tasks.html) for chips and the tab bar; [desktop Today](../mockup-desktop-today.html) for the rail; [phone Today in Dark](../mockup-today-dark.html) for Dark. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** I can tell what's selected from what I can press. Every switch between views, filter chip and chosen day looks the same on every page: the chosen one is filled dark in Light and light in Dark. The open page in the tab bar and rail, and the open item in a list, get a neutral grey fill. Green is left for buttons, links and new things.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The switches on Today, Tasks, Notes, Orders, House, AWS, Net worth, More, Settings and in the sheets share one style. The three old styles are gone.
- [ ] A chosen filter chip on Tasks, Briefings, House and Calendar, and a chosen day in Calendar, use the same dark fill. A chosen High chip does too; unselected, its word stays amber.
- [ ] The open page in the tab bar and rail, the open briefing and the selected task and order use the grey fill with normal text.
- [ ] Today's date in Calendar keeps its green mark. When it's also the chosen day, dark wins and the current-time line stays green.
- [ ] On/off toggles, checkboxes, calendar colours and unread dots don't change.
- [ ] The new colours are tokens with Light and Dark values, taken from the spec's table, and the colour check passes.
- [ ] Selected states are still announced as they are now, and the sliding highlight still respects Reduce Motion.
- [ ] A new browser check opens every page on the phone and desktop, in Light and Dark. It checks that chosen views, chips and days share one fill that isn't green, that their text passes 4.5:1, and that nothing scrolls sideways. It takes about a minute and is run by hand for now.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows one phone page and one desktop page before and after, in Light and Dark.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
