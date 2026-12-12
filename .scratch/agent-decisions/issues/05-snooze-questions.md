# 05: Snooze questions

**What to build:** Brandon can set a question aside until later. Your brief offers only times that leave a chance to answer. The same question returns with its original choices, links and deadline.

**Blocked by:** 03 — Prevent duplicates and manage expiration

**Status:** ready-for-agent

Acceptance criteria

- [ ] On phone and desktop, offer the existing brief Snooze times strictly before the deadline. Hide Snooze when no option fits. Support touch, keyboard and accessible labels. Closing the picker leaves the question unchanged.
- [ ] Only the signed-in app can snooze a current pending question. Atomically reject stale requests, past wake times, times at or beyond expiry and changes to resolved decisions. Save the wake time without changing the request or extending its deadline.
- [ ] Announce the result. A successful snooze hides the question from both counts and updates All clear. The requesting key sees `snoozed` with `snoozedUntil` and no choice. Retrying the original post neither duplicates nor wakes it.
- [ ] At the wake time, return the same question to pending, remove the active snooze field from agent results and restore the open count exactly once. Re-evaluate across midnight, on resume and after reload. If the deadline has passed, show the agent `expired` and keep the question off Today.
- [ ] Use a controlled clock and the shared brief tests to cover exact wake and deadline boundaries, tomorrow morning, daylight-saving changes and a resume after expiry. Verify the agent view and both layouts with fictional data. Confirm ordinary Snooze and Undo still work.
