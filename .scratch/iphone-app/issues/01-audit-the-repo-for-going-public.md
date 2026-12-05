# 01: Audit the repo for going public

**Spec:** `.scratch/iphone-app/spec.md`. The decision and what it accepts are in `docs/adr/0004-the-repo-is-public.md`.

**What to build:** Brandon can decide to make the repo public knowing what that publishes. Everything that becomes readable is checked, the findings are written here for him, and the step he takes next (ticket 02) is prepared.

What becomes public is more than the files on `main`: every commit reachable from any branch or pull request, including branches since deleted; every committed image; commit messages; and, on GitHub itself, each pull request's title, description, comments and reviews, plus any issues, releases and workflow logs.

A pattern search on 2026-12-05 found no keys, tokens or calendar link in the commits. It did not look at images, commit messages or anything on GitHub. Don't rely on it: run a proper secret scanner over all of it, then look by eye at what a scanner can't read.

Nothing is rewritten or deleted in this ticket unless a real secret is found. If one is: stop, tell Brandon, and say only what kind of secret it is. It is rotated first, whatever happens next. Then the history is rewritten to remove it, with Brandon's go-ahead, since that changes every commit after it. Never write a secret's value here, and don't write where it is until it has been rotated and removed: this file becomes public too.

The ticket also writes the script that walks Brandon through the settings in ticket 02, in the form of TinCan's setup script: it says what it is about to change, changes it, reads it back, and can be run again safely. It is tried here with stand-ins only. It changes nothing on GitHub or in Amplify until Brandon runs it.

**Infrastructure:** none. Nothing is created or changed in AWS or on GitHub.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] A named secret scanner, with its version, has been run over every commit reachable from any branch or pull request, and its result is recorded under `## Comments`
- [x] Every image ever committed has been looked at, and each group is described in a line (what it shows, demo data or real)
- [x] Every commit message has been read for names, addresses, account details and secrets
- [x] Every pull request's title, description, comments and reviews have been read for the same, and so have any issues, releases and workflow logs
- [x] The files on `main` have been read for real personal data standing in as an example: demo data, fixtures, the house upkeep list, seed files, the docs
- [x] The findings list, by kind and with no values, what will be public that ADR 0004 already accepts, and anything it doesn't cover, each with a recommendation: accept, remove from now on, or remove from the history
- [x] If a real secret was found: Brandon was told before anything else, it was rotated, and the history was rewritten with his go-ahead. If none was found, the findings say so plainly
- [x] `AGENTS.md` has the rule for what is never committed, taken from ADR 0004, and says that the repo is about to be public
- [x] A walk-through script for ticket 02's settings exists and has been tried with stand-ins: each step says what it will change, changes it, and checks it afterwards; a second run changes nothing that is already right
- [x] The findings end with a one-line answer to "is it safe to make public?" and the reasons
- [x] The pull request changes only notes, the script and `AGENTS.md`

## Comments

### 2026-12-05: the audit

Findings are by kind only. This file becomes public too, so it names no value.

**What was checked**

- **Secret scanners.** A fresh mirror clone of the GitHub repo (`git clone --mirror`), which holds every branch and every pull request's head (`refs/pull/*`): 3 branches and 75 pull requests, 347 commits (224 ordinary, 123 merges).
  - **gitleaks 8.21.2** (release binary, checksum checked), default rules, `git log --all -m`, so merges' own changes were read too: 347 commits scanned, **no leaks found**. Also run over the files on `main` and over the text of every pull request (below): no leaks.
  - **TruffleHog 3.82.13** (release binary, checksum checked), `--no-verification` so nothing was sent to any outside service: **1 unverified hit, a false positive**. Its Box token rule matched a Gmail message id in a link test, which gives access to nothing.
  - Deleted branches: every commit GitHub's push events name (116, the last 90 days) is reachable from a branch or pull request, so the mirror covered them.
