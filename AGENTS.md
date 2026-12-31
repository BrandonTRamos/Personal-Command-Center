# Command Center

Brandon's React PWA and Command (same code in a Capacitor iPhone shell). Single user. Reply briefly in plain language. Troubleshoot one command at a time.

**Public repo, including history, PRs and `.scratch/`.** Fictional examples only. Never request or display secrets. Never commit secrets, Apple account identifiers or signing files, the Outlook link, real financial data or files, live screenshots, or personal calendar, mail or house details. Exceptions in `docs/adr/0004-the-repo-is-public.md`. Rotate committed secrets first, then tell Brandon. History rewrites need approval.

## Find code

- From this worktree's root, before unfamiliar code (including delegated work), run `graphify query "feature or symbol" --budget 600`. For shared changes check `graphify callers NAME` or `graphify affected "NAME"`. Verify in source.
- Keep graphs local. Run `graphify update .` if missing or stale and before handing off uncommitted code. Once per clone run `uv tool install graphifyy==0.9.132` and `bash scripts/setup-graphify.sh`.
- After `npm run packages`, use `node scripts/map.ts task reminders` for feature files and tests. Pass a file path for line ranges and imports both ways, or `--find isOverdue` for definitions, uses and guide sections.
- Search broadly with `rg -l PATTERN .`, then `rg -n PATTERN path`. Unlike grep, `rg` skips plans, mockups, history, diagram data, lockfile and hidden paths. Name them explicitly (`rg PATTERN .scratch`). See `.rgignore`.
- `src/App.tsx` owns data, navigation and notification targets. `src/AppLayout.tsx` renders pages, search and sheets. Trace `src/screens/` and `src/desktop/` through shared `src/components/` to `src/lib/` rules and hooks. Check backend consumers under `amplify/functions/`.

## Reference docs

Before answers or edits read relevant sections of **each affected** `docs/reference/` file. `node scripts/ref.ts tasks` lists headings. `node scripts/ref.ts tasks:repeat testing:tasks` reads sections by heading fragment or line number with shared rules. Read the full file if scope is unclear.

- `app-shell.md` navigation, More, motion, styles, sheets, Settings, launch, updates, bundles
- `today.md` brief and questions · `calendar.md` read-only Google and Outlook · `search.md` global
- `tasks.md` waiting, due times, reorder, repeats, loading · `notes.md` research · `orders.md`
- `house.md` facts, Vendors, booking, service · `house-jobs.md` maintenance, import, schedules · `docs/house-mcp.md` fields
- `net-worth.md` Accounts, Balances, chart · `net-worth-fidelity.md` imports, links, Holdings
- `briefings.md` reader, feed, offline · `aws.md` dashboard and monitor
- `mcp.md` tools, keys, admission, questions · `notifications.md` web and Apple push, badge, notify
- `data-models.md` fields in `amplify/data/resource.ts` · `data-flow.md` lists, caches, writes, pagination, cleanup
- `iphone-app.md` client differences, bridge, tokens, Apple push, builds, TestFlight
- `deploy.md` dependencies, production, secrets, hosting, functions, costs · `testing.md` checks and tooling
- Read `docs/security.md` before changing auth, sign-out, key rotation or hosting security.

## Conventions

- Keep hooks and components thin. Put pure rules and adjacent tests in `src/lib/` or the function folder. Test times use America/New_York.
- Support 390px phones (44px minimum targets) and desktop (900px+), Light and Dark, with `src/index.css` tokens. Demo with `VITE_DEMO=1 npm run dev`.

## Working preferences

- Update affected guides in the same commit (one rule per line, ≤1,000 characters). Edit this index only for shared rules or guide additions, renames and removals (≤12,000 UTF-8 bytes). `CLAUDE.md` imports it.
- Update `docs/architecture-features.js` only for feature additions/removals or changed connections or main files. Function, table, schedule or external service changes also need `docs/architecture-parts.js` and `docs/architecture.svg`. Check highlighting and overlap in `docs/architecture.html`.
- Except for notes-only PRs add a plain-language `CHANGELOG.md` line per change under today's date, newest first (Added, Changed, Fixed, Behind the scenes). Keep this month and last. Move older months verbatim to `docs/changelog/` with a bottom link.
- Node 22.18+, npm 10. While editing use `npx vitest related --run <changed files>`. With multiple agents read `node scripts/ref.ts testing:sharing`.
- Once before finishing run `npm run check`, `npm run check:browser` and `npm run build -- --logLevel warn`. Inspect UI changes in a browser. Fix formatting with `npm run format`.

## Deploy

Branch and PR only. Never push to main. Report infrastructure changes, costs and uncertainty on PR creation. Keep required `Checks` enabled. Only for notes-only changes (all files Markdown or under `docs/`), end the merge subject with `[skip ci] [skip-cd]` and leave the body empty. Otherwise main deploys automatically.

## Agent skills

- Commit specs and tickets under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md`.
- Domain docs in `docs/agents/domain.md`, `GLOSSARY.md` and `docs/adr/`. Ideas in `docs/future-improvements.md`.

## Deployment monitoring

When you merge a change that should deploy, confirm that every expected deployment starts for the merged commit. Follow each target through all stages, including downstream jobs, rollout, and applicable live checks. If a stage fails, stalls, or never starts, inspect the logs, fix the cause within your authority, and retry safely. Follow any corrective release through the same checks. Report success only after verifying the deployed revision and all required checks for every target. If blocked, report what passed, what remains unverified, and the specific action needed to continue.
