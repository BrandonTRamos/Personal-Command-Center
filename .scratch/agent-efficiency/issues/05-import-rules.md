# 05: Import rules

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** A circular import, or an import in a direction the codebase doesn't allow, fails lint with a message that says what to do instead.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Circular imports are refused. The cycle between the maintenance rules and their seed data is gone, with the seed functions imported from their own module
- [x] `src/lib` can't import screens, components or the desktop layout. The Today hook, the one module that does, is moved or has its shared parts moved, whichever is smaller
- [x] Functions can't import screens, components, the desktop layout or native code
- [x] `src/lib` can still import native code, which push and the badge do on purpose
- [x] Each message names the rule and the fix. A kept exception names the rule and gives a reason on the line
- [x] One deliberate break of each rule fails lint, is quoted in the pull request and is then removed
- [x] Tests pass with nothing edited except import paths of moved modules
- [x] Today and House are looked at in demo mode at 390px and on desktop
- [x] `AGENTS.md` and the reference docs name the new place of anything that moved
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
