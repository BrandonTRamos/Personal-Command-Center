# 07: Vendors: a shared list in the Home view

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `CONTEXT.md`.

**What to build:** The Home view lists Brandon's Vendors under the Home facts: the companies and people he hires for home upkeep. Each has a name, phone, email, what they do, and notes. Brandon can add, edit and remove a Vendor (removal confirmed). The phone number and email are tappable.

Rules, in one pure module the agent tools will share: name required (up to 200 characters), unique ignoring case; the other fields optional with sensible limits.

Vendors are a new kind of record with a live list, changes shown at once, and a copy saved on the device. Demo mode has sample Vendors.

**Blocked by:** 05 (Home facts in the app), which adds the Home view.

**Parallel:** Safe alongside 06. Adds a new table, so say so in the PR with the cost (effectively zero).

**Status:** ready-for-agent

- [ ] The Home view shows the Vendor list under the facts, with add, edit and remove
- [ ] Tapping a phone number starts a call and tapping an email starts a message
- [ ] A missing name, an over-long field and a duplicate name (ignoring case) are each refused with a plain message
- [ ] Changes show at once and are undone with the red message if saving fails
- [ ] Vendors show at once on a cold start and offline from the saved copy, and are cleared on sign-out
- [ ] Demo mode shows sample Vendors, and the House browser check covers adding and removing one
- [ ] `docs/architecture.svg` shows the new table
- [ ] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [ ] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode
