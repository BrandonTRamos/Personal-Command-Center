# 02: The sign-in screen comes up blank after a deploy

**What to build:** When the sign-in screen can't load, the app looks for a newer version, switches to it and reloads by itself, once. If that doesn't fix it, or there is no connection, Brandon sees a message with a Try again button instead of a blank page. Spec: `../spec.md`, item 2.

**How it shows up today:** Open the app, let a deploy go out, don't tap Refresh, then sign out (or let the session run out). The page is empty. Reloading shows the same empty page; only force-closing and reopening the app brings the sign-in screen back. Being signed out with no connection shows the same empty page.

**Why (found by reading the code, not yet run):** The sign-in screen is loaded only when needed and is deliberately left out of the files saved for offline use. After a deploy its file has a new name, so the version still running asks for one that no longer exists. Nothing catches the failed load, so the whole page goes blank, and the update banner that could fix it only exists inside the signed-in app.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep. Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] The decision of what to do after a failed load is a small module with no browser or React imports (the load, the update check, the take-over and the reload are passed in), with tests written first
- [x] Load fails and a newer version is waiting or arrives: it is told to take over and the page reloads, with no prompt
- [x] The automatic reload happens at most once per page session; a second failure shows the message instead
- [x] A successful load clears that record, so a later deploy in the same tab recovers again
- [x] Load fails with no newer version, or offline: a plain "couldn't load the sign-in screen" message with Try again, which repeats the load
- [x] A load that succeeds behaves exactly as today
- [x] The sign-in screen is still not precached, and the in-app update banner is unchanged
- [x] Checked in a browser: a blocked request for the sign-in file shows the message, not a blank page, in light and dark themes
- [x] `CHANGELOG.md` has a Fixed line; `AGENTS.md` (Bundle, Updates) and `docs/security.md` if it describes sign-out are updated
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
