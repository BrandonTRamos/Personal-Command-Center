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
