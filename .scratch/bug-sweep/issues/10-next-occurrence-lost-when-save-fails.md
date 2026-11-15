# 10: A next occurrence that fails to save is never tried again

**What to build:** When the server can't create the next occurrence of a completed repeating task (a brief outage, a throttled write), it is created later by itself. A completed repeating task whose series hasn't ended always ends up with an open next occurrence.

**How it shows up today:** Nothing visible at the time. The task is completed and no next occurrence ever appears. There is no error in the app and no retry, so the series just stops. Home maintenance items have a "Retry next occurrence" path for this; ordinary repeating tasks have none.

**Why (found by reading the setup, not observed in production):** The next occurrence is made by a function fed from the task table's change stream. A failing batch of changes is retried three times in quick succession and then dropped, with nowhere for it to go and nothing that looks for the gap afterwards. Every completion in that batch loses its next occurrence. This is hardening against a rare failure, not a bug seen happening.

**Blocked by:** 01 (same function and the same rules about a task's link to its next occurrence).

**Parallel:** Safe alongside every ticket except 01, which it waits for. Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** ready-for-agent

- [ ] A completed repeating task with no next occurrence gets one without user action, within a day at most
- [ ] Series that have really ended (count used up, end date passed) are left alone
- [ ] A task completed and then unchecked is left alone
- [ ] Running the repair twice never creates a second next occurrence
- [ ] Home maintenance items keep their own retry path, unchanged
- [ ] The PR says what infrastructure, if any, was added and what it costs (the repo's rule for infrastructure changes); a fix that needs none is preferred
