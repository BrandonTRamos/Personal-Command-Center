# 04: AWS problems first

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Opening AWS shows anything broken straight away, in one card at the top with a way to act on it. Apps, EC2 and Costs are already open below.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The card lists production deploys whose latest finished run failed and running instances failing a health check. A deploy running after a failure is worded so it's clear a new one is under way.
- [ ] One problem shows its name, time and commit title. Several show a row each.
- [ ] Buttons open the existing app or instance details. Open app appears only when the app has an address.
- [ ] With no problems there is no card. A problem from saved data always shows its time.
- [ ] The problem list is a pure function that the AWS summary on More also uses, so the two always agree. Unit tests cover none, one, several, a deploy running after a failure, and stopped instances.
- [ ] Apps, EC2 and Costs start open on phone and desktop and can be closed. On the phone, Costs is one row with the month so far that opens to the full section.
- [ ] The page makes no more AWS or Cost Explorer requests than before.
- [ ] On the phone, AWS stays full screen with Back to More and no tab bar.
- [ ] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.
