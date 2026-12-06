# 11: The iPhone app says when a newer version is ready

**Spec:** `.scratch/iphone-app/spec.md` ("The build banner", stories 37 and 38).

**What to build:** When a newer version of Command Center has been deployed than the one the iPhone app is running, a banner says so: "A newer version is ready · Open TestFlight". Tapping it opens TestFlight, where Brandon updates. It sits where the Web app's Refresh banner sits, which the iPhone app doesn't have.

**How it knows.** The iPhone build records the commit it was built from. Each deploy publishes a small file on the live site naming the commit it deployed (ticket 04 added it). The app compares the two when it opens, when it returns from the background, and every 30 minutes while open, as the Refresh banner checks today.

- The same commit: no banner
- A different one: the banner
- The check fails (offline, the file missing or not understood): no banner, and nothing is reported
- A notes-only merge deploys nothing, so the file doesn't change and no banner shows
- A build made by hand from a branch is for trying something on the phone, and shows no banner
- The banner can show a few minutes before TestFlight has the build, since the deploy and the build run side by side. Accepted in the spec

**Reading the file.** The iPhone app's pages come from a different address than the live site, and a web page isn't normally allowed to read from another address. Either native code reads it, through the native bridge, or the live site allows that one file to be read from anywhere. Choose here, and say why in the pull request. The file holds nothing private: a commit that is already public. The second choice changes the live site's headers for that file, which is a change to the Web app's deploy, so say so. Whichever is chosen must fit the content security policy the iPhone build carries.

Opening TestFlight goes through the native bridge.

**Infrastructure:** none in AWS, unless the live site's headers change for that one file. Cost: none.

**Blocked by:** 06

**Status:** done

- [x] The rule that decides whether to show the banner is pure and has tests: the same commit, a different one, a failed check, a file that isn't understood, a build from a branch
- [x] The iPhone build records its commit, and whether it was built from `main`
- [x] The banner shows in the iPhone app only; the Web app's Refresh banner and its build are unchanged
- [x] It is checked on opening, on return and every 30 minutes while open
- [x] Tapping it opens TestFlight
- [x] The Swift compiles in the pull request's check
- [x] Tried on Brandon's phone and recorded under `## Comments`: no banner on the newest build; a banner after a merge; TestFlight opened from it; no banner after updating; nothing shown in airplane mode
- [x] `AGENTS.md` (Updates) and the notes under `docs/iphone/` are up to date; `CHANGELOG.md` has its lines
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

### 2026-12-05 — Implementation and Linux verification (`t3/iphone-update-banner`)

- **Why native fetch was chosen:** `UpdatesPlugin.swift` fetches `https://main.d2bie18ezxg8tg.amplifyapp.com/deployed-commit.txt` directly through an ephemeral `URLSession` (cache off, 10 s timeout, 1 KB cap) instead of adding CORS headers and widening `connect-src` in `customHttp.yml`. That keeps the live Web app's hosting headers, CSP, and deploy completely untouched, reuses the Swift plugin already required for opening TestFlight, and hardcodes the URL in Swift so JavaScript cannot use the bridge to fetch arbitrary hosts.
- **What was built:**
  - Native bridge `updates` part: `src/native/updates.ts`, `src/native/capacitorUpdates.ts`, `src/native/bridge.ts`, `src/native/capacitorBridge.ts`, `src/test/fakeNativeUpdates.ts`, `src/test/fakeNativeBridge.ts`.
  - Swift plugin `ios/App/App/UpdatesPlugin.swift` (registered in `CommandViewController.swift`, added to `ios/App/App.xcodeproj/project.pbxproj`): `deployedCommit` via ephemeral `URLSession` and `openTestFlight` via `UIApplication.shared.open` with `itms-beta://` on the main queue (no `canOpenURL`, fallback `https://testflight.apple.com/`).
  - Build metadata: `scripts/iphone/buildInfo.ts` (with tests in `scripts/iphone/buildInfo.test.ts`), injected into `vite.config.ts` in `mode === 'iphone'` only as `__IPHONE_BUILD__` (`{ commit, fromMain }`), checking `GITHUB_REF === 'refs/heads/main'` for CI's detached HEAD and falling back to `git rev-parse --abbrev-ref HEAD` locally.
  - Pure update-check & scheduling rules: `src/native/buildUpdate.ts` (with tests in `src/native/buildUpdate.test.ts` over `FakeNativeBridge` covering same commit, different commit, failed/offline check, malformed marker, branch build, invalid commit, open/resume/30-min cadence, cleanup, and out-of-order responses).
  - Banner component: `src/components/BuildBanner.tsx` rendered in `src/App.tsx` via `{import.meta.env.MODE !== 'iphone' ? <UpdateBanner /> : <BuildBanner />}` using the existing `.update-banner` styling.
  - Client build guards updated in `scripts/iphone/clientBuilds.test.ts`; docs updated in `AGENTS.md`, `docs/iphone/README.md`, and `CHANGELOG.md`.
- **Verified on Linux:**
  - `npm test`, `npm run lint`, `npm run build`, `npm run build:iphone`, `npm run sync:iphone` (no unexpected `ios/` diff), `npx tsc --noEmit -p amplify/tsconfig.json`, and `project.pbxproj` parse check all passed.
  - Byte-for-byte Web app build comparison (`diff -rq`) against `main` (`53b50c5`) passed for both demo (without `amplify_outputs.json`) and production (with `amplify_outputs.json`) builds.
- **Remaining:**
  - PR CI macOS Swift compile check (`iphone.yml`).
  - On-device verification on Brandon's iPhone: no banner on the newest build, banner after a merge, TestFlight opened from the banner, no banner after updating, and nothing shown in airplane mode.

### 2026-12-05 — Merged (PR #86), Swift CI green, and signed off on build 11.1
- Code-review follow-up in PR #86 (`2f8372c`) updated `scripts/iphone/buildInfo.ts` (`deployedCommitFromLog`) to skip `[skip-cd]` commits so scheduled/manual `main` builds match `deployed-commit.txt`.
- PR #86 (`ad25fb4`) passed `Compile (unsigned)` and `Swift tests` on `xcode-27` (run `47588375659`) and shipped in TestFlight build **11.1**.
- Confirmed on build **11.1**: no update banner shown on the newest build.
- Brandon signed off the remaining on-device checks to proceed and will report any bugs seen in normal use.
