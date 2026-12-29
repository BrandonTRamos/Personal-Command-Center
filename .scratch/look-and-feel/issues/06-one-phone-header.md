# 06: One phone header

Spec: [spec.md](../spec.md), section Page header on the phone.

Build to: [phone Today](../mockup-today.html) for a tab; [phone Net worth](../mockup-net-worth.html) for a page with Back and three buttons. The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** On the phone, every page title sits at the same height, so nothing jumps as I move around. On pages under More, Back is an arrow beside the title in place of a row of its own.

**Blocked by:** 02 (Seven text sizes on the main pages)

**Status:** ready-for-agent

- [ ] One shared header draws the title row on all ten phone pages: Back if needed, title, summary, and up to three 44px buttons with + last.
- [ ] Every title starts 28px down, or 8px below the safe area when that's lower.
- [ ] The title fits on one line at 375px at normal size. A long summary wraps under it and never runs beneath the buttons.
- [ ] Back has a 44px target, keeps its accessible name, and returns where it does now. AWS stays full screen.
- [ ] Every button a page's header has now is still there. On Net worth, Hide amounts moves beside the total, and Search, Import and + stay in the header.
- [ ] Hide amounts still announces its change and still hides every figure it does now.
- [ ] Titles still take focus where they do now, and the page still scrolls under the tab bar.
- [ ] Desktop headers stay where they are.
- [ ] The browser check covers the title height with and without a safe area, and the header's targets. The phone target, navigation and Net worth checks are updated.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at 375, 390, 900 and 1440px or with text 25% larger.
- [ ] The PR shows the finished screen beside its mockup at the same width, on the browser checks' fixed day.
- [ ] The matching reference docs, the architecture page (where a feature's description changes) and the changelog are updated in the same PR.
