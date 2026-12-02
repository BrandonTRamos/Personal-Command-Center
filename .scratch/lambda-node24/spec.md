# Lambda functions on Node.js 24

**Status:** ready-for-agent

**Tickets:** `issues/01-every-backend-function-is-raised-to-node-24.md`, then `issues/02-show-what-the-deploy-would-change.md`. They end at a branch that is ready to merge. What comes after the merge is the manager's, in the Post-merge and Deferred checklists under Further Notes.

Scoped 2026-12-01. Decisions already made by Brandon and the manager: this is a Lambda runtime upgrade only; anything that needs Brandon is left to the end; the manager merges. The approach for Amplify's own branch linker follows the working precedent in the TinCan/Podcasts repo (its spec `.scratch/tincan-node-24/spec.md` and its backend Node version rule, both on that repo's `main`).

## Problem Statement

Command Center's backend runs on AWS Lambda functions, and eight of the production ones run on Node.js 22. AWS retires each Node.js version from Lambda on a schedule: after the retirement date a function gets no more security patches, and some weeks later it can no longer be created or updated, which would stop deploys. AWS's notice lists the Node.js 22 functions in Brandon's account, eight of them in this app. (AWS's Lambda runtimes page gave April 30, 2027 as the Node.js 22 date when this was written; confirm it there before relying on it.)

Seven of the eight are the app's own functions. The eighth belongs to Amplify: its branch linker, which Amplify fixes on Node.js 22 inside its own library. No setting in this repo reaches it, and the newest Amplify release (the one installed) still has it on 22. So changing the seven by hand would leave the count at one, with nothing in the repo that says why.

## Solution

All eight functions run on Node.js 24 after one ordinary deploy, and nothing else about the backend changes.

- **One rule for the whole backend.** The backend names its Node.js version once. When the backend is built for a deploy, every Lambda function on an older Node.js is raised to that version: the seven app functions, Amplify's branch linker, and any function added later.
- **Nothing else moves.** Functions already on Node.js 24, and the one Python function, are left as they are. No function is replaced or renamed, so the MCP address, the schedules, the Task table trigger and the app's operations keep working without a change.
- **Brandon sees no difference in the app.** Pushes, calendar sync, repeating tasks, the AWS page, agent keys and the agents' MCP tools behave as before.
- **The result is checked twice.** Before merging, against what the deploy would make. After deploying, against what AWS reports.

## User Stories

### The outcome

1. As Brandon, I want all eight of this app's Node.js 22 functions on Node.js 24, so that AWS's retirement of Node.js 22 never blocks a deploy or leaves a function unpatched.
2. As Brandon, I want Amplify's branch linker moved too, so that the count AWS reports for this app goes to zero and not to one.
3. As Brandon, I want the app to behave exactly as before, so that a maintenance change costs me no attention.
4. As Brandon, I want my push notifications to keep arriving on time, so that reminders aren't missed while the functions change.
5. As Brandon, I want calendar sync to keep running every 10 minutes, so that my calendar stays current.
6. As Brandon, I want completing a repeating task to still create the next occurrence, so that no series stops.
7. As Brandon, I want the AWS page's live check, controls and costs to keep working, so that I can still watch and control my instances.
8. As Brandon, I want Settings > Agent keys to keep listing, making and revoking keys, so that I can still manage agents.
9. As Brandon, I want the nightly cleanup to keep running, so that old rows are still removed and lost repeats are still repaired.
10. As an outside agent, I want the MCP address and my key to keep working unchanged, so that I don't need to be reconfigured.
11. As an outside agent, I want every MCP tool to answer as before, so that my runs don't fail after the deploy.

### Safety of the change

12. As Brandon, I want only the Node.js version to change on those eight functions, so that there is nothing else to review or to go wrong.
13. As Brandon, I want no function replaced or renamed, so that the MCP address, the schedules and the Task table trigger are untouched.
14. As Brandon, I want functions already on Node.js 24 and the Python function left alone, so that the change touches only what needs it.
15. As Brandon, I want no function ever lowered to an older Node.js, so that the rule can't undo an upgrade Amplify ships later.
16. As Brandon, I want a function added later to start on Node.js 24 by itself, so that I don't have to remember a setting.
17. As Brandon, I want the rule to do nothing once Amplify moves its branch linker itself, so that it never needs removing.
18. As Brandon, I want a failed deploy to leave the functions on Node.js 22 and working, so that a bad deploy costs nothing.
19. As Brandon, I want a clear way back after a successful deploy, so that a problem found later can be undone the usual way.
20. As Brandon, I want no new AWS resources and no change to my bill, so that this stays a maintenance change.

