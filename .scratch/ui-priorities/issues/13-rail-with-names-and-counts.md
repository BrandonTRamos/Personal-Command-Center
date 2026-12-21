# 13: Rail with names and counts

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** The desktop rail names each page and says what's waiting there, such as "1 late" beside Orders.

**Blocked by:** 01 (Late means one thing), 03 (Orders by arrival), 04 (AWS problems first)

**Status:** ready-for-agent

- [ ] At 1200px and wider the rail is about 196px wide with names. From 900px to 1199px it stays an icon rail with labels on hover, and counts become dots.
- [ ] It counts late tasks, unread briefings, notes with new research or answers, late orders and AWS problems. Zero shows nothing.
- [ ] Each count matches its page, using the same rules.
- [ ] Late and failed are red and say so in words in the wide rail for Orders and AWS. Other counts use the accent colour. Accessible names include the count.
- [ ] Orders and AWS counts come from copies saved on the device. The rail never queries, subscribes or starts an AWS check. A page not yet opened on this device shows no count.
- [ ] No money is shown.
- [ ] Sync status shows its text in the wide rail. Appearance is in Settings only.
- [ ] All pages, including desktop Today in two columns if it has shipped, fit beside the wide rail at 1200px.
- [ ] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.
