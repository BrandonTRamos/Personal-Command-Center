# 08: Docs and changelog rules

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** A doc that names a missing file fails the check command. So does a pull request that changes more than notes without a changelog line.

**Blocked by:** 01 (One check command)

**Status:** done

- [x] A repo path in backticks in `AGENTS.md` or a reference doc must exist. Paths with a wildcard or placeholder are skipped
- [x] A branch that differs from its merge base with `main` by anything other than Markdown, `docs/` and `.scratch/` must also change the changelog
- [x] With no base to compare with, the changelog rule says it was skipped
- [x] The `Checks` job fetches enough history to find the merge base
- [x] Both rules are added to the existing documentation limits module, which stays pure. Its tests cover an existing path, a missing path, a wildcard, a notes-only change, an app change with and without a changelog line, and no base
- [x] Each message says how to fix the problem
- [x] A missing path and a missing changelog line each fail the check, are quoted in the pull request and are then removed
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
