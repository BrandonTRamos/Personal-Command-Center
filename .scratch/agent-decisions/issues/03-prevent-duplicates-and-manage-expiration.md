# 03: Prevent duplicates and manage expiration

**What to build:** An agent can retry a post without making Brandon see the same question twice. Pending questions stay in Today across midnight and disappear when the offer expires. The agent can still check what happened.

**Blocked by:** 01 — Post and display questions

**Status:** ready-for-agent

Acceptance criteria

- [ ] Enforce one decision per issuing key and request key, including simultaneous posts. Identical retries return the original ID without changing content, dates or outcome. Reject a changed payload under the same key. A fresh request key or another issuing key identifies a separate request.
- [ ] Check for an existing request before rejecting a retry solely because its deadline passed. Keep duplicate protection through the record’s retention period, including after it leaves the agent’s read window.
- [ ] An unresolved question stays visible across local midnight until its deadline. At or after expiry, remove it from the brief and both counts, recompute All clear and report `expired` without a choice. Evaluate expiry on time changes, resume and reads independently of cleanup. Preserve any earlier final outcome.
- [ ] Use server time for agent results. Return all open decisions and those resolved in the last seven days, newest activity first. For expiry, measure from the original deadline, even when first observed later. Repeated reads never consume a result.
- [ ] Apply the existing brief cleanup schedule to decision records older than 90 days from creation. Keep the seven-day retrieval window separate from cleanup. Preserve existing summary cleanup.
- [ ] Test concurrent and conflicting retries through the MCP boundary. With a controlled clock, check midnight, daylight-saving changes, exact expiry, the seven-day read cutoff and 90-day cleanup. Use stored examples of resolved decisions so this ticket can run independently of ticket 02.
