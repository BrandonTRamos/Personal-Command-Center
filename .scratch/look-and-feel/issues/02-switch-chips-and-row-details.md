# 02: One switch, one chip, plain row details

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec section "Switches, chips and rows", on every page, sheet and Settings.

**Blocked by:** 01

**Status:** done

- [x] One switch component replaces the three styles everywhere the spec names. Its selected state is still announced as now.
- [x] Filter chips share one style, and an unselected High chip keeps its amber word.
- [x] Row details are one line of 14px words with no pills, on one baseline, and lateness is red words at the right. Notes, reminders and repeats still show on phone rows.
- [x] Accessible wording is unchanged, including the full due date. Targets are at least 44px.
- [x] The new browser check confirms chosen views, chips and days share one fill that isn't green.
- [x] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [x] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [x] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.

## Comments

- 2026-12-22: Done in #145.
