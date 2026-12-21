# 03: Orders by arrival

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Orders on the way are grouped by when they arrive: Late, Today, then Coming up. Each order is one short row with its arrival on the right, and orders that are late or arriving today have their buttons in view.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Late holds orders past their date or window, and any with Delayed status. Today holds orders arriving today or out for delivery. Everything else is in Coming up.
- [ ] An order is in the first group that fits. Groups are soonest first, undated orders are last, and empty groups are hidden.
- [ ] The status tiles and their filter are gone. The status is in each row's text.
- [ ] Late and Today orders show Track (or View order) and Mark arrived.
- [ ] Any other order offers Track (or View order) and Mark arrived in its sheet.
- [ ] Mark arrived keeps its Undo and writes only the fields it writes now. Swipe to delete in Done and the desktop Delivery details panel still work.
- [ ] The header's late count matches the Late group.
- [ ] Unit tests cover late, delayed with a future date, out for delivery, a date window and no date.
- [ ] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.
