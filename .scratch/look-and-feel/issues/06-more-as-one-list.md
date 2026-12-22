# 06: More says what's waiting in words

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec section "More". Stories 46 to 52.

**Blocked by:** 02, 03

**Status:** done

- [x] One card with five rows in the fixed order replaces the tiles and the AWS card. Settings, Appearance and Calendar sync stay under it.
- [x] More's summary rules return one shape for every page: a description and an optional status with words and one of three tones.
- [x] Notes, Orders and AWS status words come from the same rules as the rail's counts.
- [x] "Stale" is gone, and states such as researching, booked and deploying are in the description.
- [x] There's no Net worth amount, query, subscription or AWS check on More.
- [x] Pure tests cover every case the spec lists for More's summaries, including agreement with the rail.
- [x] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [x] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [x] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.

## Comments

- 2026-12-22: Done in #145.
