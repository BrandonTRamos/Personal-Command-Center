# 02: New Accounts and Ignore from the review

**Spec:** `.scratch/fidelity-positions-upload/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Two more places a Fidelity account can go in the review. "New account" makes an Account for it on Save, pre-filled so that setting up several takes a minute: Fidelity's name, held at "Fidelity", and a Kind guessed from the name, with the name and Kind open to change. "Ignore" leaves that Fidelity account out of this and every later upload, and lists it at the bottom of the review.

Follow the spec's Links and The review sections. Bringing an ignored account back is issue 03.

**Blocked by:** 01

**Status:** done

- [x] An unlinked Fidelity account also offers New account and Ignore; with no Account matching its name it now starts on New account, checked
- [x] A new Account is pre-filled with Fidelity's name, held at "Fidelity" and a Kind guessed from the name: Retirement when it contains 401, 403, IRA, Roth or HSA; Cash when it contains Cash; otherwise Investments (each tested, ignoring case)
- [x] The name and Kind can be changed on the row before saving; its update rhythm is the Kind's default
- [x] The existing Account checks apply: a name already used by an open Account, or by another new row, is refused on that row and Save is held until it's fixed or the row is unchecked
- [x] Save writes the new Account, then its link, then its Balance; when the Account fails to save, no link or Balance is left behind
- [x] An unchecked New account row creates nothing
- [x] Ignore is remembered on Save by Fidelity account number, with Fidelity's name for it; no Account or Balance is written for it
- [x] On later uploads an ignored Fidelity account is left out of the rows and listed at the bottom of the review
- [x] Ignored accounts are part of the saved copy on the device and cleared at sign-out
- [x] The browser check covers a new Account with its Kind changed, a name clash, ignoring an account, and a second upload that needs no setup
- [x] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-11-26: Built in PR #68 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/68).
