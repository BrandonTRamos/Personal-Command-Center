# 08: A Job's usual Vendor

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** A Job can name the Vendor it usually uses. Brandon picks it in the job sheet from the Vendor list (or none). The Job's details then show that Vendor with its phone number to tap and its email. Each Vendor in the Home view lists the Jobs that use it.

The link lives on the Job's open Occurrence and carries to the ones after it. One usual Vendor per Job. Removing a Vendor clears the link from every open Occurrence that pointed at it; those Jobs go back to having no usual Vendor.

**Blocked by:** 07 (Vendors in the app).

**Parallel:** Safe alongside 06.

**Status:** done

- [x] The job sheet has a usual Vendor picker listing the Vendors and none
- [x] A Job's details show its usual Vendor's name, a tap-to-call number and a tap-to-email address
- [x] After a Job is completed, its next Occurrence has the same usual Vendor
- [x] A Vendor's entry in the Home view lists the Jobs that use it
- [x] Removing a Vendor leaves its Jobs with no usual Vendor, and the removal confirmation says how many Jobs use it
- [x] The usual Vendor can't be changed on an archived Job until it is restored
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
