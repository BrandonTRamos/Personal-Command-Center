# 02: Undo after snoozing a carried-over brief item removes it from the brief

**What to build:** Undo after a snooze must put the brief item back exactly as it was before that snooze, including an earlier snooze time it already had. An item that was showing before the snooze must be showing again after Undo.

**How it shows up today:** Yesterday, snooze a brief item until tomorrow morning. Today it is back on the brief. Snooze it again (say, for an hour) and tap Undo. The item disappears from the brief for good, with no way to get it back, and agents no longer see it under today in `get_today`, so they may add it again.

**Why (found by reading the code):** An item written for an earlier day only belongs to today's brief because its snooze ended today. Undo clears the snooze time instead of restoring the one the item had, so the item goes back to belonging to its original day. Both the live app and demo mode do this.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep (it only touches the brief's snooze and Undo). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] A test covers the case first: an item from an earlier day, snoozed into today, snoozed again, then Undo; it fails before the fix
- [x] After Undo the item is on today's brief with its earlier snooze time restored
- [x] Undo of a first snooze (an item with no earlier snooze) still clears the snooze
- [x] Demo mode behaves the same as the live app
- [x] Undo for "checked off" and "Make it a task" is unchanged

## Comments

- 2026-11-20: Fixed in PR #36, merged to main. Every acceptance box above is ticked.
