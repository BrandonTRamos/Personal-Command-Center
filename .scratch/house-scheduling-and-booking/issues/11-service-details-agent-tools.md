# 11: Agent tools for Service details

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Agents record Service details the same way Brandon can.

- `house_action`'s `complete` also accepts who did it (a name or a Vendor id), the cost and visit notes, saved in the same write as the completion. This works with the agent's current key.
- `record_house_service` (new tool, its own key permission) sets any of those three on a completed Occurrence by its id. Only the given fields change, and null clears one.
- `get_house` returns the Service details on each entry of a Job's Service history.

Same rules and defaults as the app.

**Blocked by:** 10 (Service details on completed Occurrences).

**Parallel:** Safe alongside 12.

**Status:** done

- [x] Completing with details through `house_action` records them on the completed Occurrence in one write; without them, the app's defaults apply
- [x] A Vendor id stores that Vendor's name on the entry; an unknown Vendor id is refused
- [x] `record_house_service` changes only the supplied fields on a completed Occurrence, and refuses an open Occurrence or an unknown id
- [x] Details are accepted only with `complete`; passing them with undo, archive, restore or retry is refused
- [x] `get_house` shows who did it, the cost and the visit notes on each history entry
- [x] `record_house_service` is a new key permission: listed in Settings for new keys, refused for a key without it
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
