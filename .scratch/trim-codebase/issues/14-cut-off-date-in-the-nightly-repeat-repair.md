# 14: Cut-off date in the nightly repeat repair

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 4).

**Not before:** 2027-01-21.

**What to build:** The nightly repair of repeating tasks has one rule. Each night it finds completed repeating tasks that never recorded their next occurrence and makes it. It skips any completed before 2026-10-23, because before then the app made next occurrences itself without recording them, and repairing those would add duplicates.

The cleanup deletes completed occurrences of repeating tasks after 90 days, so the last task the cut-off protects is gone by about 2027-01-21. After that the cut-off skips nothing.

Start with the check, on or after that date: read production's tasks and count two things. First, completed ordinary repeating tasks with a completion day before the cut-off. Second, completed ordinary repeating tasks with no completion day at all, which the cleanup never deletes and the repair would otherwise pick up. Both must be zero. If either isn't, close the ticket with the cut-off kept and the counts recorded.

If it passes, remove the cut-off and the test that covers it. The repair's other rules stay as they are: House Jobs are left alone, a task whose recorded next occurrence was deleted is left alone, and an occurrence made but never recorded is adopted, not doubled.

**Infrastructure:** none.

**Blocked by:** None, but not before 2027-01-21

**Status:** ready-for-agent

- [ ] The check is run on or after 2027-01-21, and both counts are on this ticket as numbers, with nothing else from the data
- [ ] If either count isn't zero, the ticket is closed with the cut-off kept and the reason under Comments
- [ ] The repair still makes a lost next occurrence, adopts one made but not recorded, and leaves House Jobs and tasks with a deleted next occurrence alone; the existing tests for those pass unchanged
- [ ] The built Web app and iPhone app are identical to builds from `main`; the backend comparison shows only the changed code of the functions that include the repair. The pull request lists the differences
- [ ] The agent instructions no longer mention the cut-off
- [ ] The changelog has a Behind the scenes line in plain words
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass
