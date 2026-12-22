# Deploy and operations

Production's address, the notes-only `[skip-cd]` merge, checking a build and the npm 10 rule are in `AGENTS.md` (Deploy).

- Production outputs (MCP URL, agent keys table): `npx ampx generate outputs --app-id d2bie18ezxg8tg --branch main --format json --out-dir /tmp/prod-outputs`.
  - `amplify_outputs.json` is gitignored; without it the app runs in demo mode.
- Functions' Node.js version: every Lambda function under the backend runs on Node.js 24, set in one place, `BACKEND_NODE_VERSION` in `amplify/runtime/runtime.ts`.
  - `raiseNodeVersion(backend.stack)` in `amplify/backend.ts` raises any function on an older Node.js to it when the backend is built: ours, Amplify's own (its branch linker, which Amplify fixes on Node.js 22) and the CDK's, in nested stacks too; a function on that version or newer, or on Python, is left alone, and only the runtime changes (tested in `amplify/runtime/runtime.test.ts`).
  - The next upgrade is that one number.
  - The build itself stays on Node.js 22 (see Dependencies in `AGENTS.md`).
- Checking functions' runtimes before merging: `npx tsx scripts/lambda-runtimes-check.ts` builds (synthesizes) the backend locally as production's `main` branch into a temp folder outside the repo (no deploy, no AWS credentials, about a minute), lists every Lambda function's identity and runtime, and fails naming any on a Node.js older than `BACKEND_NODE_VERSION`;
  - `--compare <before> <after>` lists every difference between two builds' templates (how to build `main` and a branch for that is at the top of the script; build both from the same folder, or every function's code hash differs too).
  - Rules in `amplify/runtime/templates.ts` (tested); the script itself is type-checked with the backend (`amplify/tsconfig.json` includes it).
  - Run it for the next Node.js upgrade, or any change that could affect functions' runtimes (a new function, an Amplify or CDK upgrade), and put its output in the PR.
- `amplify/runtime/publicErrors.ts` keeps private URLs and records out of errors.
  - Outlook fetch failures expose only an approved error category or `network error`.
  - Agent key creation and decision write failures use fixed messages and causes.
  - The key creation log includes only an approved failure category or `unknown error` after the operation label.
- Secrets (Amplify console > Hosting > Secrets; never ask the user to paste them in chat): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `VAPID_PRIVATE_KEY`, `OUTLOOK_ICS_URL` (optional), `APPLE_PUSH_KEY` (optional: `.p8` PEM or base64-encoded `.p8`), `APPLE_PUSH_KEY_ID` (optional: 10-char APNs key ID), `APPLE_PUSH_TEAM_ID` (optional: 10-char Apple team ID).
  - The sandbox has the Google ones only.
  - Function secrets are read at run time, so a new or changed value needs no deploy, and an unset one leaves Amplify's placeholder text in the variable (no deploy error).
- Type-checking functions (`npx tsc --noEmit -p amplify/tsconfig.json`) needs `.amplify/generated/env/<function>.ts` (gitignored).
  - `npx tsx scripts/lambda-runtimes-check.ts` writes them as a by-product, in a few seconds and with no AWS access, which is how `npm run check` gets them (it runs that check before `backend-types`); `npx ampx sandbox` writes them too.
  - A copy of another function's file works as a stand-in.
- Pull request checks (`.github/workflows/ci.yml`, job `Checks`, Linux, Node.js 22 as Amplify's build).
  It installs the packages, fails if that changed the lockfile, then runs `npm run check` and, even when that fails, `npm run check:browser` in Chromium.
  - A failed browser check uploads its screenshots, demo data only, as `browser-failures`, kept for 3 days. Nothing is retried.
  - See `testing.md` for those commands, and for formatting, lint (import rules included), color tokens and the documentation and changelog rules.
  - It checks out all history (`fetch-depth: 0`), because the changelog rule needs the merge base with `main`.
  - No secrets, no AWS access and no path filter.
  - The ruleset "main only through pull requests" requires `Checks` to pass, so a pull request can't merge red; renaming the job means changing the ruleset's required check too.
  - It runs on notes-only pull requests as well: a required check that never ran would block the merge.
- For a branch started before the one-time reformat, fetch and merge the reformat commit’s parent first (use the hash in `.git-blame-ignore-revs` on `origin/main` followed by `^`).
  - This brings in the formatter.
  - Run `npm ci`, then `npm run format` and commit the formatting alone.
  - Finally merge `origin/main` and resolve any remaining conflicts.
- Hosting: rewrite `/<*>` → `/index.html` (200); `Cache-Control: no-cache` on `sw.js`, `index.html` and `deployed-commit.txt`.
- Security rollout and maintenance: `docs/security.md` covers MFA, logout/offline cleanup, key rotation/quotas, hosting CSP compatibility and remaining upstream dependency advisories.
  - Read it before changing those boundaries.
- Amplify connects to GitHub through the Amplify GitHub App (migrated from a personal access token on Oct 23, 2026), so the connection doesn't expire.
- The repo went public on 2026-12-05; its final settings are recorded in the comments of `.scratch/iphone-app/issues/02-make-the-repo-public.md`.
- Cost tracking: every backend resource is tagged `project: command-center` (`Tags.of(backend.stack)` in `amplify/backend.ts`); the Amplify Hosting app gets the same tag by hand; the Amplify console has no tags screen, so use CloudShell: `aws amplify tag-resource --region us-east-1 --resource-arn arn:aws:amplify:us-east-1:481556163450:apps/d2bie18ezxg8tg --tags project=command-center` (or Tag Editor).
  - Activate `project` under Billing > Cost allocation tags, then group or filter by it in Cost Explorer.
- New function checklist: `defineFunction` with no `runtime` (the Node.js version comes from `amplify/runtime/runtime.ts`) and `resourceGroupName: 'data'` if it touches the data schema, add it to `defineBackend`, run the functions' runtimes check so its env file exists for the type check (above), and update `docs/architecture-parts.js` and `docs/architecture.svg`.
  - Add the schema's `allow.resource(...)` for functions that call the data API.
  - The decision Lambda is an exception.
  - It resolves two authenticated operations directly against the Decision table with only GetItem and UpdateItem in `amplify/backend.ts`.
  - Keep it outside the schema-wide grant.
