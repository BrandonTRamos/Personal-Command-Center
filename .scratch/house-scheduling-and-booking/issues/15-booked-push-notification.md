# 15: A push when the agent books an appointment

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** When an agent marks a Job Booked, Brandon gets a push: "Booked: Clean the gutters" with "Lawn Doctor · Tue, Nov 24, 9:00 AM". It follows the pattern of agents' order updates: only when the booking was last changed by an agent, within the last hour, once per booking change. A newer booking of the same Job replaces the old notification. Tapping it opens House with that Job's details.

Settings > Notifications gets a Bookings switch, on by default. Nothing is sent for To book, waiting, Postpone or a cleared booking, and nothing for a booking Brandon makes himself.

**Blocked by:** 14 (Agent tools for booking).

**Parallel:** Safe alongside 11.

**Status:** done

- [x] A Job an agent marks Booked produces one push with the Job, the Vendor and the appointment, worded with the app's day and timezone
- [x] The same booking is never pushed twice; rebooking to a new time pushes again and replaces the earlier notification
- [x] A booking made in the app, a To book change, and a booking older than an hour send nothing
- [x] With the Bookings switch off nothing is sent; with no setting saved it counts as on
- [x] Tapping the push opens House on that Job's details, whether the app was closed or already open
- [x] A Booked Job with no Vendor still sends, with the appointment alone
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
