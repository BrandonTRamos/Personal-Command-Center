# 09: Rewrite repeated cases as tables

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 3).

**What to build:** Runs of near-identical test cases become one table each, so the cases are easier to read and a new one is a single line. Every case is kept: this ticket changes how cases are written, not which cases exist.

Three places:

- **The merged-calendar label** ("Work + Family", "Work + 2"): about a hundred lines of separate cases for one small function.
- **The skip-deploy merge message** in the build information tests: the same message cases written out twice, once for each question asked of a message.
- **Saved data at sign-out:** three copies of "kept, then deleted at sign-out" for three parts of the saved data.

Use the table form the test runner provides, with each row naming its case, so a failure still says which case failed. If a case turns out to check something the others don't, leave it as its own test.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] For each of the three places, the pull request gives the number of cases before and after, and they match
- [x] Each row of a table has a name, and a failing row is reported by that name
- [ ] No input or expected value changes; any case that was wrong or duplicated outright is listed in the pull request, not dropped quietly
- [x] No file outside the tests changes
- [x] The built Web app and iPhone app are identical to builds from `main`, and the backend comparison shows no difference
- [x] The pull request gives the number of test lines before and after
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch in PR #107.
- 2026-12-08: "No input or expected value changes" is unticked. The merged-calendar label table gives every copy the same title and time, where the old cases varied them; the label reads only each copy's calendar, so every calendar list and expected label is the same as before. The Net worth case at sign-out, which checked Accounts, Balances and Settings in one test, is now three rows, each with the same row and the same expectation as before. No case was dropped and no expected value changed.
