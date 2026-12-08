# 10: Agent keys from before permissions

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 4).

**What to build:** Settings and the MCP endpoint carry only the rules that apply to keys Brandon has. Agent keys made before keys had permissions and an expiry are handled specially today: on first use such a key is given a fixed 30-day window and an older permission set, and Settings marks it for rotation. Every key made since carries its permissions and expiry from the start.

Start with the check: read every row of production's agent keys table. The removal goes ahead only if every key has permissions and an expiry and none is inside a rotation window. A key that was never used since the change is still in the old form, so the passing of time doesn't settle this; only the read does. If the check fails, close the ticket with the handling kept, and record the count of keys in each state. Never record a key's name, hash or any other value.

If it passes, remove: the older permission set, the window given on first use, the "needs rotation" state through the key operations, and the mark in Settings. A stored key without permissions or an expiry is then refused like any key the endpoint can't make sense of. That is the one behaviour to state plainly in the pull request: it can only affect a key the check has shown doesn't exist.

The field Settings reads to mark a key for rotation leaves the key list operation. That is a change to the app's data operations: say so in the pull request, with the before and after comparison of the backend.

**Infrastructure:** one field removed from the result of the list-agent-keys operation. No table, function or permission is added or removed. No cost change.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The check's result is on this ticket as counts only (keys in total, keys with permissions and expiry, keys in a rotation window)
- [ ] If the check fails, the ticket is closed with the handling kept and the reason under Comments
- [ ] Every existing key still authenticates with the same permissions; a revoked or expired key is still refused
- [ ] A stored key with no permissions or expiry is refused, and a test says so
- [ ] Settings lists, makes, revokes and deletes keys as before, and shows no rotation mark
- [ ] The tests that only covered keys from before permissions are gone; the rest of the key tests pass unchanged
- [ ] The backend comparison against `main` shows only the removed field and the changed code of the functions that handled it; the pull request lists the differences and gives the infrastructure statement above
- [ ] The built Web app and iPhone app differ from `main` only in the agent keys code
- [ ] The agent instructions, the security notes and the architecture page no longer describe keys from before permissions
- [ ] The changelog has a Behind the scenes line in plain words
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass
