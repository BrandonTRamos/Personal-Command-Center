# 07: Trim key permission tests

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 3).

**What to build:** "A key without this permission is refused" is checked for the rule, not once per tool. The MCP server refuses a tool a key doesn't hold in one place, the same for every tool, and that is already tested in general. About nine more tests repeat it tool by tool.

Keep:

- The general test that a key is refused a tool it doesn't hold.
- The tests for the permissions that are off by default (recording Balances, reading Net worth): that a key made without naming them doesn't hold them, that one doesn't grant the other, and that reading Holdings needs no further permission. These protect a decision, not the general rule.
- Any part of a per-tool test that checks something else. Several of these tests also show that an older key still gets new fields on a tool it already holds (booking and waiting on a House Job, the usual Vendor); that part stays, as its own test if need be.

Remove:

- The per-tool copies of the general refusal.
- The five agent key policy cases that build a permission list without one tool and assert the list doesn't contain that tool.

**Infrastructure:** none.

**Blocked by:** 06 (it edits the same large MCP server test file)

**Status:** done

- [x] The pull request has a table: each removed test, and the test that still covers what it covered
- [x] The general refusal test and every off-by-default permission test are still there and unchanged
- [x] Each "older key still sees the new fields" check that shared a test with a removed refusal is still tested
- [x] The five tautological policy cases are gone; the policy tests for expiry, revoked keys and keys from before permissions are untouched
- [x] No file outside the tests changes
- [x] The built Web app and iPhone app are identical to builds from `main`, and the backend comparison shows no difference
- [x] The pull request gives the number of tests and of test lines before and after
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
- 2026-12-08: Ticket 10 had already removed the handling and tests of agent keys from before permissions, so that part of the fourth box is moot; nothing was restored. The policy tests for expiry and malformed keys are untouched (revoked keys are tested in the agent key handler tests, also untouched). Besides the two test files, only this ticket and `CHANGELOG.md` change. The build comparison is against the integration branch's tip this ticket started from (not `main`), since the other tickets already on that branch change the app; identical there.
