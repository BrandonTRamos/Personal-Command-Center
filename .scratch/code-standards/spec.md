# Code standards: a formatter, wider lint rules and leaner reference docs

**Status:** done

Completed 2026-12-20. PR #129 added formatting (01), #130 widened lint coverage (02), #131 resolved hook and render findings (03–04), #132 shortened reference lines (05–06), #133 added the documentation guard (07), and #134 pruned the reference guides (08–10).

Scoped 2026-12-20, as the follow-up to the pull request that added the `Checks` job and cut `AGENTS.md` to an index (#127). Three pieces of work, in this order, each its own pull request or set of pull requests: the formatter, the wider lint rules, the reference docs. Brandon agreed the test seams below before this was written.

**Tickets:** ten, in `issues/`. 01 is the formatter; 02 to 04 are the lint rules, each blocked by the one before it except 04, which like 03 needs only 02; 05 and 06 break up long lines in the reference docs; 07 is the guard, after both; 08 to 10 prune, each after the line-breaking of its own files. 01, 05 and 06 can start at once.

## Problem Statement

Command Center is written almost entirely by coding agents, one session at a time, and Brandon reads the result from his phone. Three gaps are left after the `Checks` job landed.

The code has no formatter. Layout is whatever each session chose: one file breaks a long line, the next leaves a 200-character one. A session spends effort laying code out by hand, a diff mixes layout changes with real ones, and a search hit on a very long line returns far more text than was asked for (592 lines of code are over 160 characters, 155 are over 200).

The linter checks very little. It runs its default set, which finds nothing today, plus two React rules. Whole classes of mistake that it could catch are not looked for: an effect that reads a value it does not list, a name that hides another, a component defined inside another. A measured run of two wider rule sets found about 120 real findings under about 3,900 that come from two rules that do not fit this code.

The reference docs are large and hard to read in part. The eighteen files hold about 208 KB, moved word for word out of the old `AGENTS.md`. Two are 29 KB each. 141 lines are over 400 characters and the longest is over 13,000, so a search hit or a partial read returns a wall of text. Some of the text repeats what the code already says, some repeats another file, and some may no longer be true. Nothing stops them, or the index, from growing back.

Brandon wants all three closed without breaking anything: the app must behave the same on the Web app and the iPhone app after each step, and no fact a future session needs may be lost.

## Solution

Every pull request is held to one layout and a wider set of lint rules by the `Checks` job that already gates `main`, and the reference docs are made smaller and easier to read in part, with a guard so they stay that way.

1. **Formatter.** One tool lays out all the code, with settings picked to match how the code is already written. One pull request reformats everything at once and changes nothing else; the built apps are shown to be the same before and after. From then on `Checks` fails a pull request that is not formatted, and one command fixes it.
2. **Wider lint rules.** The linter's "suspicious" and "performance" rule sets are turned on, with the rules that do not fit this code turned off and the reason written beside each. The real findings are then fixed, or kept with a written reason where a fix would change how the app behaves. Warnings already fail `Checks`, so the count stays at zero.
3. **Leaner reference docs.** Long lines are broken up without changing a word, proven by a script. Then each file is pruned by hand: text that repeats the code, repeats another file or is no longer true comes out, and rules and gotchas stay. A check in `Checks` keeps the index and the line lengths within limits.

## User Stories

Formatter

1. As Brandon, I want all code laid out one way, so that a diff shows only what really changed.
2. As Brandon, I want the layout rules to match how the code is already written, so that the one-time reformat is as small as it can be.
3. As Brandon, I want proof that the reformat changed nothing in the Web app or the iPhone app, so that I can merge a very large diff without reading it.
4. As Brandon, I want the reformat to be its own pull request with nothing else in it, so that a real change is never hidden inside it.
5. As Brandon, I want line history to skip the reformat, so that "who last changed this line" still points at the real change.
6. As a coding agent, I want one command that formats everything, so that I never lay code out by hand.
7. As a coding agent, I want `Checks` to fail on unformatted code with a message that names the fix, so that I can correct it without guessing.
8. As a coding agent, I want the format command listed with the other checks to run before saying a change is done, so that I run it every time.
9. As a coding agent, I want search hits in code to land on short lines, so that a search returns what I asked for and not a 200-character line.
10. As a coding agent working on a branch started before the reformat, I want a written recipe for bringing it up to date, so that I do not resolve hundreds of conflicts by hand.
11. As a contributor from a fork, I want the format check to need no secret and no AWS access, so that it runs on my pull request.
12. As Brandon, I want generated files, Markdown, the diagrams and the iPhone project left out of the formatter, so that the reformat touches only hand-written code.
13. As Brandon, I want the formatter pinned to an exact version, so that an upgrade never reformats the code by surprise.
14. As Brandon, I want to know what the reformat costs in size, so that I can weigh it against token use.

Lint rules

15. As Brandon, I want the linter to look for likely mistakes and not only certain ones, so that more bugs are caught before a merge.
16. As Brandon, I want rules that do not fit this code turned off once, with the reason written down, so that nobody wades through thousands of false findings.
17. As a coding agent, I want the lint command to fail the same way on my machine as in `Checks`, so that a local pass means a pass there.
18. As a coding agent, I want each kept finding to carry a written reason on the line, so that I know it was looked at and why it stays.
19. As Brandon, I want a finding whose fix would change when an effect runs or when a component is rebuilt to be fixed only when the new behaviour is shown to be the same, so that a lint clean-up never changes how a screen behaves.
20. As Brandon, I want each screen whose code changes for a lint fix looked at in demo mode, on the phone width and on desktop, so that a visible break is caught before the merge.
21. As Brandon, I want the mechanical fixes (renames and the like) kept apart from the ones that touch behaviour, so that the risky ones are few and easy to review.
22. As a coding agent, I want a new warning to fail `Checks`, so that the count stays at zero and never has to be cleaned up again.
23. As Brandon, I want test code held to the same rules as app code unless a rule is switched off for tests with a reason, so that tests do not rot.
24. As Brandon, I want the backend functions linted with the same rules as the app, so that the code that runs in AWS is held to the same standard.
25. As a reviewer, I want the pull request to list every rule turned on, every rule turned off and every finding kept, so that I can see what was decided.

Reference docs

26. As a coding agent, I want a search hit in a reference doc to return a short passage, so that I do not load 13,000 characters to read one rule.
27. As a coding agent, I want to read part of a reference doc by its headings, so that I load only the area I am changing.
28. As Brandon, I want proof that breaking up long lines lost no words, so that I can merge it without reading 208 KB.
29. As a coding agent, I want the reference docs to hold rules, gotchas and pointers, and not a restatement of the code, so that reading them costs less and tells me what the code cannot.
30. As Brandon, I want every removed passage listed with its reason, so that I can check that nothing a future session needs was cut.
31. As Brandon, I want a statement that looks out of date checked against the code before it is removed or corrected, so that pruning makes the docs more accurate and not less.
32. As Brandon, I want one reference doc pruned per commit, so that one bad cut can be undone without losing the rest.
33. As a coding agent, I want a fact that two files repeat kept in one place with a pointer from the other, so that the two can never disagree.
34. As a coding agent, I want a file that is still very large after pruning split by sub-area, with the index table updated, so that I read only the part I need.
35. As Brandon, I want the index to fail `Checks` when it grows past a set size, so that feature detail never creeps back into what every session loads.
36. As Brandon, I want a reference doc line over a set length to fail `Checks`, so that walls of text do not come back.

Across all three

37. As Brandon, I want each piece in its own pull request, so that a problem in one does not hold up or hide in another.
38. As Brandon, I want a changelog line in plain language for each piece that ships code or checks, so that I know what changed.
39. As Brandon, I want a docs-only pull request merged without starting a build, and one that touches code or checks merged normally, so that nothing sits undeployed and no build runs for nothing.
40. As a coding agent, I want the rules for all of this written where sessions already look (the index, the testing and deploy reference docs, the readme), so that the next session follows them without being told.

## Implementation Decisions

### Order and shape

- Three pieces, landed in this order: formatter, lint rules, reference docs. The formatter goes first so that the lint fixes and every later diff are small and readable. The reference docs do not depend on the other two and may be done alongside them.
- Each piece is at least one pull request. Nothing from one piece rides in another's pull request.
- Pull requests merge with a merge commit, as the repo already does. The formatter piece depends on this (see Line history).

### Formatter

- **Tool: Prettier, version 3, pinned to an exact version** as a development dependency, added with the npm 10 lockfile steps in the Deploy section of `AGENTS.md`. Its output is stable from release to release. The formatter from the same family as the linter (oxfmt) was considered and passed over because it is still before version 1.0 and releases weekly; see Further Notes.
- **Settings: single quotes, no semicolons, lines up to 120 characters; every other setting left at the default.** These were measured against the code on 2026-12-20 and change the least: 333 of 448 files, against 448 at the defaults. Other settings tried (trailing commas, arrow function brackets, JSX bracket placement) all made the change larger.
- **What it formats:** TypeScript and TSX, CSS, and the plain JavaScript scripts, in the app, the backend and the scripts folder, plus the root config files in those languages. **What it leaves alone:** Markdown (the docs are laid out by hand and get their own piece below), HTML (the interactive architecture diagram and the app's entry page), the iPhone project, the lockfile, generated files (backend outputs, the generated env files, build output) and third-party code. The ignore list lives in the formatter's own ignore file.
- **Commands:** one script that formats in place and one that only checks. The check is a new step in the `Checks` job, placed with the lint step. No path filter and no secret, as for the rest of that job.
- **The reformat pull request** holds exactly: the dependency, the settings and ignore file, the two scripts, the `Checks` step, the doc updates, the changelog line, one commit that is nothing but the formatter's output, and a last commit that adds the line history file naming that commit. No hand edits to code. If a file needs a hand edit before it formats well, that goes in an earlier, separate pull request.
- **Line history:** a blame-ignore file at the repo root names the reformat commit, so that GitHub's blame view skips it. This needs the commit to keep its identity on `main`, which a merge commit does and a squash does not.
- **Branches in flight:** the reformat lands when no pull request is open. The recipe for a branch started earlier goes in the deploy reference doc: merge `main` as it was just before the reformat, run the format command and commit, then merge `main`.
- **Cost, measured:** the reformat grows the code from about 54,700 lines to about 78,500 and by about 4.8% in bytes, because 2,936 lines over 120 characters are broken up. Reading a whole file costs a few percent more; a search hit or an edit lands on a shorter line. Accepted.
- **Deploy:** the reformat touches app and backend code, so it merges normally and starts one deploy and one iPhone release build. Backend function code may be uploaded again with no change in behaviour.

### Lint rules

- **Rule sets turned on, as warnings:** the linter's "suspicious" and "performance" sets, for the app, the backend and the scripts. The default "correctness" set stays on. The "pedantic", "style", "restriction" and unfinished sets stay off: a measured run showed them to be matters of taste here (no ternaries, a function length limit of 50 lines).
- **Warnings fail everywhere:** the lint script itself treats warnings as failures, so a local run and `Checks` agree. `Checks` calls the script with no extra flag.
- **Rules turned off in the config, each with its reason beside it:**
  - React must be in scope for JSX (2,405 findings): the app uses the automatic JSX runtime, so the rule is wrong here.
  - No `await` in a loop (1,491 findings): the loops are in order on purpose, for example writes that must land one after another.
  - No spread inside a map (26 findings): the copies are how React state stays unchanged; the rule's fix would mutate shared objects.
- **Findings that remain, about 90 at the time of measuring, in two classes:**
  - *Mechanical:* a name that hides another (48), a caught error not passed on as the cause (3), `new` used for its side effect (3), a name with a leading underscore (2). Fixed in code. The type checks and the tests guard them.
  - *Touches behaviour:* effect dependencies (19), other hook findings (4), a component defined inside a component (2), an array index as a key (5), an object or array as a default prop (6), a context value built on every render (1). For each: change the code only where the behaviour is shown to be the same, or better with the reason stated; otherwise keep the code and suppress the finding on that line with a written reason. A suppression always names the rule and gives a reason; a bare one is not allowed.
- The counts are from 2026-12-20 and will have moved; the first step of the work is to run the rule sets again and work from that list.
- **Two pull requests at least:** one that turns the sets on, turns the three rules off and fixes the mechanical class, suppressing the behaviour class for the moment with "to review" reasons so `Checks` is green; then one or more that work through the behaviour class and leave no "to review" suppression behind.
- No rule that needs type information is added here (see Out of Scope).

### Reference docs

- **Line-breaking first, pruning second, never in the same commit.** Line-breaking changes no words, so a script can prove it; pruning removes words, so it cannot share a commit with something that is proven.
- **Line-breaking:** a paragraph or bullet that holds several rules becomes several bullets or a short sub-section, one rule each. Lines are not hard-wrapped at a column: a search hit must return a whole rule, not half a sentence. Allowed differences are whitespace, list markers and new sub-headings; every other character stays. Target: no line over 600 characters.
- **Pruning, per file.** A passage is removed only for one of three reasons, and each removal is listed in the pull request with its reason:
  - *Repeats the code:* a list of fields, files or values that can be read from the one place the code defines them. Replaced by a pointer to that place. The rule or gotcha about the field stays.
  - *Repeats another reference doc or the index:* kept in the file that owns it; the other gets a pointer.
  - *No longer true:* checked against the code first, then removed or corrected.
- **What always stays:** a rule the code does not state, a gotcha, a reason for a choice, a limit or number that would be costly to rediscover, a pointer to where code lives, and anything about security or the repo being public.
- **Order:** largest files first (Net worth, House, Tasks, Testing), since they cost the most to read.
- **Size:** aim for no reference doc over about 15 KB. A file still over that after pruning is split by sub-area and the index table gains a row; the index changes only for that.
- **The index (`AGENTS.md`) is not pruned.** It was rewritten in #127 and stays as it is apart from table rows for split files and the new rules below.
- **A guard so they stay lean:** a small pure module takes the text of the index and of the reference docs and returns the limits broken: the index over 12 KB, or a reference doc line over 1,000 characters. A test beside it covers the rules, and a step in `Checks` runs it against the real files. The limits are constants in that module. The 1,000-character limit is looser than the 600 target on purpose, so that a table row or a long link does not fail a pull request.

### Docs and changelog for all three

- The index's "before saying a change is done" rule gains the format command and names the new checks. The readme's Checks section, the testing and deploy reference docs and the GitHub Actions entry in the interactive architecture diagram are updated in the same pull request as each new check.
- The formatter and lint pull requests each add a plain-language "Behind the scenes" line to the changelog. So does the guard. Docs-only pull requests add none.
- A pull request that changes only Markdown and files under the docs folder merges with the skip-build message. The guard's pull request adds a script and a `Checks` step, so it merges normally.

## Testing Decisions

A good test here checks what a pull request author sees (a check passes or fails) and what Brandon sees (the app behaves the same, the docs say the same), never how a tool is configured inside.

- **Seam 1, the `Checks` job.** The format check and the lint script pass or fail by exit code. Proof that each really gates: before the work is called done, a throwaway commit with one unformatted line and one with one new warning must each turn `Checks` red on the pull request, and are then removed. No test code is written for the tools themselves.
- **Seam 2, behaviour unchanged.** For the reformat and for every lint fix: the full test suite, both type checks, and the Web and iPhone builds pass with no test edited by hand. For the reformat, one more proof: build the Web app and the iPhone app on the commit before and the commit after, and compare the output. Minified code should not depend on layout, so the files should match byte for byte apart from anything derived from the commit itself. Any difference is read and explained in the pull request before the merge; an unexplained difference blocks it. Prior art: the tests in the scripts folder that build both clients for real, and the Node.js 24 work's "show what the deploy would change" ticket.
- **Seam 3, the behaviour class of lint findings.** Hooks and components have no unit tests, by the repo's convention that only pure modules are tested. So no new test seam is added for them. The rule is the one in Implementation Decisions (fix only when shown to be the same, else suppress with a reason), plus a look at each changed screen in demo mode at 390px and on desktop, in Light and Dark. Where a fix moves logic out of a hook into a pure module, that module gets tests beside it, as usual.
- **Seam 4, line-breaking.** A throwaway script compares each reference doc before and after with whitespace, list markers and added sub-headings removed, and must report no difference. It is run for the pull request and its output quoted there; it is not committed. Prior art: the script that proved the `AGENTS.md` split in #127 moved every line.
- **Seam 5, pruning.** No automated check is possible. The guard is the process: one file per commit, each removed passage listed with one of the three reasons, each "no longer true" checked against the code and the place named.
- **The guard module** is tested like any pure module: made-up text in, the list of broken limits out (a file at the limit passes, one byte over fails, a long line is reported with its file and line number). Prior art: the pure modules and their tests in the shared rules folder.

## Out of Scope

- Lint rules that need type information (unawaited promises and the like). Worth doing, but it adds a second tool and a slower check; see Further Notes.
- The "pedantic", "style" and "restriction" rule sets.
- Formatting Markdown, HTML, Swift or the iPhone project.
- A commit hook or an editor or agent hook that formats on save. `Checks` is the gate; the command is run by hand.
- Refactoring code beyond what a lint finding needs. Long components stay long.
- Rewriting `AGENTS.md`, the glossary, the decision records, the security doc or the feature specs under the issue tracker.
- Any change to what the app does, to the backend, or to infrastructure. Nothing here adds or changes an AWS resource, so there is no cost change.
- Making the required check stricter in GitHub's ruleset (for example, requiring branches to be up to date).

## Further Notes

- **Risk, in one line each.** Formatter: no behaviour risk, proven by the build comparison; the cost is one very large diff and one deploy. Lint, mechanical class: low, guarded by the type checks and tests. Lint, behaviour class: the only real risk in this spec, which is why a suppression with a reason is an acceptable end state. Line-breaking: none, proven by script. Pruning: a lost gotcha would only show up later, which is why it is slow and listed.
- **oxfmt.** It would keep the repo on one tool family and is much faster. Revisit when it reaches 1.0; moving to it then is one more reformat commit added to the line history file.
- **Type-aware lint** is the natural next step after this spec, and the place where unawaited promises in the backend functions would be caught.
- **Measurements** in this spec were taken on `main` at the merge of #127, with Prettier 3 and oxlint 1.89. They size the work; they are not acceptance numbers.
- **The repo is public.** Nothing in this work needs a secret or a real personal detail. The removed-passage lists in pull requests are public too: describe a passage, do not paste anything the public-repo rule forbids.
