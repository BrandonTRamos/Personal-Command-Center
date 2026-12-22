# Command Center

Personal PWA for Brandon (single user): a daily brief, a calendar view (Google Calendar plus his work Outlook calendar), tasks, notes, orders on their way, a Net worth page (Accounts and their Balances), and an AWS page (EC2 instances, with start/stop/reboot for tagged ones, Amplify apps and their deploys, and costs). Two clients share one codebase: the Web app (the PWA) and the iPhone app (Command, the same web code in a native shell, delivered through TestFlight; see `docs/reference/iphone-app.md`).

## Graphify

Work from this worktree's root. Before exploring unfamiliar code, run `graphify query "feature or symbol" --budget 600`. Apply this to delegated investigations too. For shared changes, check `graphify callers NAME` or `graphify affected "NAME"`. Verify against source and use direct search if results are incomplete or unavailable.

Search with `rg PATTERN .`: it skips specs, mockups, the lockfile (`.rgignore`) and hidden folders; `grep` and `git grep` don't. To include one, name it: `rg PATTERN .scratch`.

Run `graphify update .` if the graph is missing or stale and before handing off uncommitted code. Keep graphs local. Once per clone, run `uv tool install graphifyy==0.9.132` and `bash scripts/setup-graphify.sh` to index this checkout and refresh on checkout, commit, merge and rewrite across linked worktrees.

## Stack
Diagrams: `docs/architecture.svg` (static) and `docs/architecture.html` (interactive: pick a feature to see which parts it uses, or a part to see its features; open it in a browser).
- Vite + React + TypeScript, with `vite-plugin-pwa` for the service worker and manifest
- AWS Amplify Gen 2 for hosting and backend (`/amplify`): `defineData` (AppSync + DynamoDB; models in `amplify/data/resource.ts`) and one Lambda function per folder under `amplify/functions/`
- Auth: Cognito via `defineAuth`, single user, required TOTP MFA (Authenticator handles enrollment). Access and ID tokens last 24 hours (set on the user pool client in `amplify/backend.ts`; trade-off in `docs/security.md`)
- iPhone app: Capacitor 8 shell around the same web code (`ios/`, `src/native/`)
- `src/App.tsx` owns the data, navigation and notification targets; `src/AppLayout.tsx` renders the shared pages, search and sheets; the desktop layout (900px and wider) is `src/desktop/`. Screens are in `src/screens/`, and rules in `src/lib/`, which the functions share

## Reference docs
Each area's detail is in its own file in `docs/reference/`: what it does, its rules, the files and functions that hold them, and the gotchas. Read an area's file before changing it or answering a question about it, and every area's file when a change spans several.

| The work touches | Read |
| --- | --- |
| The tab bar, desktop rail, More hub, page motion, visual tokens, sheets, the Settings sheet, the launch screen, update banners, what loads lazily | `app-shell.md` |
| Today, Your brief, agents' questions in the brief | `today.md` |
| Global search | `search.md` |
| Calendar screens, merged events, Google and Outlook sync | `calendar.md` |
| Tasks screens, waiting on, due times, reordering, repeating tasks (`task-repeat`), which tasks load | `tasks.md` |
| Notes, research and follow-up questions | `notes.md` |
| Orders | `orders.md` |
| Net worth: Accounts, Balances, the chart | `net-worth.md` |
| Net worth: Import from Fidelity, links and Holdings | `net-worth-fidelity.md` |
| Briefings: screens, the sandboxed reader, keeping the list current, offline | `briefings.md` |
| The AWS page and `aws-monitor` | `aws.md` |
| House: Home facts, Vendors, booking, Service details (agent tool fields: `docs/house-mcp.md`) | `house.md` |
| House: maintenance Jobs, agenda, import, scheduling and recurrence | `house-jobs.md` |
| The MCP endpoint: tools, agent keys, admission, questions | `mcp.md` |
| Push notifications (web and Apple), the icon badge, the `notify` function | `notifications.md` |
| A model's fields | `data-models.md` |
| A new live list, saved copy or write path; list page size; the `cleanup` function | `data-flow.md` |
| The iPhone app: the native bridge, Apple push, sign-in tokens, any code that differs between the Web and iPhone builds, iPhone builds and TestFlight (more in `docs/iphone/README.md`) | `iphone-app.md` |
| Secrets, a new function, functions' Node.js version, production outputs, hosting, cost tags | `deploy.md` |
| Which tests and browser checks exist and how to run them | `testing.md` |

Elsewhere: security boundaries (MFA, sign-out cleanup, key rotation, the hosting CSP) in `docs/security.md`, read before changing them; terms in `GLOSSARY.md`; decisions in `docs/adr/`; ideas not built yet in `docs/future-improvements.md` (the calendar is read-only: no creating or editing Google events).

## Conventions
- Rules live in pure modules with their tests beside them (`src/lib/`, each function's folder); hooks and components stay thin, since only pure modules are tested (hooks import `backend.ts`, which needs Vite's `import.meta.glob`).
- Tests run in America/New_York (set in `vitest.config.ts`); write times for that zone.
- Every screen works on the phone (390px wide, touch targets at least 44px) and on desktop, in Light and Dark, using the tokens in `src/index.css`.
- Demo mode (`VITE_DEMO=1 npm run dev`) runs the app on made-up data with no backend.

