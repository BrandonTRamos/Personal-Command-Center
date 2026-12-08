# 01: Remove design leftovers and finished plans

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 1).

**What to build:** The repo stops carrying pictures and plans for work that is finished. About 4 MB leaves, nothing the app is built from is touched, and Brandon sees no difference anywhere.

Three things go: the folder of app icon candidates that weren't chosen; the mockup and concept images inside every redesign folder in the issue tracker whose tickets are all done; and the finished implementation plans. Each redesign folder keeps its written spec and tickets, and the design notes the agent instructions cite for House stay.

Where the agent instructions or another note names one of the removed images as the visual target for a screen, reword it to name that redesign's spec. Leave code comments that mention a mockup to ticket 02, so this ticket touches only notes and can merge without a build.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The icon candidates folder is gone, and a search of the repo finds no mention of it outside the changelog and closed tickets
- [x] Every redesign folder whose tickets are all done has no mockup or concept image left; its spec and tickets are unchanged
- [x] A redesign folder with an open ticket keeps its images
- [x] The finished implementation plans are gone; the design notes and the frozen House source list beside them are still there
- [x] The agent instructions and notes no longer point at a removed file; each such mention now names the spec
- [x] The pull request changes nothing outside `docs/`, `.scratch/` and `*.md` files, and says so
- [ ] The pull request states that both clients and the backend build from the same inputs as `main`, so no comparison is needed, and that it is merged with `[skip-cd]`
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow). All eight redesign folders (briefings, calendar, house, more-and-tabbar, net-worth, notes, tasks, today) had every ticket done, so all 15 images went; no redesign folder has an open ticket. Their specs and closed tickets were left unchanged as the record of what was decided, so their image references now point at removed files (git history has them). The `[skip-cd]` box is not ticked on purpose: this ticket ships in the combined trim-codebase pull request, which changes code, so that merge can't use `[skip-cd]`.
