# 12: Old separate task notes field

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 4).

**What to build:** A task has one Notes field in the code as well as on screen. Tasks once had two note fields; the app now shows one. For an ordinary task that still has text in the old field, the task sheet shows it after the main notes and, on Save, folds it into the main field and clears the old one.

House Jobs are different and are not touched by this ticket: a Job uses both fields on purpose (instructions and notes), and the helper that shows both stays.

Start with the check: read production's tasks and count the ordinary tasks (not House Jobs) with text in the old field. Only a count of zero lets the removal go ahead. If it isn't zero, close the ticket with the folding kept and the count recorded.

If it passes, the task sheet stops clearing the old field on Save, and the task edit path stops carrying that field for ordinary tasks. The field itself stays in the data model, since House Jobs use it.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The check's count is on this ticket as a number, with nothing else from the data
- [ ] If the count isn't zero, the ticket is closed with the folding kept and the reason under Comments
- [x] Saving an ordinary task's sheet writes its Notes as before and nothing to the old field
- [x] A House Job opened from Today or Tasks still shows its instructions and its notes, and saving its details leaves both as they were
- [x] The Web app in demo mode: editing a task's Notes and a House Job's notes both work as before, phone and desktop
- [x] The built Web app and iPhone app differ from `main` only in the task sheet and task edit code; the backend comparison shows no difference. The pull request lists the differences
- [x] The agent instructions no longer describe the folding, and still describe House Jobs' two fields
- [x] The changelog has a Behind the scenes line in plain words
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Check: 0 ordinary tasks (not House Jobs) in production have text in the old notes field, so the folding is removed. The second box stays unticked: it applies only to a non-zero count.
- 2026-12-08: Backend: every function's code is byte-for-byte the same. The only template differences are the source maps of cleanup, mcp and task-repeat, which carry the source text of `src/lib/tasks.ts`, whose comment on `taskNotes` was corrected (it described the folding). Same mappings, same runtimes.
- 2026-12-08: Done on the trim-codebase integration branch in PR #107.
- 2026-12-08: Review fix: one demo task (car registration) still had text in the old field, which its sheet could no longer edit. That text is now part of its Notes.
