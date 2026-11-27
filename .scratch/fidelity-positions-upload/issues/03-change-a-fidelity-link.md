# 03: Change a Fidelity link

**Spec:** `.scratch/fidelity-positions-upload/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** A way to undo the choices made in the review. A linked Account's sheet shows its link with the number masked ("Fidelity ••1234") and a Remove link button; once removed, the next upload asks where that Fidelity account goes again. In the review, each ignored Fidelity account at the bottom has "Stop ignoring", which puts it back among the rows to be placed.

Follow the spec's Links section.

**Blocked by:** 02

**Status:** done

- [x] A linked Account's sheet shows "Fidelity ••" and the number's last four characters, with Fidelity's name for the account; an unlinked Account shows nothing
- [x] Remove link asks first, then removes only the link: the Account, its Balances and its "Fidelity file" labels are unchanged
- [x] After a link is removed, the next upload treats that Fidelity account as unlinked, and the Account is offered as a place for it again
- [x] A Closed Account's sheet shows its link and can remove it
- [x] "Stop ignoring" on an ignored Fidelity account moves it into the review's rows at once, unlinked, without closing the review
- [x] Both changes show at once and are undone with the red message if saving fails
- [x] The full account number is never shown
- [x] The browser check covers removing a link and bringing back an ignored account
- [x] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-11-26: Built in PR #68 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/68).
