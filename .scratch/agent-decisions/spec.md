# Agent decisions in Today’s brief

Status: ready-for-agent

## Problem Statement

When an agent needs my input, it can leave a question in Your brief. I can check it off, snooze it or make a task. None of those actions tells the agent which option I chose. I have to find the original conversation, repeat the context and hope the agent sees my reply before the options expire.

## Solution

Let an agent put a question with answer buttons directly in Your brief on Today. Show who asked, what each choice means and when the offer expires. I can answer in one tap, snooze the question or dismiss it without answering. The agent can read my saved choice on its next run.

For example, a House agent asks, “Which visit should I request for the furnace inspection?” The choices are **Tuesday at 10 AM**, **Friday at 2 PM** and **Skip this visit**. If I choose Friday, Today confirms **Answer saved · Friday at 2 PM**. The agent still has to check availability and arrange the visit. Only an agreed appointment is Booked.

## User Stories

1. As Brandon, I want questions beside the rest of Your brief so that I can handle them during my usual morning check.
2. As Brandon, I want to see the agent’s name beside each question so that I know who will receive my answer.
3. As Brandon, I want enough context and optional reference links to understand the request so that I can decide without finding the original chat.
4. As Brandon, I want to see every choice at once so that I can compare the options before tapping.
5. As Brandon, I want choices such as “Ask for Friday” and “Skip this visit” so that my answer has a specific meaning beyond yes or no.
6. As Brandon, I want the deadline in my local time so that I can tell whether I have time to decide.
7. As Brandon, I want to answer directly on my iPhone or computer so that I can respond from either device in one step.
8. As Brandon, I want keyboard access, readable labels and tap targets that stay separate when text wraps so that I can confidently choose the intended answer.
9. As Brandon, I want immediate feedback while my choice saves so that I know the tap registered.
10. As Brandon, I want confirmation of the exact choice saved so that I know what the agent will receive.
11. As Brandon, I want the app to distinguish a recorded preference from a completed action so that I know whether a booking is confirmed.
12. As Brandon, I want a failed save to leave my question recoverable so that I can try again without guessing what went through.
13. As Brandon, I want the same answer to win across devices so that a stale screen cannot reverse my decision.
14. As Brandon, I want Snooze to bring the question back with the same choices so that I can decide later.
15. As Brandon, I want only snooze times before the deadline so that I do not accidentally miss my chance to answer.
16. As Brandon, I want unanswered questions to survive midnight so that yesterday’s request stays visible while it is still relevant.
17. As Brandon, I want to dismiss a question without picking an option so that I can decline to decide without implying consent.
18. As Brandon, I want expired questions to leave my brief automatically so that I cannot accept a stale offer.
19. As Brandon, I want ordinary brief items to keep their existing actions and Undo so that answering questions does not change how I clear updates.
20. As an agent, I want to post a question with stable choice identifiers so that I can interpret the reply without parsing prose.
21. As an agent, I want to retry a post after a timeout so that a lost response does not create duplicate questions.
22. As an agent, I want to see pending and snoozed questions so that I can wait without asking again.
23. As an agent, I want to retrieve a saved choice and its timestamp on a later run so that I can pick up work even after the day changes.
24. As an agent, I want to distinguish dismissal, expiry and an explicit negative answer so that I take only the action Brandon selected.
25. As an agent, I want the same decision identifier on every read so that I can avoid acting on a reply twice.
26. As Brandon, I want only the requesting agent to receive my reply so that another agent with access to Today cannot use it.
27. As Brandon, I want answering to leave agent permissions unchanged so that a choice cannot grant access to other parts of Command Center.

## Implementation Decisions

### Asking and reading

- Extend the existing `add_summary` tool with an optional `decision` object. The existing text is the question, with the same 500-character limit and up to three existing reference links. Keep ordinary calls and their responses unchanged.
- Require a caller-supplied `request_key`, an ordered `choices` list of two to four options and an absolute `expires_at` timestamp with a time zone. Accept deadlines in the next seven days. Each choice has an `id` and a plain-text `label`. Limit request keys and choice IDs to 1–64 letters, digits, hyphens or underscores. Trim labels, require 1–60 characters and reject duplicate IDs or labels, ignoring case for labels. Reject the whole request on invalid input. Never silently publish a regular item instead.
- Require both `add_summary` and `get_today` on the same authenticated key for a question. Use the server’s authenticated agent name for display and a private, stable identifier derived from the issuing key for ownership. Names can repeat. Never expose credentials or key hashes in the brief, tool output or logs. Retain existing key checks and rate limits. No agent tool can submit an answer.
- Create once per issuing key and request key. Return a stable decision ID in the usual `id` field. An identical retry returns the same ID even after resolution while the record is retained. A changed payload under that key fails without editing the original. Check existing requests before rejecting a retry solely because its deadline passed. A genuinely new request needs a fresh key.
- Add a separate `decisions` collection to `get_today` for the issuing key. Return `id`, `requestKey`, `text`, `choices`, `expiresAt` and `status` (pending, snoozed, answered, dismissed or expired). Include `snoozedUntil` only during a snooze and `choiceId`, `choiceLabel` and server time `answeredAt` only for an answer. Keep decisions out of both ordinary summary arrays. Other keys see none of these records, even with the same display name. A replacement key cannot retrieve its predecessor’s decisions.
- Return all open decisions plus those answered, dismissed or expired in the last seven days, newest activity first. Use server time across midnight. A read leaves the result available for recovery. Agents must track processed decision IDs, respect the original deadline and recheck that the proposed action is still possible before acting. Reading an answer provides no guarantee of exactly-once execution elsewhere.

