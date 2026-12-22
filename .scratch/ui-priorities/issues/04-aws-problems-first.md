# 04: AWS problems first

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Opening AWS shows anything broken straight away, in one card at the top with a way to act on it. Apps, EC2 and Costs are already open below.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The card lists production deploys whose latest finished run failed and running instances failing a health check. A deploy running after a failure is worded so it's clear a new one is under way.
- [x] One problem shows its name, time and commit title. Several show a row each.
- [x] Buttons open the existing app or instance details. Open app appears only when the app has an address.
- [x] With no problems there is no card. A problem from saved data always shows its time.
- [x] The problem list is a pure function that the AWS summary on More also uses, so the two always agree. Unit tests cover none, one, several, a deploy running after a failure, and stopped instances.
- [x] Apps, EC2 and Costs start open on phone and desktop and can be closed. On the phone, Costs is one row with the month so far that opens to the full section.
- [x] The page makes no more AWS or Cost Explorer requests than before.
- [x] On the phone, AWS stays full screen with Back to More and no tab bar.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
