# 08: Remove the smaller duplicate and constant tests

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 3).

**What to build:** The rest of the tests that check something already checked elsewhere, or that only restate a constant, are gone. Every rule tested today is still tested.

Checked twice:

- **What is sent to Apple.** The request (title, body, tap address, tag, badge, expiry), the signed token and the reading of Apple's answers are tested with the request builder. The sender's tests repeat them. The sender keeps what it adds: reading its configuration, caching the token and clearing it when the key is refused, mapping answers to outcomes, keeping secrets out of errors, and the comparison of all notification kinds between Apple and web push.
- **Closed Accounts.** Counting as nothing from the closing day, and refusing a Balance on or after it, are tested in the Closed Account tests and again in the general Net worth tests.
- **Deleting an open occurrence of a repeating task.** The date it moves to is tested with the task rules and again through the series tests' stand-in. The series tests keep the cases about Undo and the nightly repair, which are tested nowhere else.

Restating a constant:

- The page size test, which asserts that the page size is added.
- The two tests that spell out the tab labels. The tests of which tab stays selected for each page stay.
- The test that spells out the short Kind labels.
- The series test that turns writes off and then asserts nothing was written.

The rule for every removal: the pull request names the test that still covers the same behaviour. If no other test covers it, the test stays.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The pull request has a table: each removed test and either the test that still covers it, or "restates a constant" with the constant named
- [x] The Apple push sender's tests for configuration, token caching, outcomes, redaction and the Apple and web push comparison are unchanged
- [x] The web push sender's tests, the service worker's push handler tests and both client build tests are untouched
- [x] The series tests still cover Undo and the nightly repair after a delete
- [ ] No file outside the tests changes
- [x] The built Web app and iPhone app are identical to builds from `main`, and the backend comparison shows no difference
- [x] The pull request gives the number of tests and of test lines before and after
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch in PR #107. "No file outside the tests changes": the only non-test file touched is `amplify/functions/task-repeat/testTable.ts`, the series tests' in-memory table, which lost the `failWrites` option only the removed test used (plus this ticket and the changelog).
- 2026-12-08: "No file outside the tests changes" is unticked: `amplify/functions/task-repeat/testTable.ts` isn't a test file, though it is only a helper for the series tests. It lost the `failWrites` option, which only the removed test used, so no code the app or backend runs changed.
