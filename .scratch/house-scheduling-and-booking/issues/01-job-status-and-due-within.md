# 01: A status on every Job, and `get_house` for the next N days

**Spec:** `.scratch/house-scheduling-and-booking/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Every Job reports exactly one status worked out from its open Occurrence's due date and today (app timezone): overdue, due today, Due soon (due 1 to 14 days ahead), later, or Needs scheduling (no due date). `get_house` returns that status on each Job, with the days until it is due or the days overdue, and accepts an optional `within_days` (0 to 365) that returns only the non-archived Jobs that are overdue, due today, due within that many days, in Needs scheduling, or waiting on a retry of their next Occurrence. Without `within_days` it returns every Job as it does now, so the agent's current key and habits keep working.

The status goes by the due date alone. The 14-day window is one named constant, shared by the app and the tool. The House screen's Upcoming sections stay as they are.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside 02, 03 and 04. All four touch the House scheduling rules and the House tools, so expect small merge conflicts; keep both sides.

**Status:** done

- [x] A Job due yesterday is overdue, due today is due today, due in 1 day and in 14 days is Due soon, due in 15 days is later, and one with no due date is Needs scheduling, each covered by a test
- [x] `get_house` with no arguments returns every Job, archived ones included, each with a status and its days until due or days overdue
- [x] `get_house` with `within_days: 14` leaves out later and archived Jobs and keeps overdue, due today, Due soon, Needs scheduling and pending-retry Jobs
- [x] `within_days` outside 0 to 365, a non-number, or any unknown argument is refused with a clear message
- [x] An existing agent key with the `get_house` permission can use `within_days` without being replaced
- [x] The tool's description tells the agent what each status means, and that Needs scheduling means ask Brandon for a date
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/house-mcp.md` (where agent tools change) and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint` and `npm run build` pass, and the change has been looked at in demo mode

## Comments

- 2026-11-20: Built in PR #56 with the rest of the spec. Every acceptance box above is ticked.