- **Patterns the scanners might miss**, over every change and every commit message: AWS keys, Google client secrets, refresh tokens and API keys, private key blocks, Outlook and other `.ics` calendar links, GitHub and Slack tokens, JWTs, agent keys (`ccm_` format), Cognito pool IDs, AppSync keys, emails, phone numbers, street addresses, social security numbers, Fidelity-style account numbers and 12-digit numbers. Nothing beyond what's listed below. `amplify_outputs.json`, a `.env` file, a signing or key file and a real Fidelity file were never committed.
- **Images.** All 10 versions of the 9 raster images ever committed were opened, and all 66 SVGs checked for text and embedded images (none embed one). No screenshot of the live app was ever committed.
  - App icons in `public/` (two designs over time, the orange spark and the green radar): artwork, no data.
  - Favicon option sheets, `docs/favicon-options/**/*.png` (4): icon candidates beside mock browser tabs reading "Command Center": artwork, no data.
  - Favicon option SVGs (62) and `public/favicon.svg`: shapes only.
  - `docs/architecture.svg`: service names and arrows; no IDs, addresses or personal data.
- **Commit messages:** all 347 read.
- **GitHub:** all 75 pull requests' titles and descriptions read. There are no pull request comments, reviews or review comments, and no issues, releases, tags, deployments, environments, discussions, milestones, commit comments, Actions workflows or workflow runs; the wiki is off. Projects couldn't be listed (the `gh` token lacks `read:project`); they belong to the account, not the repo, and keep their own visibility.
- **Files on `main`:** the demo data (`src/data/mock*.ts`), the made-up Fidelity file, the house upkeep list and its source file, tests, `docs/`, `.scratch/`, `CHANGELOG.md`, `AGENTS.md`, `.claude/settings.json` and `.gitignore`.

**Secrets: none found.** No key, token, password, calendar link or signing file is in any commit, commit message or anything on GitHub. Nothing needs rotating, and the history needs no rewrite for secrets.

**Public, and already accepted by ADR 0004** (no action):

- The AWS account number, in `AGENTS.md`, docs and history.
- The production Amplify app's ID and address.
- The agents' MCP address, in `docs/connect-grokbot.md` and history.
- Brandon's name and personal email, in every commit's author line, and the email again in calendar-sync's settings (it is his Personal calendar's ID).
- The house upkeep list (`src/data/maintenance.json` and its source file), including a note naming the town, and the link to the Google Sheet it came from. Recommendation: accept, and check the sheet's sharing isn't "Anyone with the link": a public link would open it.
- Also public by design, not in the ADR but giving no access: the web push public key.

**Not covered by ADR 0004, each with a recommendation:**

