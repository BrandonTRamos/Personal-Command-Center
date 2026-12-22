# One check command, rules that enforce themselves, and less text for agents to read

**Status:** ready-for-agent

Scoped 2026-12-22, as the follow-up to `.scratch/code-standards/` (done). Four pieces of work, in this order: the check command with the cheap wins, the written rules turned into checks, the two large notes files split, and browser checks in `Checks`. Brandon agreed the test seams below before this was written.

## Problem Statement

Command Center is written almost entirely by coding agents. Two things cost Brandon more than they should.

**Agents read far more than they need.** `AGENTS.md` is no longer the problem: since it became an index, a typical session starts at about 49,000 tokens instead of about 122,000. What is left is what commands print. In the 40 main Claude sessions from 2026-12-20 to 2026-12-22, results over 10,000 characters were 75% of all tool output, from only 479 calls. Searches were the largest group. Two notes files that nearly every pull request must edit are large: the changelog is 90 KB and the interactive architecture diagram is 150 KB.

**Several rules exist only as sentences.** `AGENTS.md` lists the commands to run before a change is done, and `Checks` lists them again, so the two can drift apart. Import directions, using color tokens and adding a changelog line depend on each session remembering them. The browser checks, about three dozen scripts, never run on a pull request, so a broken screen is caught only if someone runs the right script by hand.

## Solution

1. **One check command.** One command runs everything `Checks` requires except the browser checks, side by side, and prints only what failed. `Checks` runs the same command.
2. **Less to read by default.** Searches and the code graph skip finished specs, mockups and generated files. Very large command output is cut to a preview, on a trial basis. Old changelog months move to an archive, and the architecture diagram's content is separated from its drawing code.
3. **Rules that enforce themselves.** Import directions, color tokens, changelog lines and file paths named in the docs are checked, and a message says how to fix each one.
4. **A few browser checks on every pull request.** Today, Tasks and the briefing security check must pass before a merge.

The app looks and behaves the same throughout.

## User Stories

One check command

1. As a coding agent, I want one command that runs every non-browser check a pull request must pass, so that I don't assemble the list from the docs.
2. As a coding agent, I want a passing check to print one short line, so that success costs almost nothing to read.
3. As a coding agent, I want a failing check to print its name and its errors, so that I can fix it without running it again.
4. As a coding agent, I want every check to run even when one fails, so that I see all the problems in one run.
5. As a coding agent, I want very long failures shortened with the path of the full log, so that one bad change doesn't fill my context.
6. As a coding agent, I want checks that don't depend on each other to run at the same time, so that I wait less.
7. As a coding agent, I want to run one check by name, so that I can recheck a fix quickly.
8. As a coding agent in a new worktree, I want a clear message when packages aren't installed or are out of date, so that I don't chase errors that aren't real.
9. As Brandon, I want `Checks` to run the same command as agents do, so that a local pass means a pass on the pull request.
10. As a Codex agent, I want the command to be an ordinary npm script, so that it works the same as it does for Claude.
11. As a contributor from a fork, I want it to need no secret and no AWS access, so that it runs on my pull request.

Less to read

12. As a coding agent, I want ordinary searches to skip finished specs, evidence, mockups and the lockfile, so that results are about the code.
13. As a coding agent, I want to search those files when I ask for them, so that nothing is hidden for good.
14. As a coding agent, I want the code graph to leave out specs and mockups, so that a question about a feature starts at its code.
15. As a coding agent, I want graph lookups of callers to be cross-checked by text search, so that I don't miss a caller.
16. As Brandon, I want very large command output cut to a preview for Claude sessions, so that a careless command doesn't use up a session.
17. As a coding agent, I want the full text of a shortened successful result to stay readable, so that I can fetch the part I need.
18. As Brandon, I want the output cap measured after a week and removed if it doesn't help, so that a guess doesn't become a rule.
19. As Brandon, I want the current month at the top of the changelog as today, so that reading what's new doesn't change.
20. As Brandon, I want older months kept word for word in an archive linked from the changelog, so that no history is lost.
21. As a coding agent, I want to add a changelog line without loading old months, so that a small change stays cheap.
22. As a coding agent, I want the architecture diagram's content apart from its drawing code, so that I can edit one feature without reading the page.
23. As Brandon, I want the diagram to still open from disk by double-clicking it, so that it needs no server.
24. As a coding agent, I want to update the diagram only when what it shows changes, so that small changes don't touch it.

Rules that enforce themselves

25. As Brandon, I want circular imports refused, so that modules stay easy to follow and load.
26. As Brandon, I want shared rules kept from importing screens, components or the desktop layout, so that the functions can keep sharing them.
27. As Brandon, I want functions kept from importing the app's screens, components or native code, so that browser code never reaches AWS.
28. As Brandon, I want fixed colors outside token definitions refused, so that Light and Dark stay right.
29. As a coding agent, I want each refusal to name the rule and the fix, so that I don't search the docs for it.
30. As a coding agent, I want to keep a real exception with a written reason on the line, so that a rule never forces a worse design.
31. As Brandon, I want a function that returns a value on only some paths refused, so that a missing return is caught before a merge.
32. As Brandon, I want unused names refused in the functions as they are in the app, so that dead code doesn't build up there.
33. As Brandon, I want a small set of accessibility rules on, so that controls keep working by keyboard and with a screen reader.
34. As a coding agent, I want a doc that names a missing file to fail the check, so that I'm never sent to something that is gone.
35. As Brandon, I want a pull request that changes more than notes to fail without a changelog line, so that the changelog stays complete.
36. As Brandon, I want notes-only pull requests exempt from the changelog rule, so that they stay quick.

