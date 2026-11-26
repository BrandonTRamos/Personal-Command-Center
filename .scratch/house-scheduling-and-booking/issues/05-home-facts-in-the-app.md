# 05: Home profile: Home facts in a new Home view

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** The House screen gets a fourth view, Home, beside Upcoming, Checklist and History. It shows the Home profile: Home facts grouped by Job area, each a label and a value ("Furnace filter size: 16×25×1" under Heating & cooling). Brandon can add, edit and remove a fact (removal confirmed). A fact added by an agent shows the agent's name.

A Job's details (phone sheet and desktop panel) show the Home facts for that Job's area.

Rules, in one pure module the agent tools will share: label required (up to 200 characters), value required (up to 1000), area required. An area that matches an existing Job area apart from case takes the existing spelling; a new area is allowed. A second fact with the same label and area, ignoring case, is refused.

Home facts are a new kind of record with a live list, changes shown at once, and a copy saved on the device so they show immediately and offline. Demo mode has sample facts. The Home view also leaves room for the Vendor list that ticket 07 adds under the facts.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside tickets 01 to 04. Adds a new table, so say so in the PR with the cost (effectively zero).

**Status:** done

- [x] House shows four views on the phone and on desktop, and Home lists facts grouped by area
- [x] A fact can be added, edited and removed; removal asks first; each change shows at once and is undone with the red message if saving fails
- [x] A missing label, value or area, an over-long one, and a duplicate label within an area are each refused with a plain message
- [x] Typing an area that differs from an existing Job area only by case saves the existing spelling
- [x] A Job's details list the facts filed under its area, and nothing when there are none
- [x] Facts show at once on a cold start and offline from the saved copy; the saved-copy version is bumped
- [x] Signing out clears the saved facts with the other saved data
- [x] Demo mode shows sample facts, and the House browser check covers adding and removing one in both themes at phone and desktop widths
- [x] `docs/architecture.svg` shows the new table
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
