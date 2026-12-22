# 04: Stricter TypeScript rules

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** A function that returns a value on only some paths, a missing `override`, or an unused name in the backend fails the type checks.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] "No implicit returns" and "no implicit override" are on for the app and the backend
- [x] Unused locals and parameters are refused in the backend, as they are in the app
- [x] Existing findings (about two on 2026-12-22) are fixed with no change in behaviour. The count is taken again on a clean install first
- [x] A deliberate missing return in the app and one in the backend each fail, are quoted in the pull request and are then removed
- [x] The full test suite passes with no test edited to fit
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
