# Trim the codebase

**Status:** ready-for-agent

**Tickets:** `issues/01` to `issues/14`, one pull request each. 01–02 are Pass 1, 03–04 Pass 2, 05–09 Pass 3 (06 after 05, 07 after 06), 10–14 Pass 4. Every other ticket can start at once; 14 not before 2027-01-21.

Scoped 2026-12-08 from a read-only audit of the whole repo. Decisions already made by Brandon: nothing the app does may change; the Web app stays, since he uses it at a computer; browser notifications in the Web app stay. This spec names files, folders and functions, which the template normally avoids, because a removal can't be specified without naming what goes.

## Problem Statement

Command Center has grown quickly and Brandon wants it leaner without losing anything it does. The repo carries weight that no longer earns its place: design leftovers and finished planning files, a few scripts whose job is done, tests that check the same rule two or three times, small pieces of code nothing calls, and code that only exists to read data shapes from before a change that has long since finished.

He expected the largest saving to come from removing everything that makes the Web app installable and able to work offline, now that the iPhone app exists. The audit found otherwise. The Web app stays, and its browser notifications stay, and those need the service worker. What would be left to remove there is small, and removing it would change how the Web app behaves at a computer.

The audit also found that there is very little truly dead code: six unused exports, eleven unused style rules and no unused files. So the trim is real but modest, and it lives in four places: files that aren't code, small dead pieces, tests, and old-data handling.

## Solution

Four passes, safest first, each its own pull request so any one can be reverted alone. After all four, Brandon sees no difference in the Web app, the iPhone app, his notifications or what outside agents can do.

1. **Files that aren't code.** Remove design leftovers, finished planning files and scripts whose job is done. About 4 MB and 600 lines of script. Nothing the app builds from is touched.
2. **Small dead pieces.** Remove exports nothing calls, style rules nothing uses, one Briefings tab that can no longer appear, and comments and instructions that describe things that are gone.
3. **Tests.** Remove tests that restate a constant, and tests that check a rule already checked elsewhere; fold runs of near-identical cases into tables that keep every case. About 700 lines. No test goes unless another named test still covers what it covered.
4. **Old-data handling.** Remove code that only exists for data from before a finished change, one item at a time, and only after a check of production shows that no such data is left. An item whose check fails stays.

Each pass proves it changed nothing by comparing what gets built before and after, not only by the tests passing.

## User Stories

### The outcome

1. As Brandon, I want the repo to hold less that isn't doing anything, so that it is quicker to read, search and change.
2. As Brandon, I want the Web app to look and behave exactly as before, so that a tidy-up costs me no attention.
3. As Brandon, I want the iPhone app to look and behave exactly as before, so that nothing needs checking on my phone.
4. As Brandon, I want my notifications to keep arriving in the Web app and the iPhone app, so that I miss nothing while files are removed.
5. As Brandon, I want the Web app to keep installing, opening offline and offering Refresh after a deploy, so that it stays as dependable at a computer as it is now.
6. As an outside agent, I want every MCP tool to take the same arguments and answer the same way, so that my runs don't change.
7. As an outside agent, I want my existing key to keep working with the same permissions, so that I don't need a new one.

### Files that aren't code

8. As Brandon, I want the app icon candidates I didn't choose removed, so that 67 files and 2 MB of settled design work leave the repo.
9. As Brandon, I want the mockup and concept images of redesigns that are built removed, so that about 2 MB of pictures of screens that now exist leave the repo.
10. As Brandon, I want the written specs and tickets of those redesigns kept, so that the record of what was decided and why is still there.
11. As Brandon, I want the script that walked me through making the repo public removed, so that a one-time job that is finished isn't kept as if it could be run again.
12. As Brandon, I want the two browser check scripts that nothing mentions removed, so that every script left in the repo is one somebody is told to run.
13. As Brandon, I want the finished implementation plans removed while the design notes they came from stay, so that the notes the agent instructions point to still resolve.
14. As an agent, I want every mention of a removed file taken out of the agent instructions and the notes, so that I'm never pointed at something that isn't there.
15. As Brandon, I want this pass merged without starting a build where the rules allow it, so that removing pictures doesn't cost a deploy.

### Small dead pieces

16. As a maintainer, I want exports that nothing calls removed, so that I don't mistake them for part of how the app works.
17. As a maintainer, I want an export that only its own test calls removed together with that test, so that the test isn't the only reason the code exists.
18. As a maintainer, I want style rules that no screen uses removed, so that the stylesheet only describes what is on screen.
19. As Brandon, I want the Briefings "Other" tab removed, so that the app no longer carries a tab for briefings without a category when every briefing now has one.
20. As Brandon, I want that tab removed only after a check that no stored briefing lacks a category, so that no briefing can go missing from the list.
21. As a maintainer, I want comments that describe "older rows" or "older app versions" corrected where the code they sit on is still doing real work, so that nobody removes live code because a comment called it legacy.
22. As Brandon, I want the test push script to stop telling me to copy my phone's address from a Settings row that no longer exists, so that its instructions can be followed.
23. As a maintainer, I want the build test to stop asserting the absence of a diagnostics row that was removed long ago, so that the test only checks things that could happen.

