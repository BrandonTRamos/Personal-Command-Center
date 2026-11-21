# 03: Completed tasks are listed in no particular order

**What to build:** The Completed tab lists tasks most recently completed first, on the phone and on desktop, and stays in that order as older completed tasks finish loading.

**How it shows up today:** Open Tasks > Completed. Tasks finished today, last week and last month are mixed together, and the order can change between launches. Older completions that load a moment later are added at the bottom whatever their date.

**Why (found by reading the code):** Every other list is sorted, but the Completed list is shown in the order the rows happen to arrive from the database. A task's completion is stored as a day only, so tasks finished on the same day need a second key (when the row last changed) to order them.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every ticket except 04, which changes the same Completed rows and the same task helpers; do 04 after this one. Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] One shared ordering rule, with tests: latest completion day first, then most recently changed, with tasks that have no completion day last
- [x] The phone Completed tab uses it
- [x] The desktop Completed list uses it
- [x] Search on the Completed tab keeps the same order
- [x] Upcoming and Waiting orders are unchanged

## Comments

- 2026-11-20: Fixed in PR #40, merged to main. Every acceptance box above is ticked.
