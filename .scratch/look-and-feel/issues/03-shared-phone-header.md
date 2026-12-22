# 03: Every phone title in the same place

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec section "Page header on the phone", on all ten phone pages. Hide amounts moves beside the total on Net worth here; the rest of Net worth is 07. Desktop headers only take the shared title size.

**Blocked by:** 01

**Status:** done

- [x] One header component draws the title row on every phone page. The separate Back rows are gone.
- [x] The title starts 28px down, or 8px below the safe area when that's lower, on every page. AWS stays full screen.
- [x] Back, the title, the summary and up to three 44px buttons with + last follow the spec, with today's accessible names.
- [x] The title is one line at 375px at normal size; the summary wraps under it, never beneath the buttons.
- [x] The new browser check confirms title position, with and without a safe area, and the size of header buttons and Back.
- [x] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [x] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [x] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.

## Notes

- Header: `src/components/PhoneHeader.tsx`. Its check is `headerProblems` in `scripts/radar/page-rules.mjs`, run by `shared-rules.mjs`.
- Hide amounts sits level with "Total net worth", not with the figure: inside the card, the 44px total and a 44px button don't fit on one line at 375px. Ticket 07 removes the card, so it can move onto the figure's line as drawn. On desktop it stays in the header.
- House has no summary today and none was added. Its Back and Search are centred on the title.
- The Net worth, maintenance, `house-orders`, `07-accounts`, `08-states` and `more-updates` checks still stop where they did before this ticket, on expectations unrelated to the header. The Net worth check's header part was updated and passes.

## Comments

- 2026-12-22: Done in #145.
