# 01: Audit the repo for going public

**Spec:** `.scratch/iphone-app/spec.md`. The decision and what it accepts are in `docs/adr/0004-the-repo-is-public.md`.

**What to build:** Brandon can decide to make the repo public knowing what that publishes. Everything that becomes readable is checked, the findings are written here for him, and the step he takes next (ticket 02) is prepared.

What becomes public is more than the files on `main`: every commit reachable from any branch or pull request, including branches since deleted; every committed image; commit messages; and, on GitHub itself, each pull request's title, description, comments and reviews, plus any issues, releases and workflow logs.

A pattern search on 2026-12-05 found no keys, tokens or calendar link in the commits. It did not look at images, commit messages or anything on GitHub. Don't rely on it: run a proper secret scanner over all of it, then look by eye at what a scanner can't read.

Nothing is rewritten or deleted in this ticket unless a real secret is found. If one is: stop, tell Brandon, and say only what kind of secret it is. It is rotated first, whatever happens next. Then the history is rewritten to remove it, with Brandon's go-ahead, since that changes every commit after it. Never write a secret's value here, and don't write where it is until it has been rotated and removed: this file becomes public too.

The ticket also writes the script that walks Brandon through the settings in ticket 02, in the form of TinCan's setup script: it says what it is about to change, changes it, reads it back, and can be run again safely. It is tried here with stand-ins only. It changes nothing on GitHub or in Amplify until Brandon runs it.

**Infrastructure:** none. Nothing is created or changed in AWS or on GitHub.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A named secret scanner, with its version, has been run over every commit reachable from any branch or pull request, and its result is recorded under `## Comments`
- [ ] Every image ever committed has been looked at, and each group is described in a line (what it shows, demo data or real)
- [ ] Every commit message has been read for names, addresses, account details and secrets
- [ ] Every pull request's title, description, comments and reviews have been read for the same, and so have any issues, releases and workflow logs
- [ ] The files on `main` have been read for real personal data standing in as an example: demo data, fixtures, the house upkeep list, seed files, the docs
- [ ] The findings list, by kind and with no values, what will be public that ADR 0004 already accepts, and anything it doesn't cover, each with a recommendation: accept, remove from now on, or remove from the history
- [ ] If a real secret was found: Brandon was told before anything else, it was rotated, and the history was rewritten with his go-ahead. If none was found, the findings say so plainly
- [ ] `AGENTS.md` has the rule for what is never committed, taken from ADR 0004, and says that the repo is about to be public
- [ ] A walk-through script for ticket 02's settings exists and has been tried with stand-ins: each step says what it will change, changes it, and checks it afterwards; a second run changes nothing that is already right
- [ ] The findings end with a one-line answer to "is it safe to make public?" and the reasons
- [ ] The pull request changes only notes, the script and `AGENTS.md`

## Comments
