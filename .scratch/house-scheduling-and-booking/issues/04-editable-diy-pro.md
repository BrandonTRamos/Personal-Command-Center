# 04: Change a Job's DIY / Pro label

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** The DIY / Pro label says who usually does a Job and can now be changed: in the job sheet (phone and desktop) by Brandon, and through `update_house` (`who`) by an agent, which works with the agent's current key. The change applies to the open Occurrence and carries to the ones after it. Completed Occurrences keep the label they had.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside 01, 02 and 03 (same small-conflict note as 01).

**Status:** done

- [x] The job sheet has a DIY / Pro control that saves with the Job's other fields
- [x] `update_house` accepts `who` as DIY or Pro and refuses any other value
- [x] After a change, the next Occurrence created on completion carries the new label
- [x] Completed Occurrences made before the change still show the old label in History
- [x] An archived Job's label can't be changed until it is restored, as with its other fields
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
