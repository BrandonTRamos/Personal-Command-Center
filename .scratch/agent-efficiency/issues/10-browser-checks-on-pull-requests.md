# 10: Browser checks on every pull request

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** Today, Tasks and the briefing security check run in a real browser on every pull request and must pass before a merge.

**Blocked by:** 01 (One check command)

**Status:** done

- [x] Today and Tasks are checked in demo mode at phone and desktop widths, and the briefing security check runs, all in Chromium
- [x] They reuse the existing scripts. Where one covers more than is needed, it gains a way to run its short part
- [x] They run as a step in the existing `Checks` job, so the ruleset on `main` doesn't change
- [x] Each passes 10 times in a row on GitHub's runner before it is required, and the runs are linked in the pull request. One that doesn't is fixed or left out, with no automatic retry
- [x] They add no more than about three minutes, and the measured time is in the pull request
- [x] A failure says what was expected and uploads a screenshot that is kept for a short time. Demo data only, no secret and no AWS access
- [x] A deliberate break in Today turns `Checks` red, is quoted in the pull request and is then removed
- [x] `AGENTS.md` or the testing reference doc says which checks run on pull requests and which stay manual
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142. `Checks` went red on the deliberate breaks in run 51141548536, since removed.
