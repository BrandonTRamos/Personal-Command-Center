---
name: implement-improvements
description: Implement an item from improvements.md.
---

1. List items with `rg -n '^## ' improvements.md`. Take only the requested item, otherwise the first without a done mark. If none remain, report that and stop.
2. Read the introduction, that section and overlapping items by line range. Verify against today's code. Estimates and status may be stale.
3. Complete and verify the item under the repository rules. Preserve unrelated behavior.
4. Only after full verification mark it done, summarize the change and limits, and update the introductory status if needed. Preserve other items. If blocked, leave it open and report what remains.
