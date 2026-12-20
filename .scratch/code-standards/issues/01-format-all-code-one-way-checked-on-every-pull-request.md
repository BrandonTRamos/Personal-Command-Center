# 01: Format all code one way, checked on every pull request

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** One command lays out all the hand-written code, and the `Checks` job fails a pull request that is not laid out that way. This ticket also does the one-time reformat of the whole codebase, and proves it changed nothing in the Web app or the iPhone app.

The tool, its settings, what it formats and what it leaves alone are under Formatter in the spec's Implementation Decisions. Add the dependency with the npm 10 lockfile steps in the Deploy section of `AGENTS.md`.

The pull request holds only what the spec lists for the reformat pull request. The reformat itself is one commit that is nothing but the formatter's output, with no hand edits; the last commit adds the line history file naming that commit. If a file needs a hand edit before it formats well, stop and put that in a separate, earlier pull request.

Before the merge, build the Web app and the iPhone app on the commit before the reformat and on the commit after, and compare the output file by file. Put the result in the pull request. An unexplained difference blocks the merge.

Land it when no other pull request is open. It touches app and backend code, so merge it normally (no skip-build message): it starts one deploy and one iPhone release build. Merge with a merge commit, so the reformat commit keeps its identity for the line history file.

**Infrastructure:** none. No AWS resource is added or changed; backend function code may be uploaded again with no change in behaviour.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The formatter is a development dependency pinned to an exact version, and the lockfile diff only adds entries
- [x] One script formats in place and one only checks; both cover the app, the backend, the scripts and the root config files, and skip Markdown, HTML, the iPhone project, the lockfile, generated files and third-party code
- [x] The settings are single quotes, no semicolons and lines up to 120 characters, with everything else at the default
- [x] The `Checks` job runs the format check on every pull request, with no path filter and no secret
- [x] A throwaway commit with one unformatted line turned `Checks` red on the pull request, and was then removed
- [x] The reformat is a single commit containing only the formatter's output
- [x] A blame-ignore file at the repo root names that commit, and GitHub's blame view skips it after the merge
- [x] The Web and iPhone builds before and after the reformat were compared, and the pull request shows they match or explains every difference
- [x] The tests, lint, both type checks, the functions' runtimes check and both builds pass with no test edited by hand
- [x] The index's "before saying a change is done" rule names the format command; the readme's Checks section, the testing and deploy reference docs and the GitHub Actions entry in the interactive architecture diagram describe the new check
- [x] The deploy reference doc has the recipe for bringing a branch started before the reformat up to date
- [x] The changelog has a plain-language "Behind the scenes" line
- [x] The production deploy that the merge starts succeeded

## Comments

- 2026-12-20 — Fixed in PR #129 (`0316159`). Checks caught the unformatted line in run 50679270928. The throwaway commit was removed. GitHub blame skipped the formatting commit. Amplify job 174 succeeded and the live build matched the merge.
