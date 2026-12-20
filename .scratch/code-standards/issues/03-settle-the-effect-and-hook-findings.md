# 03: Settle the effect and hook findings

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** Every effect dependency finding and every other hook finding left "to review" by ticket 02 is either fixed or kept for a stated reason, and no screen behaves differently unless the pull request says so and why.

Take them one at a time. Change the code only where the behaviour is shown to be the same, or better with the reason stated: say for each fix why the effect runs at the same times as before, or which bug the old code had. Otherwise keep the code and replace the "to review" reason with the real one (why the missing dependency is safe to leave out, or why adding it would be wrong).

Hooks and components have no unit tests, by the repo's convention. Where a fix moves logic out of a hook into a pure module, that module gets tests beside it. Look at every screen whose code changed in demo mode, at 390px and on desktop, in Light and Dark.

Merge normally: this changes code, so it starts a deploy.

**Infrastructure:** none.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] No effect dependency or hook finding still carries a "to review" reason
- [ ] Each kept finding names the rule and gives a reason a later reader can check against the code
- [ ] The pull request lists each finding with what was done (fixed or kept) and why
- [ ] Each screen whose code changed was looked at in demo mode at 390px and on desktop, in Light and Dark, and the pull request says which
- [ ] Any logic moved into a pure module has tests beside it
- [ ] The tests, lint, both type checks, the format check and both builds pass
- [ ] The changelog has a plain-language line for any fix that changes what Brandon sees, under Fixed; otherwise one "Behind the scenes" line
