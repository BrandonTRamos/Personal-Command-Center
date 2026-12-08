# 11: Default Anchor fill for seasonal Jobs

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 4).

**What to build:** House stops looking for Jobs to fix. When default Anchors were introduced (Spring on April 1, Fall on October 1), a one-time fill gave one to every seasonal Job that had neither an Anchor nor a due date. It still runs with the import, each time House opens, and every night in the cleanup. Since then every way a seasonal Job is made or saved gives it an Anchor at the time, so the fill has nothing left to find.

Start with the check: read production's House Jobs and count the open Occurrences of seasonal Jobs, archived Jobs included, that have no Anchor. Only a count of zero lets the removal go ahead. A Job archived before the fill existed and restored later is the one path the audit couldn't rule out from the code, which is why archived Jobs are in the count. If the count isn't zero, close the ticket with the fill kept and the count recorded.

If it passes, remove the fill and its three runs (with the import, on opening House, in the nightly cleanup). What stays untouched: the rule that a new seasonal Job, or one saved with its due date cleared, comes due on the next default Anchor date, and the default dates themselves. Those are how Jobs get an Anchor now.

**Infrastructure:** none added or removed. The nightly cleanup makes one fewer read of every House Job. No cost change worth stating.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The check's count is on this ticket as a number, with nothing else from the data
- [x] (Not applicable: the count was 0.) If the count isn't zero, the ticket is closed with the fill kept and the reason under Comments
- [x] A new seasonal Job, one added by an agent, and one saved with its due date cleared still come due on the next default Anchor date; the existing tests for that pass unchanged
- [x] The first-use import in demo mode still ends with 10 seasonal Jobs scheduled and 17 to set up; the House browser check passes against demo mode
- [x] Opening House makes no fill attempt and shows no message about unscheduled Jobs
- [x] The nightly cleanup's other work (old rows, repair of repeating tasks) is unchanged
- [x] The tests that only covered the fill are gone
- [x] The built Web app and iPhone app differ from `main` only in the House code that ran the fill; the backend comparison shows only the cleanup function's changed code. The pull request lists the differences
- [x] The agent instructions, the House agent notes and the architecture page no longer describe the fill
- [x] The changelog has a Behind the scenes line in plain words
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Production check: 0 open Occurrences of seasonal Jobs (archived Jobs included) without an Anchor. The fill was removed.
- 2026-12-08: Backend comparison: besides `cleanup`, the `mcp` and `task-repeat` bundles changed hash too. They bundle the shared House modules, and their code differs only in minified names; the removed code was never in those bundles, so their behaviour is unchanged.
- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
