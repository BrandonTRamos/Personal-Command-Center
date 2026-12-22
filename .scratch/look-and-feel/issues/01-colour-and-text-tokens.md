# 01: One job for each colour, seven text sizes

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec sections "Colour" and "Text, corners and spacing", on every page and sheet. The new tokens, the seven sizes, three weights and corner sizes exist and every style uses them. Colours do only the job the table gives them. This ticket restyles what's there: it doesn't change the markup of switches, chips and row details (02), headers (03) or any page's layout (04 to 07). It also starts the one new browser check described under "Testing Decisions", which 02 and 03 extend.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The colour table's tokens exist with the spec's Light and Dark values. Tokens nothing uses afterwards are removed.
- [x] Selected views, chips, days, open page and open item use the two strengths of "selected", never green. Calendar's today, High chip and same-day rules follow the spec.
- [x] Red in lists and counts means only late or failed; its three other uses stay.
- [x] Every visible text size is one of the seven tokens, with three weights, apart from the spec's exceptions. Text under 20px has no letter spacing, and all-capitals labels are sentence case.
- [x] Tab bar labels are 12px and five tabs fit at 375px, also with text 25% larger.
- [x] Something in `npm run check` stops a new text size or weight from being added outside the tokens (story 65).
- [x] The new browser check covers text sizes, contrast, the selected fill and sideways scrolling on the ten phone and nine desktop pages, in Light and Dark, in about a minute. It isn't required on pull requests yet (08).
- [x] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [x] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [x] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.

## Comments

- 2026-12-22: Done in #145.
