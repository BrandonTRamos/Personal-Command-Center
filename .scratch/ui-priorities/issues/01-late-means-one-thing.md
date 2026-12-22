# 01: Late means one thing

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Red means late, and the late count is the same wherever it appears. A task is late when it was due before today, or is due today and its time has passed, and it's neither done nor waiting. All late tasks sit in one Late group that says how late each one is. High priority becomes an amber "High" label, so it no longer looks late.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Phone Today, desktop Today and Tasks give the same late count for the same tasks. The demo shows 2 on each.
- [x] On phone Today, tasks due and tasks late don't overlap. The demo shows 3 due and 2 late.
- [x] Tasks past their time today are in the Late group, not Today. Waiting and done tasks are never late.
- [x] Move to today skips tasks already due today, is hidden when that leaves none, and keeps its Undo rules.
- [x] Late tasks read "1 day late", "2 days late" or "since 8 AM". The accessible name includes the full due date and time.
- [x] Task counts and the group say "late". Search finds late tasks by "late" and "overdue".
- [x] High priority is an amber "High" label with at least 4.5:1 contrast in both themes. The red bar on high-priority rows is gone, the High filter chip is amber, and rows no longer say "Normal".
- [x] A task that is both high priority and late shows both signals.
- [x] Reordering still works within a group and the saved order is kept.
- [x] Unit tests cover earlier days, the exact due time, past time today, waiting, done, the wording, and Move to today.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