### Checking it

21. As the manager, I want a test that proves the rule on a made-up backend, so that a mistake in it stops the deploy.
22. As the manager, I want to see, before merging, what the deploy would change in the real backend, so that I merge knowing it is the eight runtimes and nothing else.
23. As the manager, I want the list of functions and their runtimes before and after, so that I can compare them with AWS's own count.
24. As the manager, I want the existing tests run on Node.js 24 once, so that code that only breaks on the new version is found before the deploy.
25. As the manager, I want the checks that need no person done first and the ones that need Brandon collected at the end, so that he is asked once.
26. As the manager, I want each function seen starting on Node.js 24 in AWS's own records, so that "deployed" also means "running".
27. As the manager, I want the pull request to say what infrastructure changes and what it costs, so that the repo's rule for infrastructure changes is met.
28. As the manager, I want to do the merge myself, so that the deploy happens when I choose.

### Later work

29. As a future agent, I want one named Node.js version for the backend, so that the next upgrade is one edit.
30. As a future agent, I want `AGENTS.md` to say how functions get their Node.js version, so that I don't put a runtime back on a function definition.
31. As a future agent, I want the before-and-after function list kept with this spec, so that I can see what was expected.
32. As Brandon, I want the changelog to mention the upgrade in plain language, so that I know why a deploy happened.

## Implementation Decisions

**The backend's Node.js version is one rule over the whole backend.**

- A new backend module holds the backend's Node.js version (24) and the rule. The backend definition applies the rule once, to the backend's root stack.
- When the backend is synthesized, every Lambda function under that stack whose runtime is a Node.js older than the backend's version is raised to it. This covers functions in nested stacks, functions made after the rule is applied, and functions the CDK makes as raw resources.
- A function on that version or a newer one is left alone. So is a function on another language. Nothing is ever lowered.
- The rule changes only the function's runtime. It does not change its name, its place in the stack or its code.
- This is the rule the TinCan/Podcasts backend runs in production. Port it as it is there; do not redesign it.

**Function definitions name no runtime.**

- The seven function definitions lose their Node.js 22 setting and name no runtime. The rule is the only place the version is written.
- Why not write 24 on each definition, which is Amplify's documented way: it is seven places, a new function that leaves it out would quietly get 22, and it cannot reach the branch linker. With the rule, a function that names nothing is still raised.
- Consequence, accepted: Amplify still bundles the functions' code as it does for Node.js 22, and they run on 24. Code built for an older Node.js runs on a newer one. It also means the deploy changes no function's code, only its runtime.

**What the deploy changes: eight runtimes, nothing else.** Confirmed by a trial synthesis of the real backend on 2026-12-01 with the precedent's rule applied and the seven settings removed (nothing was deployed, and the trial was discarded):

