# 09: Agent tools for Vendors

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Agents read and write Vendors, and see each Job's usual Vendor.

- `save_vendor` (new tool, its own key permission) adds a Vendor, edits one by id (only the given fields change), or removes one by id. It also takes a list of Jobs to make this their usual Vendor and a list of Jobs to clear. A Vendor an agent adds records the agent's name.
- `get_home_profile` also returns the Vendors, each with the Jobs that use it.
- `get_house` returns each Job's usual Vendor (id, name, phone).

Same rules as the app: a duplicate name is refused with the existing Vendor's id, and removing a Vendor clears it from its Jobs.

**Blocked by:** 06 (Agent tools for the Home profile) and 08 (A Job's usual Vendor).

**Parallel:** Safe alongside 10.

**Status:** done

- [x] `save_vendor` adds, edits and removes, and its changes show in the app's Home view
- [x] `save_vendor` can set and clear the usual Vendor for listed Jobs in the same call; an unknown or archived Job is refused and named
- [x] `get_home_profile` lists Vendors with their Jobs, and `get_house` shows each Job's usual Vendor
- [x] Bad or missing fields, an unknown id, an unknown argument and a duplicate name are each refused with a clear message; the duplicate message includes the existing Vendor's id
- [x] `save_vendor` is a new key permission: listed in Settings for new keys, refused for a key without it
- [x] An existing key with `get_house` sees the usual Vendor without being replaced
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