## Deploy
- Production: Amplify app `d2bie18ezxg8tg`, branch `main`, region `us-east-1`, https://main.d2bie18ezxg8tg.amplifyapp.com. Every push to `main` runs `amplify.yml`: `npm ci`, `npm test`, `ampx pipeline-deploy` (backend), then `npm run build` (app), then writes `dist/deployed-commit.txt` (`<commit> <sha256 of index.html>`, read by the iPhone release's wait). A failing test stops the deploy.
- Notes-only PRs skip the build. When a PR changes nothing but `*.md` files and files under `docs/`, merge it with a merge commit message that ends with `[skip-cd]`: Amplify starts no build for a commit whose message ends with that text (built in, no setting). From a terminal: `gh pr merge <n> --merge --subject "Merge pull request #<n> from <owner>/<branch> [skip-cd]" --body ""`; on GitHub, add it to the end of the message in the merge box. Amplify reads only the merge commit's message, so the tag in a PR title or in the branch's commits does nothing. Never use it when anything else changed (`src/`, `amplify/`, `public/`, `scripts/`, `index.html`, `package*.json`, `amplify.yml`, `customHttp.yml`, config files): that change would sit undeployed until the next build.
- Check a build: `aws amplify list-jobs --app-id d2bie18ezxg8tg --branch-name main --region us-east-1 --max-items 3`. A deploy takes about 5–20 minutes (longer when tables change). App changes reach devices only after the user taps Refresh on the update banner.
- Dependencies: Amplify builds with Node 22 / npm 10, and an npm 11 lockfile breaks its `npm ci`. Add packages with `npx -y npm@10 install <pkg> --package-lock-only`, then `npx -y npm@10 ci`, and check with `npx -y npm@10 ci --dry-run`. Make sure the lockfile diff only adds entries.
- The rest (secrets, the new function checklist, functions' runtimes, production outputs, hosting, cost tags): `docs/reference/deploy.md`.

## Working preferences
- Keep the reference docs up to date: when a change adds, removes or alters a feature, model, function, tool, setting or workflow, update the matching file in `docs/reference/` in the same commit (and `docs/architecture.svg` if services change). Future sessions rely on them being accurate. `AGENTS.md` is the index every session loads: it changes only when a rule every session needs changes, or a reference doc is added, renamed or removed. A new feature's detail goes in its reference doc, never here. `CLAUDE.md` only imports `AGENTS.md`, so edit `AGENTS.md`, not that one.
- Keep `docs/architecture.html` up to date in the same commit: a new or changed feature gets an entry (or edit) in its `FEATURES` list, with the connections it uses, how it works and its main files; a new, renamed or removed function, table, schedule or outside service changes `COMPONENTS` and `EDGES` (and `docs/architecture.svg`). Then open the page and check that the feature lights up the right path and nothing overlaps.
- Keep `CHANGELOG.md` up to date: each PR adds a line for each feature, change, fix or behind-the-scenes improvement it ships, under today's date (newest first; add the date heading if it isn't there yet) and the right section (Added, Changed, Fixed, Behind the scenes). Write it in plain language for Brandon, not code terms. Notes-only PRs (docs, AGENTS.md) don't need an entry, and are merged with `[skip-cd]` so they don't start a build (see Deploy).
- Keep answers short and direct
- Whenever opening a PR that includes infrastructure changes, tell Brandon what infrastructure is being added or changed and its cost implications; identify estimates and any uncertainty.
- When troubleshooting, one command at a time
- Explain in plain language; Brandon often reads from his phone
- Make changes on branches and submit PRs; do not push directly to `main`.
- Never ask for or display secrets: refresh tokens, VAPID private key, GitHub tokens, agent keys
- **This repo is public** (since 2026-12-05; `docs/adr/0004-the-repo-is-public.md`; ticket 02 of `.scratch/iphone-app/`), its whole history included. Write every commit, commit message, PR, `.scratch/` note, doc and changelog line as if anyone can read it. Never commit: secrets of any kind (keys, tokens, passwords, refresh tokens, agent keys); anything that identifies the Apple account (team ID, Apple ID, issuer or key IDs); a signing file (`.p12`, `.p8`, `.cer`, `.key`, `.mobileprovision`); the Outlook calendar link; a real Fidelity file or account number; a real Balance or other real dollar figure from Brandon's finances; screenshots of the live app; real names, event titles or other personal details from his calendars, mail or house. Demo data and made-up files (`src/data/mock*.ts`, `src/lib/fixtures/`) stay the only examples. Already public by decision, and fine to keep: the AWS account number, the production Amplify app's ID and address, the MCP address, Brandon's name and email in commits, the house upkeep list and the link to the sheet it came from. If a secret is ever committed or pushed, rotate it first, then tell Brandon; a history rewrite needs his go-ahead.
- Keep `AGENTS.md` within 12 KB (12,000 UTF-8 bytes) and each line in `docs/reference/` within 1,000 characters. Move feature details into the matching reference doc and write one rule per line.
- Before saying a change is done: `npm run format:check` (fix with `npm run format`), `npx tsx scripts/check-docs.ts`, `npm test`, `npm run lint`, `npm run build`, `npx tsc --noEmit -p amplify/tsconfig.json` (the deploy type-checks the backend, tests included, and stops on any error; needs the env files, see `docs/reference/deploy.md`), and look at UI changes in a browser (demo mode works without a backend). The `Checks` job (`.github/workflows/ci.yml`) checks formatting and documentation limits and runs the same correctness, suspicious and performance checks as local lint (warnings fail both), the tests, both type checks and the functions' runtimes check on every pull request, and `main`'s ruleset requires it to pass before a merge

## Agent skills

Configuration for the Matt Pocock engineering skills (`to-spec`, `to-tickets`, `triage`, `wayfinder`, `domain-modeling` and the rest).

### Issue tracker

Issues and specs are markdown files under `.scratch/<feature>/`, committed to git. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), written on each issue file's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
