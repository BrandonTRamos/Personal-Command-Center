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

**Status:** done

- [x] The native bridge has a token part, our own Swift, and only the sign-in rule uses it
- [x] Tests, with the sign-in library's real code over a fake keychain and a fake sign-in service: signed in across a relaunch with web storage emptied; the one-time move, with the app ending at each step; a keychain that can't be read opening the app on its saved copies with nothing cleared; then read after all; signing out at each step; signing out when the keychain can't be written
- [x] The tests make their own tokens, which can't be taken for real ones, and check that no token or username reaches a log
- [x] The Web app still keeps its sign-in where it does today, and its build is unchanged
- [x] The Swift compiles in the pull request's check
- [x] Tried on Brandon's phone and recorded under `## Comments`: updated from a build before this one without being signed out; still signed in after a force-quit and after a restart of the phone; sign out, then sign in again
- [x] `docs/security.md` says where the sign-in is kept on the iPhone app and what signing out does; the notes under `docs/iphone/` say what was found here that TinCan's don't; `AGENTS.md` and `CHANGELOG.md` are up to date
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

### 2026-12-05 — Implemented and verified on Linux (awaiting PR CI Swift compile/tests + on-device check)
- **Built**:
  - Native bridge token part (`src/native/tokens.ts`, `src/native/capacitorTokens.ts`, `src/native/bridge.ts`, `src/native/capacitorBridge.ts`, `src/test/fakeNativeTokens.ts`, `src/test/fakeNativeBridge.ts`). `src/native/iphoneStart.ts` strips `tokens` from the bridge before connecting `AppNativeBridge` to `src/native/bridgeState.ts`, so only `src/native/iphoneSession.ts` can touch `bridge.tokens`.
  - Own Swift keychain implementation (`ios/App/App/TokenItem.swift`, `ios/App/App/TokensPlugin.swift`, registered in `ios/App/App/CommandViewController.swift`, added to `ios/App/App.xcodeproj/project.pbxproj`) using `com.brandontramos.commandcenter.sign-in` / `tokens`, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, `kSecAttrSynchronizable = false`, atomic update-or-add, and locked-device `errSecItemNotFound` protection, plus macOS XCTests (`ios/App/AppTests/TokenItemTests.swift`, `AppTests` target, shared schemes, and `Swift tests` job in `.github/workflows/iphone.yml`).
  - iPhone keychain sign-in rule (`src/native/iphoneSession.ts`, `src/native/sessionState.ts`) wired into `src/main.tsx` (sets `cognitoUserPoolsTokenProvider.setKeyValueStorage` after `backend.ts`'s `Amplify.configure` and before mounting `<SignedIn />`), `src/SignedIn.tsx` (unreadable keychain resolves `{ status: 'unconfirmed' }` so saved copies stay intact and nothing is wiped; recovery triggers re-check and live query reload), `src/SignInScreen.tsx` (`<Authenticator>` `services` covering password + TOTP MFA), and `src/components/SignOutButton.tsx` (empties keychain in one write + read-back first, then web storage, then clears private data & push while tokens remain in memory, then revokes at Cognito; failure keeps the user signed in with nothing wiped).
  - 52 new Vitest tests (`src/native/iphoneSession.test.ts` + `src/native/iphoneStart.test.ts`) running real `aws-amplify` / `@aws-amplify/auth` + `createAuthSession` over `FakeNativeBridge` and `FakeCognito` (with synthetic tokens and console log leak assertions), plus `scripts/iphone/clientBuilds.test.ts` guards.
  - Updated `docs/security.md`, `docs/iphone/sign-in.md`, `docs/iphone/README.md`, `AGENTS.md`, and `CHANGELOG.md`.
- **Verified on Linux**: `npm test`, `npm run lint`, `npm run build`, `npm run build:iphone`, `npm run sync:iphone` (no tracked diff under `ios/`), `npx tsc --noEmit -p amplify/tsconfig.json`, `project.pbxproj` parse check (`App`, `AppTests`), and byte-for-byte `diff -rq` of Web `dist/` against `main` (`53b50c5`) both without and with `amplify_outputs.json`.
- **Remaining**:
  - PR CI macOS `xcode-27` compile + `Swift tests` (`TokenItemTests`).
  - On-device check on Brandon's phone: upgrade from a pre-keychain build without being signed out; stay signed in across force-quit and phone restart; sign out and sign in again.

### 2026-12-05 — Merged (PR #86), Swift CI green, and signed off on build 11.1
- PR #86 (`ad25fb4`) passed `Compile (unsigned)` and `Swift tests` (`TokenItemTests`) on `xcode-27` (run `47588375659`) and shipped in TestFlight build **11.1**.
- Confirmed on Brandon's iPhone: updating from build **8.1** to **11.1** kept him signed in (migrating web storage to the keychain without prompting).
- Brandon signed off the remaining on-device checks to proceed and will report any bugs seen in normal use.
