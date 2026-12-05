# 10: Stay signed in on the iPhone app

**Spec:** `.scratch/iphone-app/spec.md` ("Sign-in and local data", stories 34 to 36).

**What to build:** In the iPhone app, Brandon stays signed in for the 30 days a session lasts, whatever iOS does to the web view's storage. His sign-in is kept in the iPhone's keychain. Signing in is unchanged: one account, password, authenticator code. Nothing changes on the backend, and nothing changes in the Web app.

TinCan's ticket 15 did this, with the same sign-in library. Read its notes on staying signed in (the Podcasts repo, `docs/iphone/`) before starting: they record what the library's own code does, which the docs don't say, and each trap below comes from them. Check them against the versions installed here.

**What must hold**

- The keychain is read before anything asks for a token. A first read that fails is not taken for being signed out
- A keychain that can't be read, doesn't answer, or holds something not understood is its own state: the app opens on its saved copies, and nothing is written or deleted. It is tried again, and on return to the app
- That state is never treated as losing the session. Losing the session clears the saved tasks, brief, events and briefings from the phone. An unreadable keychain must not
- A sign-in that was in web storage, from a build before this one, is moved to the keychain once: copied, read back and compared, and only then removed from web storage
- Signing out empties the keychain first, in one write that is read back, then web storage, then tells the server. If the first step can't be confirmed, the app says so and stays signed in
- The keychain item stays on this phone: it isn't sent to iCloud or moved to a new phone, and it can be read after the phone's first unlock, so that a renewal can be saved with the phone locked
- A session still ends after 30 days, and the keychain doesn't change that
- Only the sign-in rule may reach the bridge's token part. No token, and no username, is ever logged

**Infrastructure:** none. The sign-in setup on the backend is not changed.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] The native bridge has a token part, our own Swift, and only the sign-in rule uses it
- [ ] Tests, with the sign-in library's real code over a fake keychain and a fake sign-in service: signed in across a relaunch with web storage emptied; the one-time move, with the app ending at each step; a keychain that can't be read opening the app on its saved copies with nothing cleared; then read after all; signing out at each step; signing out when the keychain can't be written
- [ ] The tests make their own tokens, which can't be taken for real ones, and check that no token or username reaches a log
- [ ] The Web app still keeps its sign-in where it does today, and its build is unchanged
- [ ] The Swift compiles in the pull request's check
- [ ] Tried on Brandon's phone and recorded under `## Comments`: updated from a build before this one without being signed out; still signed in after a force-quit and after a restart of the phone; sign out, then sign in again
- [ ] `docs/security.md` says where the sign-in is kept on the iPhone app and what signing out does; the notes under `docs/iphone/` say what was found here that TinCan's don't; `AGENTS.md` and `CHANGELOG.md` are up to date
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
