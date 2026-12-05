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

**Status:** ready-for-human

- [ ] Brandon has read ticket 01's findings, and anything it recommended removing has been dealt with or accepted, with the choice recorded here
- [ ] Every setting above that can be set while private was set, and read back, before the repo was made public
- [ ] Brandon made the repo public
- [ ] Secret scanning and push protection were turned on straight afterwards, and their first scan raised nothing, or what it raised was dealt with
- [ ] The Amplify connection still deploys: the next ordinary merge to `main` deployed as usual
- [ ] `AGENTS.md` says that the repo is public
- [ ] The date, and each setting's final value, are recorded under `## Comments`

## Comments

### 2026-12-05: Brandon's decisions on ticket 01's findings 1 to 3

- **Item 3, money figures that may be real.** Brandon doesn't know whether the three amounts came from his real file, so they are treated as real. Replaced from now on with made-up amounts of the same shape in the Fidelity spec, the made-up file, the tests and code comments (PR #76). The history is accepted as it is: no rewrite.
- **Item 1, real calendar event titles.** Replaced in the tree with made-up titles that keep each test's meaning (the merge tests, the demo data, a code comment and a changelog line; PR #76). PR #62's description was edited on GitHub. GitHub keeps a description's edit history, so Brandon can delete the old revision from it in the browser before the flip. The commit messages that carry them are accepted in the history.
- **Item 2, the shared family calendar's ID, and the house upkeep sheet.** Brandon says both are private. No code change. Brandon checked the sheet on 2026-12-05: its General access is Restricted. Still to check before the flip: "Make available to public" is off for the family calendar in Google Calendar.

- **Item 7, `.gitignore`.** Added from now on: `.env` files, signing files and Fidelity downloads (PR #76).

The first box stays unticked: the two checks above, deleting PR #62's old description revision, and Brandon's choice on items 4 to 6 (recommended: accept) are still open.
