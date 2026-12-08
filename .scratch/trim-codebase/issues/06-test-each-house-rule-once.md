# 06: Test each House rule once

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 3).

**What to build:** Changing a House rule means updating one test, not three. Today the same Postpone, Booking and Service details flows are run in full at three levels: the House store, the House agent tools, and the MCP server.

After this ticket each level tests what it adds:

- **The House store** keeps every rule's cases: what Postpone moves and clears, To book and Booked, who did it and its default, cost and notes checks, refusals for archived and pending Jobs.
- **Each House agent tool** keeps the tests of its own arguments and refusals (unknown arguments, both `days` and `date`, a field not allowed for that state, an unknown Vendor, the pointers to other tools), the shape of what it returns, and one test showing it reaches the rule.
- **The MCP server** keeps one test per House tool showing the tool is wired up and answers.

The rule for every removal: the pull request names the test that still covers the same behaviour. If no other test covers it, the test stays. Where a case exists only at a lower level but belongs with the rule, move it to the House store's tests; don't drop it.

**Infrastructure:** none.

**Blocked by:** 05 (the three files share one House store by then)

**Status:** done

- [x] The pull request has a table: each removed test, and the test that still covers what it covered
- [x] Every Postpone, Booking and Service details rule tested before is still tested at the House store
- [x] Each House agent tool still has its argument and refusal tests, a test of what it returns, and one test that it reaches the rule
- [x] The MCP server's tests still exercise every House tool at least once
- [x] No file outside the tests changes
- [x] The built Web app and iPhone app are identical to builds from `main`, and the backend comparison shows no difference
- [x] The pull request gives the number of tests and of test lines before and after
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
