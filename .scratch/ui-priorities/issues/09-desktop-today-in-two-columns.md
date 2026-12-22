# 09: Desktop Today in two columns

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Desktop Today shows the whole day at once: Up next and Your brief on the left, Tasks and Schedule on the right.

**Blocked by:** 07 (Shorter phone Today)

**Status:** done

- [x] At 1200px and wider there are two columns, about 1.2 to 1. The right column is Tasks, Schedule, then the briefing card.
- [x] From 900px to 1199px the same cards stack in one column.
- [x] Tasks and Schedule are both visible, and the switch between them is gone. One day switch changes both. Up next and Your brief stay on today.
- [x] Schedule is a short list with all-day events and free gaps, and clicking an event opens its details.
- [x] Every brief item that needs Brandon is open.
- [x] The late count, Add task and research shortcut are in the header.
- [x] At 1440×900 with the demo data, the first task is in view without scrolling.
- [x] The desktop Today browser checks cover 1000px and 1440px.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
