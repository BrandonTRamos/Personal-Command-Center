# 01: A repeating task stops repeating after a quick Undo

**What to build:** Completing a repeating task and tapping Undo within a second or two must leave the task exactly as it was: open, with no leftover link to a next occurrence. Completing it again later must create the next occurrence, as it does for any repeating task.

**How it shows up today:** Swipe a repeating task done on Today, tap Undo straight away, then complete it again later (that day or any other). No next occurrence appears and the series silently ends.

**Why (found by reading the code, not yet reproduced):** The server makes the next occurrence a moment after a completion and then records it on the completed task (`nextId`). When the Undo is saved before that record is written, the undo step works from a copy of the task that has no `nextId`: it deletes the new occurrence but leaves the `nextId` that was written in between. The task is now open with a `nextId` pointing at a deleted task, and a completion is only acted on when the task has no `nextId`. The same dead end is reached if the next occurrence is deleted by hand and the earlier one is unchecked and completed again.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep except 10, which waits for this one (both change the task-repeat function and its decision rules). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] A test reproduces the sequence first: complete, undo before the next occurrence is recorded, complete again; it fails before the fix
- [x] After a quick Undo the task is open with no `nextId`, and no orphan next occurrence is left behind
- [x] Completing a task whose `nextId` points at a task that no longer exists creates a new next occurrence
- [x] A normal complete, a normal Undo, and adopting an occurrence an older app version made still behave as before
- [x] Home maintenance occurrences (their own path) are unchanged

## Comments

- 2026-11-20: Fixed in PR #35, merged to main. Every acceptance box above is ticked.
