# 02: Turn on the wider lint rules and fix the mechanical findings

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** The linter looks for likely mistakes and slow patterns as well as certain ones, in the app, the backend and the scripts, and a new warning fails both a local run and the `Checks` job.

Start by running the "suspicious" and "performance" rule sets again and working from that list: the counts in the spec are from 2026-12-20. Turn both sets on as warnings. Turn off the three rules the spec names as not fitting this code, each with its reason beside it in the config. If the fresh run shows another rule that is plainly wrong for this code, turn it off the same way and say so in the pull request; do not turn off a rule only because it has many findings.

Fix the mechanical class in code: a name that hides another, a caught error not passed on as the cause, `new` used for its side effect, a name with a leading underscore.

Do not fix the behaviour class here (effect dependencies and other hook findings, a component defined inside a component, an array index as a key, an object or array as a default prop, a context value built on every render). Suppress each on its line, naming the rule, with a reason that starts "to review" so tickets 03 and 04 can find them.

Make the lint script itself treat warnings as failures, and have `Checks` call it with no extra flag.

Merge normally: this changes code, so it starts a deploy.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] The "suspicious" and "performance" rule sets are on for the app, the backend and the scripts; the other optional sets stay off
- [x] Each rule turned off has its reason written beside it in the config
- [x] The lint script fails on a warning when run locally, and `Checks` runs that same script
- [x] Every mechanical finding is fixed in code, with no suppression
- [x] Every behaviour finding is suppressed on its line with the rule named and a reason starting "to review"; no suppression is bare
- [x] The lint script reports nothing
- [x] A throwaway commit with one new warning turned `Checks` red on the pull request, and was then removed
- [x] The tests, both type checks, the format check and both builds pass with no test changed to make it pass
- [x] The pull request lists every rule set turned on, every rule turned off with its reason, the number of findings fixed per rule, and every finding left "to review"
- [x] The readme's Checks section and the testing reference doc say which rule sets are on and how a kept finding is written
- [x] The changelog has a plain-language "Behind the scenes" line

## Comments

- 2026-12-20 — Fixed in PR #130 (`2d94757`). A single warning failed Checks in run 50681090295. The throwaway commit was removed and all checks passed. The PR grouped findings by category to protect private details. Amplify job 175 succeeded.
