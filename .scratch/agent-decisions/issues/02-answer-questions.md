# 02: Answer questions

**What to build:** Brandon can tap one choice in Your brief and see exactly which answer was saved. The requesting agent can retrieve it on a later run. The answer records a preference only. For example, choosing a visit time leaves the House Job unchanged until someone arranges the appointment.

**Blocked by:** 01 — Post and display questions

**Status:** done

Acceptance criteria

- [x] Show all choices as inline buttons on phone and desktop. Support keyboard activation, visible focus, accessible names, wrapping labels and separate touch targets at least 44 points across and tall on the phone. Opening a reference link never submits a choice.
- [x] Only the signed-in app can answer. Atomically verify that the decision is current, pending, before its deadline by server time and offers that choice ID. Reject fabricated choices, stale changes and attempts by agents to supply answers. Preserve the original request.
- [x] The first successful answer wins. Retrying that choice returns the original result and server timestamp. A competing choice cannot replace it. Return the saved state so clients can reconcile differences.
- [x] Disable repeat taps while saving. On success announce “Answer saved” with the selected label, remove the question from the open list and count it once as done on the local day of the answer. Keep All clear accurate. No answer Undo is offered. Preserve Undo for an ordinary item.
- [x] If saving fails, show accessible feedback and avoid claiming success or automatically submitting again. Ticket 06 covers uncertain outcomes and recovery across devices.
- [x] Only the issuing key sees `answered`, `choiceId`, `choiceLabel` and `answeredAt` through `get_today`. Reads leave the answer available for seven days after it was recorded, including across midnight and after the original deadline. No external call, booking, task, message or permission change follows a tap.
- [x] Test the round trip through the signed-in write boundary and MCP readback, including duplicate taps, competing choices, an invalid choice and a write at the deadline. Verify the saved result after reload and exercise confirmation on both layouts with fictional data.

## Comments

### 2026-12-12 — PR #113

- The signed-in app sends the question ID, creation time, revision and choice ID through `respondToDecision`. The new decision Lambda checks the user pool identity and uses one conditional update on the Decision table. No booking, task, message or permission change follows. The first answer and its timestamp survive retries and competing requests.
- Three opt-in tests passed against disk-backed DynamoDB Local in an isolated network namespace. Fictional sessions stood in for AppSync authentication. The real resolver and MCP handler covered concurrent clients, duplicate and competing choices, an agent session, invalid choice, stale revision, exact deadline, fresh clients and repeated reads by same-name agents with different keys. Controlled-clock tests covered the seven-day cutoff and local done counts.
- The Today checks passed in Chromium and WebKit at 375 and 1216 pixels with fictional data. They covered wrapping, focus, keyboard and touch activation, reference links, pending and failed saves, winning labels, All clear, ordinary Undo and a saved answer after reload without a second feed. Chromium’s Today replay also passed.
- `npm test` passed 1,788 tests with the three isolated tests run separately. Lint, backend TypeScript, Web and iPhone builds, local Lambda synthesis and the interactive architecture check passed. The new function uses Node.js 24.
- No live AWS, Cognito, AppSync or physical device checks. Direct table writes do not publish model updates. Cross-device synchronization and recovery from uncertain outcomes remain with ticket 06.
