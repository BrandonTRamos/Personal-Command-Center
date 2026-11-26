# 06: Agent tools for the Home profile

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Agents read and write the Home profile through two new tools, each its own key permission.

- `get_home_profile` returns the Home facts grouped by area. (Ticket 09 adds the Vendors to it.)
- `save_home_fact` adds a fact (label, value, area), edits one by id (only the given fields change), or removes one by id. A fact an agent adds records the agent's name.

The tools use the same rules as the app. A duplicate (same label and area) is refused with the existing fact's id, so the agent edits that one.

**Blocked by:** 05 (Home facts in the app).

**Parallel:** Safe alongside 07 and 08.

**Status:** done

- [x] `get_home_profile` returns every fact with its id, label, value, area and who added it, grouped by area
- [x] `save_home_fact` adds, edits and removes, and a fact it adds shows in the app's Home view with the agent's name
- [x] Bad or missing fields, an unknown id, an unknown argument and a duplicate are each refused with a clear message; the duplicate message includes the existing fact's id
- [x] Both tools are new key permissions: listed in Settings for new keys, refused for a key without them
- [x] The tool descriptions tell the agent to read the profile before guessing an equipment detail, and to save a fact when Brandon states one
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
