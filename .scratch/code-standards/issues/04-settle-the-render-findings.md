# 04: Settle the render findings

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** Every other behaviour finding left "to review" by ticket 02 is either fixed or kept for a stated reason: a component defined inside a component, an array index used as a key, an object or array as a default prop, a context value built on every render, and any other "to review" finding that is not an effect or hook one.

The rule is the same as in ticket 03. These fixes change when React rebuilds or re-renders part of a screen, so for each one say what the user could see differently (lost input focus, a list item keeping the wrong state, an extra render) and why the fix is safe, or keep the code with the real reason.

Look at every screen whose code changed in demo mode, at 390px and on desktop, in Light and Dark. For a key change on a list, add, remove and reorder items in that list and check that each row keeps its own state.

Merge normally: this changes code, so it starts a deploy.

**Infrastructure:** none.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] No finding of these kinds still carries a "to review" reason
- [ ] Each kept finding names the rule and gives a reason a later reader can check against the code
- [ ] The pull request lists each finding with what was done (fixed or kept) and why
- [ ] Each screen whose code changed was looked at in demo mode at 390px and on desktop, in Light and Dark, and the pull request says which
- [ ] The tests, lint, both type checks, the format check and both builds pass
- [ ] The changelog has a plain-language line for any fix that changes what Brandon sees, under Fixed; otherwise one "Behind the scenes" line
- [ ] Once this ticket and ticket 03 are both done, a search of the code finds no "to review" lint suppression