Browser checks

37. As Brandon, I want Today and Tasks opened in a real browser on every pull request, at phone and desktop widths, so that a broken screen is caught before the merge.
38. As Brandon, I want the briefing security check run on every pull request, so that hostile briefing markup stays contained.
39. As a coding agent, I want a failed browser check to say what it expected and keep a screenshot, so that I can fix it without guessing.
40. As Brandon, I want only checks that pass reliably to block a merge, so that I don't learn to ignore them.
41. As Brandon, I want browser checks to use demo data only, so that nothing from my live app is made public.

## Implementation Decisions

### Order and shape

- Four pieces, landed in this order, each at least one pull request: (1) the check command, reading defaults and the cheap TypeScript rules; (2) lint, color and doc rules; (3) the changelog and architecture splits; (4) browser checks.
- Clean up existing findings in the same pull request that turns a rule on, so `main` is never red.
- Counts below are from 2026-12-22 and size the work. Run each rule again on a clean install before starting: they were taken with slightly out-of-date packages.

### The check command

- One npm script, `check`, backed by a small runner. It covers formatting, documentation limits, lint, the tests, the app type check, the functions' runtimes check, the backend type check, and the new rules in this spec.
- The backend type check needs environment files that the runtimes check writes, so those two run in that order. Everything else runs side by side, with a limit on how many run at once so it doesn't overload a machine that has several agents working.
- Success prints one line per check at most. Failure prints the check's name and its output, shortened to a fixed length, with the path of the full log. The exit code is non-zero if any check fails, and no check is skipped because another failed.
- Naming one or more checks runs only those.
- It first compares the installed packages with the lockfile and stops with the install command to run if they don't match. It never installs anything itself.
- `Checks` keeps its job name (the ruleset on `main` requires it), its lockfile step, its Node version and its lack of secrets. Its separate check steps are replaced by the one command. On GitHub the full output stays in the job's log.
- `AGENTS.md`'s "before saying a change is done" list becomes the one command, plus the production build and looking at UI changes in a browser.

### Reading defaults

- **Search:** an ignore file for `ripgrep` covers feature specs and their evidence, mockups, the lockfile and the changelog archive. Plain `grep` and `git grep` don't read that file, so `AGENTS.md` says in one line to search with `rg`, and how to include ignored files.
- **`ripgrep`** is a requirement of the machine, not a package of the app. The Graphify setup script reports when it is missing. Installing it on Brandon's computer is a step of this work.
- **Graphify:** its own ignore file (confirmed supported in the installed version) leaves out feature specs, mockups and the changelog archive. Specs are 975 of the graph's 6,116 nodes today. Reference docs, the glossary and decision records stay in.
- **Output cap, on trial:** the checked-in Claude settings lower the inline limit for shell output from the default 30,000 characters to 12,000. Over the limit, Claude gets a 2,000-character preview and the path of the full output. The documentation doesn't say whether this variable is accepted in a project's settings file, so first confirm in a new session that it takes effect. If it doesn't, leave it out and tell Brandon.
- The cap affects Claude only. The check command's short output helps every agent.

### Lint and TypeScript rules

- **Circular imports:** on. There is one cycle today, between the maintenance rules and their seed data, caused by a re-export. Import the seed functions from their own module.
- **Import directions:** `src/lib` may not import screens, components or the desktop layout. One module breaks this today (the Today hook, which imports a sheet component and a tab type): move the hook beside the components, or move the shared type and pass the sheet in, whichever is smaller. Functions may not import screens, components, the desktop layout or native code.
- `src/lib` importing native code stays allowed. Push and the badge do so on purpose.
- **TypeScript:** "no implicit returns" on for the app and the backend (about two findings), "no implicit override" on for both (none), and unused names refused in the backend (none).
- **Accessibility:** turn on the linter's correctness rules for it, about 15 findings to review, with two turned off and the reason written beside each: preferring a tag over a role (82 findings) and no autofocus (18, mostly sheets that focus their first field on purpose).
- A kept finding names its rule and gives a reason, as today.

### Colors

- A fixed hex color is allowed only where a color token is defined. Of 101 lines with one outside the main stylesheet, 48 define tokens, which leaves about 53 to review.
- Replace a fixed color with a token only when the result is the same color in Light and in Dark. Otherwise define a named token with today's value. No color on screen changes.
- An exception carries a comment with a reason on the same line or the line above.
- Icons, the web manifest and the launch screen's inline styles are out of this rule.

### Documentation rules

