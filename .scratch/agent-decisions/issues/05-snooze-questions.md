# 05: Snooze questions

**What to build:** Brandon can set a question aside until later. Your brief offers only times that leave a chance to answer. The same question returns with its original choices, links and deadline.

**Blocked by:** 03 — Prevent duplicates and manage expiration

**Status:** done

Acceptance criteria

- [x] On phone and desktop, offer the existing brief Snooze times strictly before the deadline. Hide Snooze when no option fits. Support touch, keyboard and accessible labels. Closing the picker leaves the question unchanged.
- [x] Only the signed-in app can snooze a current pending question. Atomically reject stale requests, past wake times, times at or beyond expiry and changes to resolved decisions. Save the wake time without changing the request or extending its deadline.
- [x] Announce the result. A successful snooze hides the question from both counts and updates All clear. The requesting key sees `snoozed` with `snoozedUntil` and no choice. Retrying the original post neither duplicates nor wakes it.
- [x] At the wake time, return the same question to pending, remove the active snooze field from agent results and restore the open count exactly once. Re-evaluate across midnight, on resume and after reload. If the deadline has passed, show the agent `expired` and keep the question off Today.
- [x] Use a controlled clock and the shared brief tests to cover exact wake and deadline boundaries, tomorrow morning, daylight-saving changes and a resume after expiry. Verify the agent view and both layouts with fictional data. Confirm ordinary Snooze and Undo still work.

## Comments

### 2026-12-12 — PR #113

- Both layouts offer the existing brief times that fall before the deadline. The last option disappears exactly one hour before expiry. Closing the picker keeps the question in place. Confirmation announces the wake time and leaves ordinary Undo alone.
- Chromium and WebKit passed `decisions.mjs`, `decision-snooze.mjs` and `decision-expiry.mjs` at 375 and 1216 pixels. Fictional examples covered touch, keyboard focus and cancellation, saving, All clear, overnight wake with the original choices, link and deadline, the last option disappearing while open, disconnected reload and resume after expiry. Chromium also passed the ordinary Snooze and Undo checks in `today-replay.mjs`.
- Controlled clocks checked the fall time change, exact wake and expiry, and MCP retry and readback. The issuing key saw the wake time only during the snooze. A retry kept the same ID and did not wake the question.
- Ten checks passed against isolated disk-backed DynamoDB Local with fictional app sessions, the actual response handler and MCP readback. Concurrent snoozes produced one winner. Attempts from an agent, invalid times, stale revisions even after wake, and changes to answered or dismissed questions failed. A current answer succeeded at the exact wake time.
- Local synthesis confirmed the shared mutation takes the optional wake timestamp and the Lambda runtime check passed. The diagram showed both clients, the decision function and the conditional write without overlaps. No live Cognito, AppSync, production data or physical device was used. Ticket 06 covers automatic cross-device updates and recovery after uncertain writes.
- Lint, backend TypeScript and the Web and iPhone builds passed. The full test rerun passed 1,802 tests. The ten opt-in persistence tests ran separately. An unrelated briefing preview timing check exceeded its 200 ms limit on one run, then passed alone and in the full rerun without changes.
