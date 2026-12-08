# 02: Remove finished and unreferenced scripts

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 1).

**What to build:** Every script left in the repo is one somebody is told to run. Three go: the script that walked Brandon through making the repo public, whose job finished on 2026-12-05, and the two browser check scripts (Orders, and adding a task) that no note, workflow or package script mentions.

The agent instructions' paragraph about the going-public script shrinks to one sentence: that the repo went public, when, and where the final settings are recorded. The other setup scripts (Apple setup, Google sign-in, web push keys, agent keys) stay: they are needed again when a certificate, token or key is renewed.

This ticket also rewords the few code comments that name a redesign's mockup image as their reference, since ticket 01 removes those images. Comments only; no rule or markup changes.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The going-public script and the two unreferenced browser checks are gone
- [x] Before removing each, a search confirms nothing runs or mentions it apart from the agent instructions, the changelog and closed tickets; anything else found is listed in the pull request
- [x] The Net worth, House and briefing security browser checks, and every setup script, are still there
- [x] The agent instructions say in one sentence that the repo is public and where its final settings are recorded, and no longer describe the script
- [x] No code comment names a removed mockup image
- [x] The built Web app and iPhone app are identical to builds from `main`, and the backend comparison shows no difference; the pull request shows both results
- [x] The changelog has a Behind the scenes line in plain words
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
