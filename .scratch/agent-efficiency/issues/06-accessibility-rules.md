# 06: Accessibility rules

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** Lint catches common mistakes that stop a control working by keyboard or with a screen reader.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The linter's correctness rules for accessibility are on
- [x] Preferring a tag over a role, and no autofocus, are turned off, each with its reason beside it
- [x] Every remaining finding (about 15 on 2026-12-22) is fixed, or kept with the rule's name and a reason on the line
- [x] Each changed control works by keyboard and looks the same, checked in demo mode at 390px and on desktop, in Light and Dark
- [x] A deliberate break fails lint, is quoted in the pull request and is then removed
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
