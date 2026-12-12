# 04: Dismiss questions

**What to build:** Brandon can dismiss a question without choosing an answer. The requesting agent can distinguish dismissal from an explicit negative answer such as “Skip this visit.”

**Blocked by:** 02 — Answer questions

**Status:** done

Acceptance criteria

- [x] Show a separate, clearly named Dismiss action on pending questions in both layouts. It works by touch and keyboard and stays distinct from the agent’s choices and reference links.
- [x] Only the signed-in app can dismiss. Atomically accept dismissal of a current pending question before its deadline. A stale or competing request cannot overwrite a saved answer or reopen a dismissed question.
- [x] Disable repeat actions while saving, announce success or failure and clear the question only after a confirmed result. Count a dismissal once as done on its local day. Update All clear. Offer no Undo for dismissal and keep ordinary Undo independent.
- [x] The issuing key can retrieve `dismissed` for seven days from dismissal with no choice or answer timestamp. An explicit “Skip” remains `answered` with the selected choice. Neither dismissal nor silence implies permission to act.
- [x] Test both outcomes through Today and MCP readback with fictional examples. Cover repeated dismissal, a competing answer, dismissal at the deadline, local-day counts and rejection of attempts to dismiss through MCP.

## Comments

### 2026-12-12 — PR #113

- Both Today layouts offer Dismiss separately from the choices and links. The shared signed-in response records a dismissal without a choice. The first answer or dismissal stands. Today announces that outcome and leaves ordinary Undo available.
- All seven isolated DynamoDB Local tests passed, including a concurrent dismissal and answer, repeat dismissal, stale and invalid requests, the deadline and private MCP readback. Controlled-clock tests verified local-day counts and the seven-day cutoff. MCP rejected dismissal attempts.
- Chromium and WebKit passed at 375 and 1216 pixels with fictional data, including touch and keyboard use, failed saves, disabled buttons, confirmation, All clear, Undo and reload. A separate local Chromium check connected Today to the real resolver and disk-backed database through a test adapter. After reload, the issuing key read a phone dismissal and an explicit desktop Skip answer through MCP. Another key saw neither.
- `npm test` passed 1,798 tests, with the seven isolated tests run separately. Lint, backend TypeScript, Web and iPhone builds and the interactive architecture check passed.
- Test sessions stood in for Cognito and AppSync. No live services or physical phones were used. Cross-device updates and recovery from uncertain saves remain with ticket 06.
