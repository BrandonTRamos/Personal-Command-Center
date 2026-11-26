# 16: Replace the agent's key and hand over the new tools

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Once every ticket above is deployed, Brandon makes one replacement key so the agent can use the six new tools: `postpone_house`, `get_home_profile`, `save_home_fact`, `save_vendor`, `record_house_service` and `book_house`.

In Settings > Agent keys: make a new key for the agent with the House permissions, put it in the agent's connector, check that the agent can call `get_home_profile`, then revoke the old key. The key is shown once; never paste it into a chat.

Then tell the agent what changed: `docs/house-mcp.md` is the reference. Its first job is to ask Brandon for last-done dates for the Jobs still in Needs scheduling.

**Blocked by:** 03, 06, 09, 11, 14 and 15 (every ticket that adds an agent tool, and the booked push).

**Parallel:** None; this is the last step.

**Status:** ready-for-human

- [ ] Tickets 01 to 15 are merged and deployed
- [ ] `docs/house-mcp.md` describes all six new tools and the additions to `get_house`, `update_house` and `house_action`
- [ ] A new key with the six new permissions is in the agent's connector and the old key is revoked
- [ ] The agent has successfully called `get_house` with `within_days` and `get_home_profile` with the new key
