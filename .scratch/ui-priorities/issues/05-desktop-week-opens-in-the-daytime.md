# 05: Desktop week opens in the daytime

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** The desktop week opens on the hours that matter. Trips and overnight events are bars across the top, so they no longer stretch the grid to midnight.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] All-day events and timed events covering more than one day are bars. An event ending at exactly midnight covers one day.
- [x] A bar joins neighbouring days, shows real start and end times when it has them, stacks without overlap, and is cut at the edges of the week.
- [x] Merged events and calendar colours work in bars as they do in blocks.
- [x] Hours run 7 AM to 7 PM by default and grow only for early or late events within one day.
- [x] The grid scrolls inside its card and opens near now this week, or near the first event in other weeks. It moves again only when the week changes or its events first arrive.
- [x] With the demo's camping trip and overnight migration, 9:30 AM Standup is in view on opening at 1440×900.
- [x] The phone day view behaves as before.
- [x] Unit tests cover crossing midnight, ending at midnight, starting before the week, stacking, merged events, and the hour range ignoring bars.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
