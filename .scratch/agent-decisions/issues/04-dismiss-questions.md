# 04: Dismiss questions

**What to build:** Brandon can dismiss a question without choosing an answer. The requesting agent can distinguish dismissal from an explicit negative answer such as “Skip this visit.”

**Blocked by:** 02 — Answer questions

**Status:** ready-for-agent

Acceptance criteria

- [ ] Show a separate, clearly named Dismiss action on pending questions in both layouts. It works by touch and keyboard and stays distinct from the agent’s choices and reference links.
- [ ] Only the signed-in app can dismiss. Atomically accept dismissal of a current pending question before its deadline. A stale or competing request cannot overwrite a saved answer or reopen a dismissed question.
- [ ] Disable repeat actions while saving, announce success or failure and clear the question only after a confirmed result. Count a dismissal once as done on its local day. Update All clear. Offer no Undo for dismissal and keep ordinary Undo independent.
- [ ] The issuing key can retrieve `dismissed` for seven days from dismissal with no choice or answer timestamp. An explicit “Skip” remains `answered` with the selected choice. Neither dismissal nor silence implies permission to act.
- [ ] Test both outcomes through Today and MCP readback with fictional examples. Cover repeated dismissal, a competing answer, dismissal at the deadline, local-day counts and rejection of attempts to dismiss through MCP.
