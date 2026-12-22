# 08: Updates fold away

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** An agent can mark a brief item as an update that needs nothing from Brandon. Updates fold into one row, and the heading says how many items need him.

**Blocked by:** 02 (Shorter brief on the phone)

**Status:** done

- [x] Brief items have an optional `kind` whose only value is `update`. Items without it need Brandon, so existing items and agents behave as before.
- [x] `add_summary` accepts `kind: "update"` and tells agents to use it only when no action is needed. Other values, and `kind` together with `decision`, are refused with a readable error. `get_today` returns it.
- [x] The heading reads like "3 need you · 2 updates". With nothing left that needs him it reads All clear with the smaller radar, and any updates stay as the folded row.
- [x] The updates row starts folded each time Today opens. Opened, each update can be checked off, snoozed or made into a task as other items can.
- [x] Questions always count as needing Brandon.
- [x] Notifications and the icon badge count updates as they count other items.
- [x] Demo data marks the spending and car registration items as updates.
- [x] Unit tests cover the split, order, snoozed items, done count and All clear with updates left. MCP handler tests cover valid, missing and invalid `kind`, `kind` with `decision`, and `get_today`.
- [x] The agent setup docs explain when to use it.
- [x] The PR says that this adds one optional field, no new infrastructure and no running cost.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
