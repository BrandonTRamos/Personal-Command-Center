# 02: Make the repo public

**Spec:** `.scratch/iphone-app/spec.md`. The decision is in `docs/adr/0004-the-repo-is-public.md`.

**What to build:** The repo is public, with its settings tightened first, so that the iPhone app's cloud builds are free and being public gives nobody a way in.

This is Brandon's step. It can't be undone: anything public may have been copied. He reads ticket 01's findings, runs its walk-through script, and makes the repo public himself.

What the script sets, and checks afterwards:

- Workflows from outsiders' pull requests need approval before they run, and get no secrets
- A workflow's default access to the repo is read-only
- `main` changes only through a pull request
- Amplify makes no builds for pull requests
- Secret scanning and push protection are on (they can only be turned on once the repo is public, so this comes straight after the flip)
- Issues, the wiki and discussions are off unless Brandon wants to keep one

An agent may sit with him, read each result back, and record the outcome here. It doesn't make the repo public for him.

**Infrastructure:** none in AWS. The repo's visibility and its GitHub settings change. Cost: none.

**Blocked by:** 01

**Status:** done

- [x] Brandon has read ticket 01's findings, and anything it recommended removing has been dealt with or accepted, with the choice recorded here
- [x] Every setting above that can be set while private was set, and read back, before the repo was made public
- [x] Brandon made the repo public
- [x] Secret scanning and push protection were turned on straight afterwards, and their first scan raised nothing, or what it raised was dealt with
- [x] The Amplify connection still deploys: the next ordinary merge to `main` deployed as usual
- [x] `AGENTS.md` says that the repo is public
- [x] The date, and each setting's final value, are recorded under `## Comments`

## Comments

### 2026-12-05: Brandon's decisions on ticket 01's findings

- **Item 3, money figures that may be real.** Brandon doesn't know whether the three amounts came from his real file, so they are treated as real. Replaced from now on with made-up amounts of the same shape in the Fidelity spec, the made-up file, the tests and code comments (PR #76). The history is accepted as it is: no rewrite.
- **Item 1, real calendar event titles.** Replaced in the tree with made-up titles that keep each test's meaning (the merge tests, the demo data, a code comment and a changelog line; PR #76). PR #62's description was edited on GitHub. GitHub keeps a description's edit history, Brandon deleted the old revision from it on 2026-12-05. The commit messages that carry them are accepted in the history.
- **Item 2, the shared family calendar's ID, and the house upkeep sheet.** Brandon says both are private. No code change. Brandon checked both on 2026-12-05: the sheet's General access is Restricted, and "Make available to public" is off for the family calendar.

- **Item 7, `.gitignore`.** Added from now on: `.env` files, signing files and Fidelity downloads (PR #76).

- **Items 4 to 6** (his finances described in general terms, Claude Code session links in commit messages, other projects' names in cost tags). Accepted as recommended.

Every finding is now dealt with or accepted, so the first box is ticked.

### 2026-12-05: The repo is public

Brandon ran `scripts/go-public.sh`, which set each setting while the repo was private, read it back, waited while he made the repo public in the browser, then turned on secret scanning. Read back afterwards from GitHub and Amplify:

- Visibility: public
- Workflows from outside contributors' pull requests: need approval for all external contributors (`all_external_contributors`); GitHub gives workflows from forks no secrets
- Workflow token default: read-only; workflows can't approve pull requests
- Ruleset "main only through pull requests": active on `main`, no bypass; changes only through a pull request (0 approvals required, since he's the only maintainer), no force pushes, no deletion
- Amplify: pull request previews off on `main`, no automatic branch builds
- Secret scanning: on. Push protection: on. First scan: no open alerts
- Issues: kept on. Wiki and discussions: off

PR #76 merged before the flip and deployed (build 137, succeeded). The fifth box waits for the next ordinary merge to `main` after the flip to deploy as usual.

### 2026-12-05: Amplify still deploys

PR #78 was the first ordinary merge to `main` after the flip. Amplify deployed it as usual (build 138, succeeded). Every box is ticked; done in the PR that fixes the setup script (`t3/setup-open-url-no-wait`).
