# 07: Guard the index's size and reference doc line length

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** A pull request that grows the index every session loads past 12 KB, or adds a line over 1,000 characters to a reference doc, fails the `Checks` job with a message naming the file, the line and the limit.

A small pure module takes the text of the index and of the reference docs and returns the limits broken. Its test covers the rules on made-up text. A step in `Checks` runs it against the real files. The two limits are constants in that module. The message should say what to do: move feature detail into its reference doc, or break the line into one rule per line.

This adds a script and a `Checks` step, so merge normally (no skip-build message), though nothing in the app changes.

**Infrastructure:** none.

**Blocked by:** 05, 06

**Status:** ready-for-agent

- [ ] A pure module returns the broken limits for given text, with tests beside it: a file exactly at a limit passes, one over fails, and a long line is reported with its file and line number
- [ ] The `Checks` job runs the guard against the real index and reference docs on every pull request
- [ ] The guard passes on the docs as they are after tickets 05 and 06
- [ ] A throwaway commit that adds a 1,001-character line to a reference doc turned `Checks` red with a message naming the file and line, and was then removed
- [ ] The index's working preferences name the two limits; the readme's Checks section and the testing reference doc describe the guard
- [ ] The tests, lint, both type checks and the format check (if ticket 01 has landed) pass
- [ ] The changelog has a plain-language "Behind the scenes" line
