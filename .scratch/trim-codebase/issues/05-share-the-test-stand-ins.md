# 05: Share the test stand-ins

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 3).

**What to build:** The groundwork for the test trimming in tickets 06 and 07, with no test added or removed. Two things that are copied across the tests exist once.

- **One in-memory House store.** Three test files (the House store's, the House agent tools' and the MCP server's) each define their own stand-in for it. They share one, kept with the other test stand-ins, so a change to the store's shape is made in one place.
- **One permission list.** The full default list of key permissions is pasted about ten times across the agent key policy, handler and script tests. Those tests compare against the exported default. A test whose point is a different list (an older key's permissions, a key with one permission left out) still spells out its own.

This ticket changes how tests are set up, not what they check.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The three test files use one shared in-memory House store; none defines its own
- [x] The pasted copies of the default permission list are gone; a test that needs a different list still states it in full
- [x] The number of tests, and every test's name, is the same before and after; the pull request shows both counts
- [x] No file outside the tests and their stand-ins changes
- [x] The built Web app and iPhone app are identical to builds from `main`, and the backend comparison shows no difference
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
