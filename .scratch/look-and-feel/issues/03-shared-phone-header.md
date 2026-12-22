# 03: Every phone title in the same place

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec section "Page header on the phone", on all ten phone pages. Hide amounts moves beside the total on Net worth here; the rest of Net worth is 07. Desktop headers only take the shared title size.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] One header component draws the title row on every phone page. The separate Back rows are gone.
- [ ] The title starts 28px down, or 8px below the safe area when that's lower, on every page. AWS stays full screen.
- [ ] Back, the title, the summary and up to three 44px buttons with + last follow the spec, with today's accessible names.
- [ ] The title is one line at 375px at normal size; the summary wraps under it, never beneath the buttons.
- [ ] The new browser check confirms title position, with and without a safe area, and the size of header buttons and Back.
- [ ] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [ ] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [ ] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.
