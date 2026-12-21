# 10: Tasks on the desktop week

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** The desktop week shows how many tasks are due each day, and uses the full page width. Calendar switches move to the header, and event details open when asked for.

**Blocked by:** 01 (Late means one thing), 05 (Desktop week opens in the daytime)

**Status:** ready-for-agent

- [ ] A row under the bars shows the number of tasks due each day, using the same per-day rule as Today. Days with none are empty.
- [ ] Today's entry includes the late count in red.
- [ ] Clicking a day's tasks opens Today on that day.
- [ ] Calendar switches are in the header, stay independent, and don't affect the tasks row.
- [ ] Clicking an event opens the existing details in a dialog, with join links, descriptions and merging. The side panel is gone.
- [ ] Everything can be reached and named by keyboard and screen reader.
- [ ] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [ ] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.
