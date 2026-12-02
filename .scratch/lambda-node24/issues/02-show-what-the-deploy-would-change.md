# 02: Show what the deploy would change

**Spec:** `.scratch/lambda-node24/spec.md`.

**What to build:** Before the manager merges, the pull request shows what the deploy would do to the real backend, so the merge is made knowing it is eight runtimes and nothing else.

A small read-only check builds the real backend locally the way the pipeline does for the production branch, without deploying and without calling AWS, and lists every Lambda function with its identity and runtime. It fails if any function is left on a Node.js older than the backend's version. It can also compare two such builds and list every difference between them. Keep it with the repo's other check scripts so the next Node.js upgrade can reuse it. How to build the backend locally is under "Checking the real backend before merging" in the spec.

Run on the branch, its list must match the After column of the spec's table. Compared with a build from `main`, the only differences must be the eight runtimes and the address of the `data` nested stack's template.

The same ticket gathers the rest of the pre-merge evidence: the existing test suite run once on Node.js 24 (the pipeline tests on Node.js 22, the functions will run on 24), and a pull request description the manager can merge from.

Do not deploy anything, the sandbox included. Do not tick the spec's Post-merge or Deferred checklists: those are the manager's, after the merge.

**Infrastructure:** none. The check runs locally and creates nothing in AWS.

**Blocked by:** 01 (the after list needs the rule in place)

**Status:** done

- [x] A read-only check builds the real backend locally as the production branch and lists every Lambda function's identity and runtime; it deploys nothing and makes no AWS calls
- [x] It fails, naming the function, when any function is on a Node.js older than the backend's version, and passes when none is
- [x] Given two builds, it lists every difference between their templates
- [x] On the branch, the list matches the After column of the spec's table: the same 13 identities, eight raised to `nodejs24.x`, four unchanged on `nodejs24.x`, one on `python3.13`
- [x] Compared with a build from `main`, the only differences are the eight runtimes and the `data` nested stack's template address; anything else is a finding to fix or explain before the pull request is ready
- [x] The existing test suite passes when run once on Node.js 24, with no assertion changed; a failure that happens only on Node.js 24 is fixed at its cause and described in the pull request
- [x] The pull request description has: the before and after function lists, the comparison's result, the Node.js 24 test result, the infrastructure and cost statement from the spec, a note that it is merged normally (never `[skip-cd]`), and a pointer to the spec's Post-merge and Deferred checklists
- [x] `AGENTS.md` names the check and when to run it
- [x] The spec's Post-merge and Deferred checklists are left unticked
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

2026-12-01: done on integration branch lambda-node24-implementation (branch node24-02), for PR https://github.com/BrandonTRamos/Personal-Command-Center/pull/73. The check is `scripts/lambda-runtimes-check.ts` (rules in `amplify/runtime/templates.ts`). Branch: 13 functions, 12 `nodejs24.x`, 1 `python3.13`. Against `main` built from the same folder: 9 differences, the eight runtimes and the `data` template address. Built from different folders, the seven app functions' `Code.S3Key` also differs: their `index.mjs` is identical and only the source map's paths to the checkout differ (explained in the script and `AGENTS.md`). Full suite on Node.js v24.23.0: 81 files, 1,314 tests pass.
