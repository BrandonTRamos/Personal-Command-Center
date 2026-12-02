# 01: Every backend function is raised to Node.js 24

**Spec:** `.scratch/lambda-node24/spec.md`.

**What to build:** When the backend is built for a deploy, every Lambda function on a Node.js older than 24 comes out on Node.js 24: the seven app functions (`agent-keys`, `aws-monitor`, `calendar-sync`, `cleanup`, `mcp`, `notify`, `task-repeat`) and Amplify's own branch linker handler, which Amplify fixes on Node.js 22 and no function setting can reach. Functions already on Node.js 24 and the Python function are left as they are, and nothing but the runtime changes on any function.

The backend names its Node.js version once, in one rule applied to the whole backend. The seven function definitions stop naming a runtime. The rule is the one the TinCan/Podcasts backend already runs in production: port it and its tests as they are (source and commit under "The precedent to port" in the spec), and do not redesign it.

Follow the spec's Implementation Decisions and Testing Decisions. This ticket changes backend code and documents only: no handler logic, no dependency or lockfile change, no change to the pipeline or the build's Node.js version.

Do not deploy anything, the sandbox included. The production deploy and every check against AWS are the manager's, after the merge.

**Infrastructure:** no resource is added, removed or replaced. At the next deploy eight existing functions change their Node.js version. No change to the bill is expected (spec, "Infrastructure and cost"). Say so in the pull request.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] One backend module holds the backend's Node.js version (24) and the rule, and the backend definition applies the rule once to the backend's root stack
- [x] The rule raises a function on a Node.js older than 24 to Node.js 24, and leaves alone a function on Node.js 24, on a newer Node.js, or on another language; it never lowers one
- [x] It covers functions in nested stacks, functions made after it is applied, and functions made as raw resources, so Amplify's branch linker handler is covered without naming it
- [x] It changes only the runtime: the same resources with the same identities come out with and without it
- [x] Tests assert each of the cases listed under "One new seam" in the spec's Testing Decisions, on the synthesized template of a made-up stack, and run as part of `npm test`
- [x] The seven function definitions name no runtime, and the backend's version is written in one place only
- [x] No handler, dependency, lockfile, pipeline or build setting is changed
- [x] `AGENTS.md` says how functions get their Node.js version, tells the New function checklist not to put a runtime on a function definition, and says the build stays on Node.js 22
- [x] `CHANGELOG.md` has a plain-language line under Behind the scenes for today's date
- [x] The architecture diagrams are checked: they name no runtime and no service changed, so they are left alone (update them if that turns out to be wrong)
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

2026-12-01: done on integration branch lambda-node24-implementation