- The existing documentation limits module grows two rules; it stays pure and takes text and lists in, broken rules out.
- **Named files exist:** a repo path in backticks in `AGENTS.md` or a reference doc must exist. Paths with a wildcard or a placeholder are skipped. None are broken today.
- **Changelog line:** when a branch differs from its merge base with `main` by anything other than notes (Markdown, `docs/` and `.scratch/`), the changelog must differ too. `Checks` fetches enough history to compare. When there is no base to compare with, the rule reports that it was skipped instead of passing silently.

### Changelog archive

- The main file keeps its introduction, the current month and the previous month. Older months move word for word into one file per month under the docs folder, linked from the bottom of the main file.
- The first split moves October 2026 only, about 8 KB. November, about 40 KB, moves when January starts. The saving is therefore small until then.
- Whoever adds the first entry of a new month moves the month that has aged out. This goes in the changelog rule in `AGENTS.md`.

### Architecture diagram

- The three content lists (components, connections and features) move out of the page into plain script files beside it, with features apart from the other two. They load as ordinary scripts, not modules or fetched data, because the page must open straight from disk.
- The page must look and behave the same.
- The rule in `AGENTS.md` is narrowed. A feature entry changes when a feature is added, removed or uses different connections or main files, not for every change to how it works. A new, renamed or removed function, table, schedule or outside service still updates the diagram and the static picture.

### Browser checks

- They run as a step in the existing `Checks` job, so the ruleset needs no change.
- First set, in Chromium only: Today, Tasks at phone and desktop widths, and the briefing security check. Reuse existing scripts. Where one also covers more than is needed, add a way to run its short part.
- Before a check becomes required it must pass 10 times in a row in GitHub's runner. One that doesn't is fixed or left out. No automatic retry that would hide a flaky check.
- Aim for no more than three extra minutes. Failure screenshots are uploaded as a short-lived artifact and come from demo mode only.
- WebKit and the other scripts stay manual.

### Docs and changelog

- Each pull request updates the testing and deploy reference docs, the readme where it lists checks, and the GitHub Actions entry in the architecture diagram, and adds a "Behind the scenes" line.
- `AGENTS.md` must stay within its size limit. The new lines replace longer ones.

## Testing Decisions

A good test here checks what an agent or a pull request author sees: a pass, or a failure that names the problem. It doesn't test how a tool is configured.

- **Seam 1, the main one: the check command's exit code and output,** run the same way on a machine and in `Checks`. Prove each new rule with a deliberate break that must turn it red: a circular import, a wrong-direction import, a fixed color, a missing return, a doc naming a missing file and a missing changelog line. Quote the results in the pull request, then remove the breaks. Also prove once that two failures in one run are both reported, and that a failure turns `Checks` red.
- **Seam 2, the documentation rules,** tested as a pure module beside the existing documentation limits tests: made-up text and file lists in, broken rules out. Cover an existing path, a missing one, a wildcard, a notes-only change, an app change with and without a changelog line, and no base to compare with.
- **Seam 3, the browser checks,** a pass or fail step in `Checks`. Prove it with a deliberate break in Today that must turn it red.
- **App unchanged:** the full suite passes with no test edited to fit, except import paths of moved modules. For color changes, compare computed colors before and after in Light and Dark on the screens touched.
- **Changelog split:** a throwaway script shows that the main file and the archive together hold every original entry.
- **Architecture split:** open the page from disk before and after, and check that the counts of parts, connections and features match and that a few features light up the same path.
- **Output cap:** after a week, compare tool output per session, the share from results over 10,000 characters and the number of repeat reads with the figures in this spec. Keep it only if total output falls. Record the result under `## Comments` in its ticket.

## Out of Scope

- Limits on file or function length. A default limit would fail 66 files and 305 functions and push agents into pointless splitting.
- Checked access to list items across the whole codebase (over 800 errors, about 320 outside tests). It may suit net worth and dates alone later.
- Splitting large stylesheets, screens or the MCP server for its own sake.
- Lint rules that need type information. Still the natural next step, as the code standards spec says.
- Hooks that run checks on every edit or commit. The tests alone take about 28 seconds.
- Requiring branches to be up to date before a merge.
- Which plugins and skills load in Brandon's sessions. That is a personal setting, worth about 7,000 tokens a session at most.
- Deleting finished specs or their evidence. `.scratch/trim-codebase/` covers that.
- Any change to what the app does, to the backend or to AWS. There is no infrastructure or cost change.

## Further Notes

- **Risk.** Lowest: search defaults and the TypeScript rules. Moderate: color changes, guarded by comparing computed colors. Highest: required browser checks, since a flaky one blocks every merge, which is why they come last and must first prove reliable.
- **Overlap.** `.scratch/trim-codebase/` is still open and removes some mockups, scripts and styles. Whichever lands second runs its counts again.
- **Measurements** come from Claude sessions on this repo only, not Codex. Output groups overlap, since one command can match several, so they don't add up. They size the work and are not acceptance numbers.
- **The repo is public.** Session records stay on Brandon's computer. Only totals like the ones above may be written down.
