# 03: Prevent duplicates and manage expiration

**What to build:** An agent can retry a post without making Brandon see the same question twice. Pending questions stay in Today across midnight and disappear when the offer expires. The agent can still check what happened.

**Blocked by:** 01 — Post and display questions

**Status:** done

Acceptance criteria

- [x] Enforce one decision per issuing key and request key, including simultaneous posts. Identical retries return the original ID without changing content, dates or outcome. Reject a changed payload under the same key. A fresh request key or another issuing key identifies a separate request.
- [x] Check for an existing request before rejecting a retry solely because its deadline passed. Keep duplicate protection through the record’s retention period, including after it leaves the agent’s read window.
- [x] An unresolved question stays visible across local midnight until its deadline. At or after expiry, remove it from the brief and both counts, recompute All clear and report `expired` without a choice. Evaluate expiry on time changes, resume and reads independently of cleanup. Preserve any earlier final outcome.
- [x] Use server time for agent results. Return all open decisions and those resolved in the last seven days, newest activity first. For expiry, measure from the original deadline, even when first observed later. Repeated reads never consume a result.
- [x] Apply the existing brief cleanup schedule to decision records older than 90 days from creation. Keep the seven-day retrieval window separate from cleanup. Preserve existing summary cleanup.
- [x] Test concurrent and conflicting retries through the MCP boundary. With a controlled clock, check midnight, daylight-saving changes, exact expiry, the seven-day read cutoff and 90-day cleanup. Use stored examples of resolved decisions so this ticket can run independently of ticket 02.

## Comments

### 2026-12-12 — PR #113

- MCP handler tests with fictional keys and an in-memory store covered concurrent posts, conflicts, a delayed read after an insert conflict, explicit dates, retries after expiry and retries after the result left the seven-day window. Only an explicit date participates in matching, so the server's new day never changes a retry.
- Stored examples covered an explicit negative answer, dismissal, snooze and expiry. Reads used server time, returned newest activity first and stopped returning each outcome exactly 168 hours after it took effect. An expired question's window starts at its original deadline. Ticket 02 supplies the answer write path and outcome fields in AppSync.
- The shared brief tests crossed local midnight and both clock changes in conjunction with the MCP tests. Chromium and WebKit passed `decisions.mjs` and `decision-expiry.mjs` at 375 and 1216 pixels, including one millisecond before expiry, the deadline itself, resume after another expiry, counts, All clear, ordinary Undo and saved-copy reload.
- The daily handler ran against isolated, paginated fictional data. It removed decisions older than 90 days from creation, kept the exact cutoff and preserved the ordinary summary date rule. Local synthesis confirmed a conditional insert, the optional request date and the Lambda runtime check. No live AWS calls or deployment.
- All 1,795 tests, lint, backend TypeScript and the Web and iPhone builds passed. The interactive architecture diagram showed both clients, the issuing key check and scheduled cleanup without overlaps.

### 2026-12-12 — PR #113 review follow-up

- Reproduced a lost ID on a retry one second after expiry when the first read missed a retained question. The MCP request test now returns the original ID on a second read, both before and after expiry. The bounded retry also leaves changed requests and genuinely new expired posts rejected.