### Recording a decision

- Give each decision its own durable record alongside ordinary summaries. This keeps older clients from clearing a question as an ordinary update and lets an open question span several brief days. Store the immutable request, display source, private ownership reference, creation time, deadline and any snooze or final outcome. Use the existing brief cleanup schedule and 90-day retention from creation for duplicate protection. The shorter agent read window still applies.
- A new question is pending. Snooze temporarily hides it. At the wake time it is pending again. Answered, dismissed and expired are final. At or after the deadline any unresolved question is expired, even when the cleanup job has not run. A saved answer stays answered after the deadline.
- Only the signed-in app can submit a choice, dismiss or snooze. Enforce the offered choice IDs, deadline and current state on the server in an atomic write. Reject stale writes against a changed record, including a snooze from another device. A retry of the same successful answer returns the original result and timestamp. A competing answer cannot replace it. Return the authoritative state for reconciliation.
- An answer records a choice only. It triggers no external call, booking, task, message or permission change. Dismissal and expiry carry no choice. An explicit “Skip” choice is an answer. Neither silence nor a missing record implies approval.

### Today on both clients

- Share the brief presentation and rules across the Web app and iPhone app. Mix visible questions with ordinary items in the existing oldest-first order. Show the agent, question, links, local deadline, inline answer buttons, Snooze and a separate Dismiss action. Keep links visually distinct from choices. Provide accessible names, visible focus and at least 44-point touch targets on the phone.
- Use the brief’s existing Snooze options, excluding times at or beyond expiry. Hide Snooze when none fit. Show pending questions even if created on an earlier day. Re-evaluate on wake, resume, date change and live updates. Never show a check-off control or Make task for a question.
- Count visible questions as open. Count answers and dismissals once on the local day they were recorded. Snoozed and expired questions contribute to neither count while hidden. Keep All clear accurate. An ordinary item’s existing Undo remains independent.
- Disable repeat taps while saving. Show the selected label on confirmation and remove the resolved question from the open list. Answers and dismissals have no Undo because the agent may already have read them. Announce confirmation and errors to assistive technology.
- On a failed or uncertain save, refresh the record before offering a retry. Show any winning answer or explain that the question expired, was dismissed or was snoozed elsewhere. If the server is unreachable, show that the result is unconfirmed. Saved copies are read-only offline. Never queue answers for automatic submission. Apply existing sign-out and session-loss cleanup to saved decisions.
- Keep tool descriptions and demo data in step with these rules. Use fictional examples throughout. Preserve the current behavior of ordinary summaries, Briefings, Notes research and House bookings.

## Testing Decisions

Test observable behavior through the existing MCP request handler, shared brief rules and Today screen. Assert what the agent receives, what Brandon sees and which answer survives a reload. Avoid assertions about component structure, database calls or private helper names.

- **Agent API.** Extend the existing MCP request tests with an in-memory store, following the scoped tool and Note follow-up examples. Cover valid requests, invalid choices and dates, repeated and conflicting keys, ordinary calls, same-name callers with different keys, missing permissions, revoked keys and attempts to supply an answer. Read back each state through `get_today`, including the next day and the seven-day boundary.
- **Decision lifecycle.** Follow the existing brief day, Snooze and Undo tests with a controlled clock. Cover midnight, a daylight-saving change, exact wake and expiry instants, counts, dismissal versus a negative answer and independent ordinary items. Through the authenticated write boundary, race two clients against the same persisted question in an isolated test environment. Verify only one outcome survives, including after a lost response, duplicate tap or stale snooze. A fake store alone cannot prove this guarantee.
- **Interface.** Exercise the complete flow with fictional data on a narrow phone and desktop, including long options, keyboard navigation, accessible feedback, reference links, confirmation, offline reading, failure and recovery. Check two signed-in test clients converge without a manual reload. Confirm the posting agent retrieves the winning answer and another agent cannot. Verify the existing brief actions still work alongside questions. Use demo mode for presentation checks and isolated test data for persistence and synchronization.

## Out of Scope

Free-text replies, multiple selections, multi-step conversations, editing a published question, changing an answer, a decision history screen, new push notifications, answering from notifications, agent wake-ups, automatic execution and changes to House booking rules or Calendar permissions.

## Further Notes

**Decision** means a time-limited question in Your brief for which Brandon can select at most one choice. **Answer** means the choice Brandon saved. A decision belongs to Your brief on Today. Briefings remain separate agent-published editions.

The choice limits, deadlines, retrieval window and key ownership rules are proposed defaults for this first version. Agents that rotate keys should finish outstanding requests before rotation when practical. After revocation, the replacement key must never infer an answer from an absent record.
