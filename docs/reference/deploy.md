# Deploy and operations

## Production deployment and outputs

- Amplify app `d2bie18ezxg8tg` serves `main` in `us-east-1` at https://main.d2bie18ezxg8tg.amplifyapp.com.
- A push to main runs `amplify.yml`. After `npm ci`, `npm test` gates `ampx pipeline-deploy` and `npm run build`. The build writes the commit and index.html SHA-256 to `dist/deployed-commit.txt` for iPhone release verification.
- For notes-only merges follow Deploy in `AGENTS.md`. Amplify needs `[skip-cd]` at the very end of the final commit message. PR titles and earlier commits have no effect.
- Check `aws amplify list-jobs --app-id d2bie18ezxg8tg --branch-name main --region us-east-1 --max-items 3 --query "jobSummaries[].[jobId,commitId,status]"`. Allow 5–20 minutes, longer for table changes. Existing web clients update on Refresh.
- Get production configuration including MCP URL and agent keys table with `npx ampx generate outputs --app-id d2bie18ezxg8tg --branch main --format json --out-dir /tmp/prod-outputs`. Keep `amplify_outputs.json` untracked. Its absence selects demo mode.

## Dependencies and lockfile

- Amplify builds with Node 22 and npm 10. An npm 11 lockfile breaks its `npm ci`.
- Add packages with `npx -y npm@10 install <pkg> --package-lock-only`. Run `npx -y npm@10 ci` and `npx -y npm@10 ci --dry-run`. Verify the `package-lock.json` diff only adds entries.
- For normal worktree setup use `npm run packages`. See `testing.md` for sharing and caches.

## Function runtimes and type checks

- `BACKEND_NODE_VERSION` in `amplify/runtime/runtime.ts` sets the Node 24 floor. `raiseNodeVersion(backend.stack)` in `amplify/backend.ts` changes only older Node runtimes, including Amplify's Node 22 branch linker, CDK functions and nested stacks. Leave newer versions and other languages alone.
- `npx tsx scripts/lambda-runtimes-check.ts` synthesizes as production main outside the repo without AWS access. It lists function identities and runtimes and fails on older Node. Run and include output in the PR for runtime changes, new functions or Amplify/CDK upgrades. See `amplify/runtime/runtime.test.ts`.
- Compare templates with `--compare <before> <after>`. Follow the script header to build both from the same folder to avoid spurious code hashes. See `amplify/runtime/templates.ts`.
- Synthesis also writes ignored `.amplify/generated/env/<function>.ts` for `npx tsc --noEmit -p amplify/tsconfig.json`. `npm run check backend-types` runs the prerequisite. A sandbox produces these too.

## New function checklist

- Use `defineFunction` without a runtime. Set `resourceGroupName: 'data'` for schema users. Add to `defineBackend` and run the runtime check above before type checking.
- Grant data API access with `allow.resource(...)`. Keep the decision Lambda outside the schema-wide grant. Its two authenticated operations use only GetItem and UpdateItem on the Decision table in `amplify/backend.ts`.
- Update `docs/architecture-parts.js` and `docs/architecture.svg`. Follow `AGENTS.md` for feature paths and cost disclosure.

## Secrets and error redaction

- Amplify console → Hosting → Secrets. Never ask for secrets in chat. Required names are `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` and `VAPID_PRIVATE_KEY`.
- Optional names are `OUTLOOK_ICS_URL`, `APPLE_PUSH_KEY` (PEM or base64 .p8), `APPLE_PUSH_KEY_ID` and `APPLE_PUSH_TEAM_ID` (10 characters each). The sandbox has only Google secrets.
- Functions read secrets at runtime. Changes require no deploy. Unset values can be placeholder text without deployment failure.
- `amplify/runtime/publicErrors.ts` excludes private URLs and records. Outlook errors expose an approved category or network error. Key creation and decision write failures use fixed messages and causes. Key creation logs only the operation plus approved category or unknown error.

## Pull request checks and CI

- `.github/workflows/ci.yml` uses Linux and Node 22. Code (`npm run check except tests`), Tests (`npm test`) and Browser (`npm run check:browser` in Chromium) run side by side. Required `Checks` passes only if all three do. Keep the name aligned with the main ruleset.
- Run even on notes-only PRs. No path filter, secrets or AWS access. Code checks out all history for the changelog merge base. See `testing.md` for local commands and failure logs.
- `.github/actions/packages` restores main's `node_modules` for unchanged dependencies and lockfile, including script-only edits to `package.json`. Otherwise run `npm ci` and reject lockfile changes. Signed iPhone builds always install and can seed a missing cache.
- Browser failures upload demo screenshots as `browser-failures` for three days. No retries.

## Branches predating the one-time reformat

- Merge the formatter commit's parent first (hash in `.git-blame-ignore-revs` on `origin/main` plus `^`). This brings in the formatter.
- Run `npm ci` and `npm run format`. Commit formatting alone before merging `origin/main` and resolving remaining conflicts.

## Hosting and security

- Rewrite `/<*>` to `/index.html` with 200. Use `Cache-Control: no-cache` for `sw.js`, `index.html` and `deployed-commit.txt`.
- Read `docs/security.md` before changing Cognito MFA, token lifetimes, logout/offline cleanup, key rotation, quotas or CSP. It also tracks dependency advisories.
- Amplify uses the GitHub App connection (since 2026-10-23). Public repo settings since 2026-12-05 are recorded in `.scratch/iphone-app/issues/02-make-the-repo-public.md`.

## Cost tags

- `Tags.of(backend.stack)` in `amplify/backend.ts` applies `project: command-center` to backend resources. Tag Hosting manually via Tag Editor or CloudShell. Amplify's console has no tags screen.
- For Hosting use `aws amplify tag-resource --region us-east-1 --resource-arn arn:aws:amplify:us-east-1:481556163450:apps/d2bie18ezxg8tg --tags project=command-center`.
- Activate `project` under Billing → Cost allocation tags, then group or filter in Cost Explorer.
