# 04: Undo of "Make it a task" can lose the item

**What to build:** Undo always wins. After Make it a task on a note or a brief item, tapping Undo leaves the item back where it was and no task, whatever the connection is doing. Spec: `../spec.md`, item 4.

**How it shows up today:** On a slow connection, tap Make it a task on a note, then Undo before the task has saved. The note comes back for a moment, then disappears for good; there is no task either. The same sequence on a brief item leaves it checked off with no task.

**Why (found by reading the code; the sequence was reproduced against the pending-changes logic):** Marking the note or brief item as moved waits until the task has saved. Undo sends its own change straight away. When Undo is tapped first, its change reaches the server before the "moved" one, which then lands last and hides the item again. The task's delete can also go out before its create has landed.

**Decisions already made (see the spec):**
- Writes to the same row go out in the order they were made: a write waits for any earlier write to that row to settle before its save runs. What's on screen still changes at once.
- This covers the notes list, the brief list and tasks, through the shared instant-change layer, from one small module with no React or backend imports.
- A delete queued behind a create that failed is dropped without an error message.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep. Every ticket adds a CHANGELOG line; keep both lines.

**Status:** done

- [x] A test reproduces "move, then Undo before the task saves" first and fails before the fix
- [x] Two writes to one row run in order even when the first is slow; writes to different rows don't wait on each other
- [x] A failed first write doesn't block the write queued behind it
- [x] A delete queued behind a failed create of the same row is dropped with no error message
- [x] After Make it a task then a quick Undo on a note: the note is visible, its link to a task is cleared on the server, and the task is gone
- [x] The same for a brief item: back on the brief, not checked off, no task
- [x] A brief item that was snoozed before still gets its earlier snooze time back on Undo
- [x] When the task can't be saved, the note or brief item comes back with the existing red message, as today
- [x] The item reappears the moment Undo is tapped (no waiting on the network)
- [x] Checked in a browser in demo mode: Make it a task and Undo on a note and on a brief item
- [x] `CHANGELOG.md` has a Fixed line; `AGENTS.md` (Instant changes) is updated
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