### Tests

24. As Brandon, I want every rule that is tested today still tested after this pass, so that a later change can't break something silently.
25. As a maintainer, I want a House rule checked once, at the level where it lives, so that changing it means updating one test and not three.
26. As a maintainer, I want each House agent tool to keep one check that it reaches the shared rule and one set of checks for its own arguments, so that the tool is still covered without repeating the rule's cases.
27. As a maintainer, I want the "a key without this permission is refused" check kept once for the general rule and once for each permission that is off by default, so that nine copies of one check become a few.
28. As a maintainer, I want what is sent to Apple checked in one place, so that the sender's tests cover only what the sender adds.
29. As a maintainer, I want the Closed Account rules checked in one file, so that they aren't asserted three times.
30. As a maintainer, I want runs of near-identical cases written as one table, so that the cases are easier to read and a new one is a single line.
31. As a maintainer, I want every case of a rewritten table still present, so that folding cases together loses none of them.
32. As a maintainer, I want tests that only restate a constant or a list removed, so that the suite checks behaviour and not spelling.
33. As a maintainer, I want the permission list written once in the tests and compared against, so that adding a tool doesn't mean editing the same list in ten places.
34. As a maintainer, I want the three stand-in House stores in the tests to be one, so that a change to the store's shape is made once.
35. As Brandon, I want the tests that guard the Web app's service worker, browser notifications and build kept as they are, so that what stays is still protected.
36. As Brandon, I want deploys to stay at least as fast, so that fewer tests never means a slower build.

### Old-data handling

37. As Brandon, I want code for old data removed only once production shows none of that data is left, so that nothing of mine becomes unreadable.
38. As Brandon, I want each such removal made on its own, so that if one turns out to matter it can be put back without undoing the rest.
39. As Brandon, I want the result of each check written on its ticket without any real value from my data, so that the public repo records that the check was done and nothing else.
40. As Brandon, I want the handling of agent keys from before permissions existed removed once every stored key has permissions and an expiry, so that Settings and the MCP endpoint only carry the rules that apply to keys I have.
41. As Brandon, I want the one-time step that gave seasonal House Jobs their default Anchor removed once every seasonal Job has one, so that House stops looking for Jobs to fix on every open and every night.
42. As Brandon, I want the cut-off date in the nightly repair of repeating tasks removed once no completed task from before it remains, so that the repair has one rule.
43. As Brandon, I want the folding of the old separate task notes field removed once no ordinary task still has text in it, so that a task has one Notes field in the code as well as on screen.
44. As Brandon, I want the iPhone app's reading of the old plain form of its saved push address removed once the phone holds the current form, so that only one form is read.
45. As Brandon, I want an item whose check fails left exactly as it is, with the reason noted, so that nobody removes it later by assumption.

### Safety of the change

46. As Brandon, I want the built Web app compared before and after each pass, so that "nothing changed" is shown and not assumed.
47. As Brandon, I want the built iPhone app compared the same way, so that both clients are covered.
48. As Brandon, I want the backend compared before and after each pass, so that no function, table or permission moves by accident.
49. As Brandon, I want any difference in what gets built listed and explained in the pull request, so that I can see the only differences are the intended removals.
50. As Brandon, I want each pass to be its own pull request, so that I can revert one without losing the others.
51. As Brandon, I want the changelog to say in plain words what each pass removed, so that the record of deploys stays complete.
52. As an agent working here later, I want the agent instructions and the architecture page to match the repo after each pass, so that I don't rely on something that was removed.

## Implementation Decisions

### What stays, and why

- The Web app stays, with everything built for it at a computer: the desktop layout, the two builds from one codebase, and the rule that iPhone-only code must not change the Web app's build.
- Everything that makes the Web app installable and able to work offline stays: the service worker, the manifest and home-screen icons, the offline copy of the app, the Refresh banner, the sign-in screen's recovery after a deploy, browser notifications and the server's web push sender with its key. Browser notifications need the service worker, and the service worker is also what keeps a tab left open across a deploy working. What could still be removed is too small to justify a change in how the Web app behaves.
- The modules that the Web app's and the iPhone app's notifications share (registration rules, cleanup rules, the saved briefing pages) stay; the iPhone app uses them too.
- The hosting and the Web app's build stay regardless: a signed iPhone app build reads production's configuration from the live Web app and waits for its deployed-commit marker.

### Pass 1: files that aren't code

