# 02: Shorter brief on the phone

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** On the phone, Your brief shows one open item and puts the rest in single rows. Finishing the open item opens the next, so the brief can be worked top to bottom without filling the screen. Desktop keeps every item open.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The oldest item starts open. Every other item is one row with its agent icon, its text on one line, and a question's deadline or the number of links.
- [x] Tapping a row opens it and closes the last one. Rows report open or closed to screen readers and work from the keyboard.
- [x] Checking off, making a task, snoozing, answering or dismissing the open item opens the next.
- [x] A refresh or a newly arrived item never changes which item is open.
- [x] Links, Make task, Snooze, answers, Dismiss, Undo and feedback work as before.
- [x] A folded question sends nothing, and its saving, uncertainty and expiry safeguards are unchanged. Its feedback stays reachable.
- [x] The rule for which item is open is a pure function with unit tests, including removal, expiry and arrival.
- [x] The questions browser checks pass in Chromium and WebKit, updated where they expect every item open.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