- The production backend has 13 Lambda functions. The same 13 are there before and after, with the same identities.
- Eight change from `nodejs22.x` to `nodejs24.x`: `agent-keys`, `aws-monitor`, `calendar-sync`, `cleanup`, `mcp`, `notify`, `task-repeat`, and Amplify's branch linker handler.
- Five are untouched: four already on `nodejs24.x` (the branch linker's provider framework, the two table manager providers, S3 auto-delete) and one on `python3.13` (the bucket deployment).
- The only other difference in the templates is the address of the `data` nested stack's template, which changes because that template now has seven different runtimes in it. No memory size, timeout, schedule, permission, environment variable, concurrency limit or code changes.
- The full list by identity is under Further Notes.

**No handler changes are expected.**

- Lambda's Node.js 24 runtime no longer accepts callback-style handlers. All seven handlers are async functions that take no callback, and the branch linker's handler returns a promise (checked 2026-12-01).
- The whole test suite passes on Node.js 24 as the code stands (79 files, 1,299 tests on v24.23.0, 2026-12-01).
- The push library's offline steps (keys, encryption, signing) run on Node.js 24 without error or warning (checked 2026-12-01). It depends on an old helper that uses a Node.js feature marked for removal in a later version; that is not a problem on 24.
- The functions bundle their own copy of the AWS SDK for their own work, so that does not change with the runtime. One piece does: Amplify's start-up step that reads a function's secrets uses the AWS SDK built into the Lambda runtime, and Node.js 24's runtime carries a newer one. Only `calendar-sync` and `notify` have secrets. Both run on a schedule within minutes of the deploy, so a clean run of each on Node.js 24 is the check that secrets still load.
- If a test or a function does fail only on Node.js 24, that is a finding: fix the cause in the same pull request and say so there. Do not weaken a test.

**No dependency changes.** The installed Amplify and CDK versions already support Node.js 24. `package.json` and the lockfile are not touched.

**The build stays on Node.js 22.** The pipeline's own Node.js version, the npm 10 lockfile rule and local tooling are unchanged. So the pipeline's tests run on Node.js 22 while the functions run on 24; the one-time Node.js 24 test run covers that for this change.

**The tickets end at a branch that is ready to merge.** They cover only what can be finished on an integration branch before the merge: the rule and its tests, the definitions, the checks that need no deploy, and the documents. The production deploy, the checks against AWS and Brandon's own checks are the manager's, after the merge, from the two checklists under Further Notes. No ticket waits on them.

**Deploying is the ordinary pipeline.** The manager merges the pull request to `main` with a normal merge (it changes backend code, so never `[skip-cd]`). CloudFormation changes each function's runtime in place. Schedules keep firing through the change; a run in progress finishes on the old runtime.

**Rolling back.**

- A pipeline failure before the backend deploys (tests, type checks, synthesis) changes nothing.
- A failure during the backend deploy: CloudFormation rolls the stack back by itself and the functions stay on Node.js 22.
- A problem found after a successful deploy: revert the merge with a pull request, which the manager merges. The pipeline then puts the eight back on Node.js 22. Because no function's code changed, the revert is also runtime only.
- No one changes a runtime by hand in the AWS console or CLI. That would leave the stack out of step with the repo.

**Documentation in the same pull request.** `AGENTS.md` (how functions get their Node.js version; the New function checklist; that the build stays on Node.js 22) and `CHANGELOG.md` under Behind the scenes. The architecture diagrams name no runtime and add no service, so they need no change; check that this is still true.

**Infrastructure and cost, to state in the pull request.**

- No resource is added, removed or replaced. Eight existing functions change one property.
- Lambda charges the same per request and per second on every Node.js version, so the bill is expected to be unchanged. Start-up and run times may shift slightly either way; at this app's volume that is a fraction of a cent a month. This is an estimate, not a measurement.
- Each deploy (and a rollback, if one is needed) is one ordinary Amplify build of about 5 to 20 minutes, roughly $0.05 to $0.20 at Amplify's per-minute build price, less if inside the free allowance. Estimate.
- The checks read function settings, stack status and logs. Those calls are free or negligible.

## Testing Decisions

A good test here asserts what a deploy would make, or what AWS reports, and not how the rule is written.

**Existing seams, unchanged.**

- The Vitest suites over the pure modules beside each function, the backend type check, lint and the app build. No assertion changes.
- They also run once on Node.js 24 for this change. That is the regression check for the handlers' own logic.

**One new seam: the rule, at the synthesized template.** Build a made-up stack, apply the rule, and read the CloudFormation template it produces. Prior art: the TinCan/Podcasts tests for the same rule; this repo's backend tests live beside the code and run in the same Vitest suite, so the pipeline's `npm test` runs them before any deploy. Cases:

- a function on Node.js 22 comes out on Node.js 24
- a function on Node.js 24 is unchanged
- a function on a newer Node.js is unchanged
- a function on another language is unchanged
- a function made as a raw resource is covered, and a raw one on another language is unchanged
- a function in a nested stack is covered
- a function made after the rule was applied is covered
- the rule changes nothing but the runtime: the same resources, with the same identities, come out with and without it

The precedent also tests that its Node.js version file matches the backend's version. That does not apply here: this repo has no such file and the build stays on Node.js 22.

**Synthesized metadata of the real backend (a check, not a unit test).** Synthesize the real backend locally as the production branch, without deploying, and list every Lambda function's identity and runtime. Compare with the before list under Further Notes. Expected: the same 13 identities, the eight on `nodejs24.x`, the five unchanged, and no other difference between the before and after templates than those eight runtimes and the `data` template's address. A small read-only script kept with the repo's other check scripts makes this repeatable; its output goes in the pull request. It is not a Vitest test because it needs Amplify's deploy context and about a minute of bundling. It makes no AWS calls.

**After the merge: not tickets.** The tickets end at a branch that is ready to merge. Everything that needs the production deploy, AWS's own records or Brandon is not a ticket; it is in two checklists under Further Notes:

- **Post-merge checklist**, the manager's: the build and stacks, the deployed runtimes, and each function seen running on Node.js 24. All read-only, none of it needs Brandon.
- **Deferred checklist**, Brandon's: the things only he can do in the app, in one pass, once the post-merge checklist is green.

Not tested: the branch linker actually running on Node.js 24. Amplify calls it only when the branch's backend is first linked or is deleted, so this deploy does not run it. The evidence is that its handler has the shape Node.js 24 accepts, and that TinCan/Podcasts deploys with the same function on Node.js 24.

## Out of Scope

- The build's Node.js version, npm version and lockfile rule. Moving the pipeline and local tooling to Node.js 24 would be its own change.
- Dependency upgrades, including Amplify. If a later Amplify release moves the branch linker itself, the rule simply finds nothing to do.
- Changes to any function's logic, memory, timeout, schedule, permissions or concurrency.
- The sandbox. Its stack has two old functions on Node.js 22 (`calendar-sync` and `mcp`, last changed October 2026). They are not part of production's eight. The next sandbox deploy from a branch with the rule moves them; deleting the sandbox removes them. Either is Brandon's to do, at the end.
- Brandon's other Amplify apps. Each has its own scoping.
- Any function not under this app's backend stack.
- Changing a runtime by hand in AWS.

## Further Notes

### The functions, before and after

Production backend stack `amplify-d2bie18ezxg8tg-main-branch-6a562b4f52`, us-east-1. The local synthesis and the deployed functions agreed exactly on 2026-12-01: 13 functions, same identities, same runtimes.

| Function (CloudFormation identity) | Now | After |
| --- | --- | --- |
| `agentkeyslambda6F22BCFF` | nodejs22.x | nodejs24.x |
| `awsmonitorlambda49F37328` | nodejs22.x | nodejs24.x |
| `calendarsynclambdaD32F9A39` | nodejs22.x | nodejs24.x |
| `cleanuplambda25C74F23` | nodejs22.x | nodejs24.x |
| `mcplambda9D2E2626` | nodejs22.x | nodejs24.x |
| `notifylambda4A310AAC` | nodejs22.x | nodejs24.x |
| `taskrepeatlambda626EF9C2` | nodejs22.x | nodejs24.x |
| `AmplifyBranchLinkerCustomResourceLambda582AC093` (Amplify's) | nodejs22.x | nodejs24.x |
| `AmplifyBranchLinkerCustomResourceProviderframeworkonEvent3B23F900` | nodejs24.x | unchanged |
| `TableManagerCustomProviderframeworkonEvent1DFC2ECC` | nodejs24.x | unchanged |
| `TableManagerCustomProviderframeworkisComplete2E51021B` | nodejs24.x | unchanged |
| `CustomS3AutoDeleteObjectsCustomResourceProviderHandler9D90184F` | nodejs24.x | unchanged |
| `CustomCDKBucketDeployment8693BB64968944B69AAFB0CC9EB8756C1536MiBC5D8AB21` | python3.13 | unchanged |

### How the count of eight reconciles

- Expected: 8. Deployed on `nodejs22.x` in this app's stack: 8. Synthesized from the repo: 8. They are the same eight.
- Seven come from the repo's function definitions. One, the branch linker handler, comes from inside Amplify, which is why a repo setting alone gives seven.
- Not counted in the eight: the two old sandbox functions (see Out of Scope).

### Checking the real backend before merging

Synthesizing locally uses Amplify's own way of building the backend, with the production branch's identity given as context, and writes the templates to a folder. It deploys nothing and needs no AWS access:

```
CDK_CONTEXT_JSON='{"amplify-backend-namespace":"d2bie18ezxg8tg","amplify-backend-name":"main","amplify-backend-type":"branch"}' CDK_OUTDIR=<folder> npx tsx amplify/backend.ts
```

Every `*.template.json` in that folder is then read for resources of type `AWS::Lambda::Function` and their `Runtime`. Run it once on `main` (before) and once on the branch (after) and compare. As a by-product it writes the function environment files the backend type check needs locally.

### Post-merge checklist (the manager)

Not tickets. The manager merges the pull request to `main` with a normal merge (never `[skip-cd]`: it changes backend code) and then owns these. All read-only against AWS, one command at a time. `<name>` is a function's full name from the list command.

- [ ] The build succeeded: `aws amplify list-jobs --app-id d2bie18ezxg8tg --branch-name main --region us-east-1 --max-items 3`
- [ ] The backend stack finished updating (`UPDATE_COMPLETE`): `aws cloudformation describe-stacks --region us-east-1 --stack-name amplify-d2bie18ezxg8tg-main-branch-6a562b4f52 --query "Stacks[0].StackStatus"`
- [ ] No function of this app is on `nodejs22.x`: twelve on `nodejs24.x`, one on `python3.13`, the same 13 names as before: `aws lambda list-functions --region us-east-1 --query "Functions[?contains(FunctionName,'d2bie18ezxg8tg')].[FunctionName,Runtime]" --output text`
- [ ] Each of the eight is active with its last update successful: `aws lambda get-function-configuration --region us-east-1 --function-name <name> --query "[Runtime,State,LastUpdateStatus]"`
- [ ] The identities are unchanged: each function's `aws:cloudformation:logical-id` tag (`aws lambda get-function`) matches the table above
- [ ] `notify` has started on Node.js 24 and run without error (within about 5 minutes; this also proves its secret loads): `aws logs filter-log-events --region us-east-1 --log-group-name /aws/lambda/<name> --filter-pattern "INIT_START" --start-time <deploy time in ms> --limit 2`. The line names the runtime: `INIT_START Runtime Version: nodejs:24...`
- [ ] `calendar-sync` the same (within about 10 minutes; proves its secrets load)
- [ ] `aws-monitor` the same (the deploy's own status change triggers it)
- [ ] `mcp` refuses a request with no key as unauthorized (401) at its address, and its log then shows a Node.js 24 start. No key is used
- [ ] No errors on the eight since the deploy (the Lambda `Errors` metric, or their logs)
- [ ] `cleanup` has started on Node.js 24 and run without error after its next nightly run (midnight UTC)
- [ ] `task-repeat` and `agent-keys` show a Node.js 24 start in their logs once something has used them (they wait on the deferred checklist if nothing has)

If any of these fails: roll back as under Implementation Decisions (a revert pull request), and do not change a runtime by hand.

### Deferred checklist (needs Brandon)

Not tickets. One pass, after the post-merge checklist is green. The manager decides when to ask.

- [ ] Settings > Agent keys lists the keys (`agent-keys`)
- [ ] Complete a repeating task and see the next occurrence, then Undo (`task-repeat`)
- [ ] Open the AWS page and tap Refresh (`aws-monitor` through the app)
- [ ] Calendar > Sync now (`calendar-sync` through the app)
- [ ] A push notification arrives (`notify` sending for real)
- [ ] An agent makes one MCP call with its key (`mcp` end to end)
- [ ] Optional: the sandbox's two old Node.js 22 functions. Redeploy the sandbox from a branch with the rule, delete it, or leave it (open point 1)

### The precedent to port

The rule and its tests come from the TinCan/Podcasts repo (`BrandonTRamos/Podcasts` on GitHub; on Brandon's machine at `/home/brandon/Documents/Repo/Podcasts`), on its `main` at commit `2beddf5` (2026-12-01):

- the rule: `amplify/runtime/runtime.ts` (`BACKEND_NODE_VERSION`, `raiseNodeVersion`)
- its tests: `amplify/runtime/runtime.test.ts`, with the small made-up-function helper `amplify/test/lambda.ts`
- how it is applied: one call on the backend's root stack in `amplify/backend.ts`, straight after the backend is defined
- its own spec and tickets: `.scratch/tincan-node-24/`

Read them from that commit (`git show <commit>:<path>`) and not from a checkout that may have moved on. Leave out the precedent's test that compares the backend's version with a Node.js version file; this repo has none.

### Evidence that the approach works elsewhere

The TinCan/Podcasts app (`d1s9jkcv1hp6j9`) runs the same rule. Its branch linker handler has the same identity as this app's (`AmplifyBranchLinkerCustomResourceLambda582AC093`) and was on `nodejs24.x`, active, with its last update successful, on 2026-12-01.

### Open points for the manager

None of these blocks the work.

1. **The sandbox's two Node.js 22 functions.** Redeploy the sandbox, delete it, or leave it? It needs Brandon either way, so it sits with the end-of-work checks.
2. **The build's Node.js version.** Leaving it on 22 means the pipeline tests on a different version from the one the functions run on. A follow-up could move it, as TinCan/Podcasts did; it brings npm 11 and the lockfile rule with it.