- Remove `docs/favicon-options/` whole. The chosen icon lives elsewhere and nothing refers to this folder.
- Remove the `mockup.png` and `concept.png` images from every redesign folder under `.scratch/` whose tickets are all done. Keep each folder's `spec.md` and `issues/`. Where the agent instructions or a code comment names one of those images as the visual target, reword it to name the spec.
- Remove `scripts/go-public.sh` and its paragraph in the agent instructions, keeping one sentence that the repo went public and where the final settings are recorded.
- Remove `scripts/orders-browser-check.mjs` and `scripts/task-add-browser-check.mjs`. No note, workflow or package script mentions them.
- Remove `docs/superpowers/plans/`. Keep `docs/superpowers/specs/`, which the agent instructions cite for House.
- Keep `docs/connect-grokbot.txt`. The audit first took it for a copy of the `.md` guide; it is a separate reference that the guide links to.
- Keep the other setup scripts (Apple setup, Google sign-in, web push keys). They are needed again when a certificate, token or key is renewed.
- This pass touches `scripts/`, so it is not a notes-only merge. If the two script removals are split into the second pass, the rest (only `docs/`, `.scratch/` and `*.md`) can merge without a build.

### Pass 2: small dead pieces

- Remove the unused exports `monthYear`, `ASSET_KINDS`, `rhythmLabel` and `dueLabelShort`, and stop exporting the `RowQueue` type.
- Remove `needsUpdatingLabel` and `toCostDays` together with the tests that are their only callers.
- Remove the eleven style rules whose class names appear nowhere in the app: `brief-dot`, `event-chip`, `event-chip-time`, `event-chip-title`, `event-chips`, `more-events`, `nowrap`, `row-tags`, `row-tall`, `row-text`, `section-actions`. Confirm each against the built Web app before removing it, since a class name can be assembled at run time.
- Remove the Briefings "Other" tab and the logic that forgets it. Publishing requires one of the known categories and briefings are kept three days, so nothing can produce a briefing without one. Precondition: a read of production shows no stored briefing without a known category.
- Correct, not remove, the stale "older rows" and "older app versions" comments on code that is still live: reading a notification device with no kind (the Web app still saves devices that way), and adopting an existing next occurrence of a repeating task (it also serves Undo and failed runs).
- Fix the test push script's instruction that points to a removed Settings row.
- Remove the build test's assertions about the removed diagnostics row.
- Re-run the dead-code scan at the start of the pass and treat its output, not this list, as the truth.

### Pass 3: tests

- The rule for every removal: the pull request names, for each test removed, the test that still covers the same behaviour. If none does, the test stays.
- A rule is tested where it lives. House rules (Postpone, Booking, Service details) are tested at the House store. Each House agent tool keeps its argument and refusal tests plus one test that it reaches the rule. The MCP server's tests keep one test per tool that the tool is wired up.
- Key permissions: one test of the general refusal, plus the tests for the permissions that are off by default (recording Balances, reading Net worth). The per-tool copies go.
- What is sent to Apple is tested with the request builder; the sender's tests keep only caching, configuration and error handling.
- Closed Account rules are tested in their own file; the copies elsewhere go.
- Rewrite as tables, keeping every case: the merged-calendar label cases, the skip-deploy message cases in the build information tests, and the "kept, then deleted at sign-out" cases for saved data.
- Remove tests that restate a constant: the page size, the tab label lists, the short Kind labels, and the five "a list without X doesn't contain X" key permission cases.
- Share one in-memory House store among the three test files that each define their own, and compare permission lists against the exported default in place of pasted copies.
- Tests for the Web app's service worker, browser notifications, web push sender, the Apple and web push comparison, and both client builds stay untouched.
- Not reviewed by the audit, so out of this pass unless the implementer reviews them first: the tests for tasks, notes, the More hub, the House view, notification planning, the Fidelity upload, the Net worth chart, the AWS page and repeat rules.

### Pass 4: old-data handling

One ticket and one pull request per item. Each starts with its check; a failed check ends the ticket with the item kept and the reason recorded. Results are recorded as counts only.

| Item | Check that must pass first |
| --- | --- |
| Agent keys from before permissions: the older permission set, the rotation window given on first use, the "needs rotation" mark in Settings | Every stored key has permissions and an expiry, and none is in a rotation window. A key never used since then is still in the old form, so time alone doesn't settle this. |
| Default Anchor fill for seasonal House Jobs: the fill itself, its run when House opens, its run in the nightly cleanup | Every open Occurrence of a seasonal Job, archived Jobs included, has an Anchor. |
| Cut-off date in the nightly repair of repeating tasks | No completed repeating task from before the cut-off remains, and none is completed with no completion day. Cleanup removes completed occurrences after 90 days, so not before 2027-01-21. |
| Folding of the old separate task notes field | No ordinary task has text in the old field. House Jobs use both fields and are unaffected: the helper that shows both stays. |
| Old plain form of the iPhone app's saved push address | The iPhone app has been opened on a current build, which rewrites the saved value. |