1. **Real calendar event titles.** `src/lib/mergeEvents.test.ts` uses titles copied from real calendars: two coworkers' first names on out-of-office events, a family event naming a local gymnastics school and its town, a first name on a soccer game, and a work event pair (also in the demo data, `src/data/mock.ts`). Two of them are also in PR #62's description and its commit message. Recommendation: **remove from now on** (made-up titles, in the next code pull request: ticket 01's own commit was kept to notes, the script and `AGENTS.md`); Brandon edits PR #62's description on GitHub before the flip, which changes no commit; **accept** them in the history, where a rewrite of every later commit is out of proportion to first names and a town.
2. **The shared family Google Calendar's ID**, in calendar-sync's `CALENDAR_MAP` (`amplify/functions/calendar-sync/resource.ts`) and history. It gives no access unless that calendar is public. Recommendation: **accept**; Brandon checks in Google Calendar that "Make available to public" is off for it.
3. **Money figures that may be real.** The Fidelity spec quotes three amounts as examples of how the file writes money, under "Facts from Brandon's file"; the same three are in the made-up file (one as a cash balance) and in tests and code comments. If they came from his real file, one is a real Balance, which ADR 0004 says is never committed. No account number or name goes with them. Recommendation: **Brandon says whether they are real.** If they are, replace them from now on in the next code pull request, and accept them in the history (a rewrite only if he wants it).
4. **His finances described in general terms** in the Net worth and Fidelity specs and PR #71: most of his money is at Fidelity, his Fidelity file has nine accounts (a 401(k) and an employer retiree health account among them), 15 accounts in all, a house, a mortgage and loans. No amounts or numbers. Recommendation: **accept**.
5. **Links to Claude Code sessions** in 43 commit messages. They open only for Brandon's signed-in account. Recommendation: **accept**.
6. **Other projects' names** (cost tags) in PR #25 and the AWS demo data. Recommendation: **accept**.
7. **`.gitignore` doesn't cover** `.env` files, signing files (`.p12`, `.p8`, `.cer`, `.key`, `.mobileprovision`) or Fidelity downloads (`Portfolio_Positions*.csv`). Recommendation: **add them from now on** as a safety net (ticket 04 adds the signing ones anyway).

The rule for what is never committed is now in `AGENTS.md` (Working preferences).

**The walk-through script:** `scripts/go-public.sh`, for ticket 02. Stages: check `gh` and AWS access; the audit read; workflow token read-only; approval for outsiders' pull request workflows, and no workflow on `main` using `pull_request_target` or `workflow_run`; a ruleset so `main` changes only through a pull request (no approvals needed, no force push or deletion, no bypass); Issues, wiki and discussions off unless kept; Amplify pull request previews off on every branch; everything read back; Brandon makes the repo public in the browser while the script waits; then secret scanning and push protection on, the settings GitHub refused while private set, and the open secret scanning alerts counted. It ends with each setting's value, for ticket 02's comments. GitHub may refuse the approval setting and the ruleset while the repo is private (rulesets on a private repo need GitHub Pro); the script then sets them straight after the flip. Nothing can reach them in between: there are no workflows, and Amplify builds no pull request.

Tried with stand-ins only: stub `gh`, `aws` and `xdg-open` first on `PATH`, keeping a fake repo and Amplify app in a file outside the repo and logging every call; the real GitHub and AWS were never called. Run 1 started from a private repo with every setting wrong (and GitHub refusing the approval setting and the ruleset while private): it changed the workflow token, turned Issues off and Amplify's previews off, read each back, waited for the (stand-in) flip, then turned on secret scanning and push protection and set the two put-off settings, reading each back. Run 2 on the result made no write at all ("already right" for every setting) and left the stand-in state byte for byte as it was. Not run for real.

**Safe to make public?** Yes. Brandon answered item 3 on 2026-12-05 (treated as real and replaced from now on; see ticket 02's comments) and PR #62's description has been edited: no secret or anything that gives access is in the history or on GitHub, and everything else is either accepted by ADR 0004 or personal detail of low harm.

### 2026-12-05: review follow-up

- **Deleted branches.** The audit covered them through GitHub's push events only, which reach back 90 days, so a branch deleted earlier without a pull request would have been missed. That gap turned out to be empty: the repo was created on 2026-10-20, inside that window, and GitHub's repository activity log (`gh api repos/<repo>/activity`), which starts with the repo's creation, lists 396 events, 77 of them branch deletions. Every commit it names (282: each push's before and after, each deleted branch's last commit, each force push's old commit) is reachable from a branch or pull request (checked against a fresh mirror clone), so a mirror clone like the audit's holds every one of them, and no deleted branch left anything behind it. Nothing more to scan.
- **"The pull request changes only notes, the script and `AGENTS.md`."** That holds for ticket 01's own commit. PR #76 also carries ticket 03 (the notify function's sending, with its tests and the changelog line), because it is the spec's integration branch. Finding 1 now gives that as the reason the made-up titles wait for the next code pull request.
- **The script, after review.** Every read sends its error to the message `stop` shows; a failed read is reported as "couldn't read", never as a setting that changed or an Amplify app with no branches; only a 404 for `.github/workflows` means "no workflows", and any other failure stops the script; a workflow is decoded before it is searched, so the check can't be fooled by a broken pipe; a failed visibility read stops the script instead of counting as private; and it stops at once on a bash older than 4.4 (macOS ships 3.2), saying so. Tried again with stand-ins only (stub `gh`, `aws` and `xdg-open` first on `PATH`, a fake repo and Amplify app in a file outside the repo): a first run from a private repo with every setting wrong set them all and read each back; a second run on the result made no write and left the stand-in state as it was; and it stopped with a "couldn't read" message, without the all-clear, when reading main's workflows failed with a 500, when the workflow token or Amplify's branches couldn't be read in stage 8, when Amplify's branches couldn't be read in stage 7, and when the visibility couldn't be read while deciding whether to put a setting off. A stand-in workflow using `pull_request_target` was caught. Not run for real.

2026-12-05: done in PR #76 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/76).
