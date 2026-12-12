# 02: Answer questions

**What to build:** Brandon can tap one choice in Your brief and see exactly which answer was saved. The requesting agent can retrieve it on a later run. The answer records a preference only. For example, choosing a visit time leaves the House Job unchanged until someone arranges the appointment.

**Blocked by:** 01 — Post and display questions

**Status:** ready-for-agent

Acceptance criteria

- [ ] Show all choices as inline buttons on phone and desktop. Support keyboard activation, visible focus, accessible names, wrapping labels and separate touch targets at least 44 points across and tall on the phone. Opening a reference link never submits a choice.
- [ ] Only the signed-in app can answer. Atomically verify that the decision is current, pending, before its deadline by server time and offers that choice ID. Reject fabricated choices, stale changes and attempts by agents to supply answers. Preserve the original request.
- [ ] The first successful answer wins. Retrying that choice returns the original result and server timestamp. A competing choice cannot replace it. Return the saved state so clients can reconcile differences.
- [ ] Disable repeat taps while saving. On success announce “Answer saved” with the selected label, remove the question from the open list and count it once as done on the local day of the answer. Keep All clear accurate. No answer Undo is offered. Preserve Undo for an ordinary item.
- [ ] If saving fails, show accessible feedback and avoid claiming success or automatically submitting again. Ticket 06 covers uncertain outcomes and recovery across devices.
- [ ] Only the issuing key sees `answered`, `choiceId`, `choiceLabel` and `answeredAt` through `get_today`. Reads leave the answer available for seven days after it was recorded, including across midnight and after the original deadline. No external call, booking, task, message or permission change follows a tap.
- [ ] Test the round trip through the signed-in write boundary and MCP readback, including duplicate taps, competing choices, an invalid choice and a write at the deadline. Verify the saved result after reload and exercise confirmation on both layouts with fictional data.