- Removing the agent key handling also removes the field Settings reads to mark a key for rotation. That is a schema change and must be called out in its pull request with the comparison of the backend before and after.
- Removing the default Anchor fill drops one nightly read of every House Job. No cost change worth stating; say so in the pull request.

### Every pass

- One branch and one pull request per pass (per item in pass 4). Nothing goes to `main` directly.
- Each pull request updates the agent instructions and the interactive architecture page for what it removed, and adds a Behind the scenes line to the changelog in plain words. The notes-only part of pass 1 needs no changelog line.
- New dependencies: none. Removed dependencies: none in this spec.

## Testing Decisions

A good check here shows that what the app does is unchanged, from the outside. For a removal the strongest evidence is that what gets built is the same, so the test seam is the build output, not new unit tests. No new test file is expected from this spec.

- **The seam: what gets built.** Build the Web app, the iPhone app and the backend from `main` and from the branch, and compare.
  - Passes 1 and 3 change no app code: both clients' built files and the backend's templates must be identical.
  - Pass 2: the stylesheet differs only by the removed rules; the only difference allowed in the clients' scripts is the Briefings tab; the backend's templates are identical except, at most, the code hash of the function that held the removed cost helper.
  - Pass 4: differences only in the modules named by that ticket.
  - Any other difference is a finding, listed in the pull request.
- **Prior art.** The by-hand comparison of the Web app's build in the iPhone notes ("The web build"); the runtimes check script's `--compare` mode, which lists every difference between two builds of the backend; the client builds test, which builds both clients for real.
- **The usual gates on every pull request.** The test suite, lint, the build, and the backend type check.
- **Pass 3 has its own evidence.** The table of removed test to covering test in the pull request, and for each table rewrite the count of cases before and after.
- **Pass 4's checks are reads of production**, run by the agent, recorded on the ticket as counts.
- **Browser check for pass 2.** Open the Web app in demo mode at phone and desktop widths in both themes and look at Today, Calendar, Tasks and Briefings, where the removed style rules and the removed tab would have shown.
- **Modules whose tests change:** the MCP server and its House tools, the House store, agent key policy, the Apple push sender, Net worth, calendars, build information and saved data. No module gains behaviour.

## Out of Scope

- Removing the service worker, manifest, home-screen icons, offline copy, Refresh banner, browser notifications or web push. Decided against above.
- Removing the desktop layout or the Web app. Brandon uses it.
- The iPhone app's one-time move of sign-in tokens from web storage to the keychain. It is the largest single saving in old-data handling (about 60 lines and 300 lines of tests), but it is woven into the sign-out order on a security boundary, and the iPhone app's on-device sign-off ticket is still open. Revisit after that ticket closes.
- The MCP `add_task` tool's older argument name. Two lines, and whether an outside agent still sends it can't be checked from here.
- Shortening the agent instructions. At 200 KB it is the largest standing cost in the repo and is read at the start of every agent session, but rewriting it is a different kind of work and deserves its own spec. This spec only removes mentions of what it deletes.
- `improvements.md` and `docs/future-improvements.md`. They are not the issue tracker and are left as they are.
- The second copy of the improvements skill under `.agents/`. It is identical to the one under `.claude/` and may be there for another agent tool; not removed without Brandon saying so.
- Demo mode and its made-up data. It is how the app runs without a backend and what the browser checks use.
- The "latest briefing" card on Today. A product decision, not a trim.
- Any new feature, refactor or dependency upgrade.

## Further Notes

- **Sizes, for a sense of scale.** App code about 33,000 lines including 6,100 of styles; backend about 7,000; tests about 17,700 across 97 files; scripts about 4,500. Passes 1 to 4 remove roughly 4 MB of files, 600 lines of script, 700 lines of tests and, if every check passes, about 110 lines of code with about 180 lines of their tests.
- **How the audit was done.** A dead-code scan over the app, backend and scripts with tests counted and then not counted as callers; a scan of every style rule's class name against the app's code; a trace of what only the desktop layout and only the iPhone app's native code reach; and a read-through of the tests and of code marked as legacy. The test and old-data findings came from that read-through and were spot-checked, not all re-verified line by line, which is why pass 3 requires a named covering test and pass 4 requires a check before each removal.
- **What the audit ruled out.** Three packages the scan called unused are used: the font (imported from the stylesheet), the Amplify command line tool and Capacitor's iOS package. Every package named in the overrides is still in the dependency tree; whether each override is still needed was not checked.
- **Order.** Passes 1 and 2 can go at any time. Pass 3 is independent of them. Pass 4's items are independent of each other, and the repair cut-off cannot go before 2027-01-21.
