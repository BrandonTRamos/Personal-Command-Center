# iPhone app

- Command: the Web app's code in a native shell, delivered through TestFlight.
- More notes for agents: `docs/iphone/README.md`, `docs/iphone/sign-in.md`.

## How it is built

- The Capacitor 8 app (`ios/`) runs only on iPhone in portrait on iOS 27+.
  See `capacitor.config.json` for app name and bundle ID.
  - `npm run build:iphone` (`vite build --mode iphone`, into `dist-iphone`, git-ignored) bundles the web code without the service worker, the home-screen pieces (manifest, icons) and the Refresh banner, with the live content security policy as a `<meta>` tag (`scripts/iphone/page.ts`, from `customHttp.yml`); `npm run sync:iphone` also copies it into `ios/` (works on Linux; commit `ios/App/CapApp-SPM/Package.swift` when it changes).
  - The Web app's build stays byte for byte the same: code that differs between the two builds tests `import.meta.env.MODE !== 'iphone'` written out where it's used (a shared constant changed the web files).
  - The glass tab bar always uses the WebKit path in the iPhone build, even when prefixed CSS properties are unavailable (see `app-shell.md`).
  - Notifications reach the iPhone app through Apple's push service (ticket 07), taps route to their screens and opening/returning clears the icon badge and records `seenAt` (ticket 08), and registration upkeep and sign-out cleanup are in place (ticket 09); on-device sign-off is ticket 12 in `.scratch/iphone-app/`.
  - Notes for agents: `docs/iphone/README.md`
  - The native bridge (`src/native/bridge.ts`): the iPhone app's one way to native code; nothing else touches it.
    - One interface with a part per area, each its own file in `src/native/`, its own Swift plugin in `ios/App/App/` (registered in `CommandViewController.swift`, our own Swift: no npm plugin goes into the signed build) and its own fake in `src/test/` (`FakeNativeBridge`).
    - Only `src/native/capacitor*.ts` import `@capacitor/core`, and `main.tsx` loads `iphoneStart.ts` with `import()` behind a written-out `import.meta.env.MODE === 'iphone'` before mounting `<SignedIn />`: `assembleIphoneApp` strips `tokens` from the bridge before passing the rest (`AppNativeBridge`) to `src/native/bridgeState.ts` (`connectedBridge`, `waitForBridge`, `onNativeChange`; zero top-level side effects so the Web build drops it cleanly) so only `src/native/iphoneSession.ts` can touch `tokens`.
    - First part, notifications (`notifications.ts`, `NotificationsPlugin.swift` over `Push.swift`):
      - permission (ask, and what was answered; `allowsNotifying`, `toNotificationPermission`),
      - the phone's Apple push address (`register` also mirrors the last registered address in `UserDefaults` under `com.brandontramos.commandcenter.push.address` and exposes `savedAddress` so web-storage eviction doesn't lose notification state, plus `unregister` on the main queue clearing that key, any pending tap and in-flight address waits),
      - cold and live taps via `followTaps`, plus `NativeNotifications.setBadge` and `removeDelivered` in `src/native/notifications.ts`.
    - `src/native/notificationTaps.ts` (`followNotificationTargets` over `followTaps` + `targetIn`, wired in `src/App.tsx` via `useNativeOpenFromNotification` behind literal `import.meta.env.MODE === 'iphone'`) routes cold-launch taps once and live taps without reloading for all five target kinds (briefing, note, Orders, House Job, AWS), ignoring missing, unknown or off-origin addresses.
    - `Push.swift` is the notification centre's delegate from launch (`AppDelegate.swift`), with Capacitor's own handling off (`ios.handleApplicationNotifications: false`), so a cold launch's tap isn't lost; notifications show while the app is open too.
    - `App.entitlements` has `aps-environment` = production (Release and Cloud), as a TestFlight build uses Apple's production push service.
    - Second part, updates (`updates.ts`, `UpdatesPlugin.swift`, `FakeNativeUpdates`): reads CommandRelease (or CFBundleVersion if absent) and the latest successful main release from the public GitHub Actions API from native `URLSession` (hardcoded URL, no cache, no `customHttp.yml` CORS or CSP change) and opens TestFlight (`itms-beta://`, no `canOpenURL`, fallback `https://testflight.apple.com/`).
    - Third part, sign-in tokens (`tokens.ts`, `capacitorTokens.ts`, `TokensPlugin.swift` over `TokenItem.swift`, macOS XCTests in `ios/App/AppTests/TokenItemTests.swift` run by `.github/workflows/iphone.yml`'s `Swift tests` job): keeps Cognito's tokens in one device-only keychain item (`com.brandontramos.commandcenter.sign-in` / `tokens`, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, never iCloud).
    - `iphoneStart.ts` calls `cognitoUserPoolsTokenProvider.setKeyValueStorage(session.storage)` after `backend.ts`'s `Amplify.configure` and before `<SignedIn />` mounts, storing the session in `src/native/sessionState.ts`.
    - `iphoneSession.ts` reads the keychain before anything asks Amplify,
      - treats an unreadable/timed-out/unknown keychain as `unconfirmed` (opening on saved copies without wiping data caches and retrying with backoff + on return, then triggering reload on recovery),
      - migrates pre-keychain web-storage tokens once (write, read back and compare, then remove),
      - wraps `<Authenticator>`'s `getCurrentUser`/`handleSignIn`/`handleConfirmSignIn` (TOTP MFA),
      - and on sign-out empties the keychain in one write + read-back first, then web storage, then clears private data & push while tokens are still in memory, then revokes at Cognito (staying signed in if the first step can't be confirmed);
      - never logs tokens or usernames.
    - Notes: `docs/iphone/sign-in.md`.
    - `src/native/applePush.ts` adapts `NativeNotifications` (with local `{ address, deviceId }` state in `cc-apple-push`, re-hydrated from native `savedAddress()` in `UserDefaults` if iOS evicts `localStorage`) to the existing registration (`src/lib/pushRegistration.ts`) and cleanup (`src/lib/pushCleanup.ts`) rules and provides `recordAppleVisit` to clear the icon badge (`setBadge({ count: 0 })`) when visible alongside `markDeviceSeen`:
      - checks Apple's current address on open/Settings and updates the single existing `PushDevice` row in place via a lazy serialized queue (`src/native/serialize.ts`) if it rotated,
      - notifies open toggles on revoked permission or offline errors,
      - and on disable/sign-out/session-loss unregisters from Apple (clearing the mirrored `UserDefaults` address), clears the badge, removes delivered notifications, and removes the server row within a 1500 ms bound;
      - `src/lib/push.ts` and `src/lib/badge.ts` delegate to it in iPhone mode (native imports placed after `./pushCleanup`, `./pushRegistration` and `./push` so Web bundle order stays identical).
    - Keeping the Web build byte for byte the same took care (choose between whole JSX children, not `&&`; no `import()` or new import of an app module earlier than its existing import; no top-level side effects in iPhone-only modules): see "The web build" in `docs/iphone/README.md`
  - What is sent to Apple: `amplify/functions/notify/apple.ts` (pure, tested; imports only Node's own modules and `pushExpiry.ts`):
    - `appleRequest` (alert with title and body, the default sound (without one iOS is silent), badge, the relative tap address `appleUrl` as `url` beside `aps` so `Push.swift` accepts full `plan.ts` URLs, `apns-collapse-id` = the tag, `apns-expiration` 15 minutes on, `PUSH_TTL_SECONDS` shared with web push),
    - `appleTag` (a tag over Apple's 64 bytes, as an Outlook or Google event's or a build's can be, becomes its kind, `#` and a SHA-256 of the whole tag, the same every time),
    - `applePath`, `appleProviderToken` (ES256 JWT from the `.p8` key, key ID and team ID; never shows the key),
    - `appleAnswer`/`answerInWords` (accepted, address gone (410), key refused (403 …ProviderToken), address refused (400 BadDeviceToken / DeviceTokenNotForTopic, often the other push service), failed).
    - `appleHttp.ts` makes the HTTP/2 call (not unit tested, logs nothing).
    - `amplify/functions/notify/appleSender.ts` (tested, parallel to `webPush.ts`) validates secrets (`appleConfig`: multiline, `\n`-escaped, flattened or base64 `.p8` PEM + 10-char IDs; treats unset/Amplify placeholder text as unconfigured), caches the provider JWT across warm runs (`createTokenCache`, 40 min TTL, cleared on `key-refused`), maps Apple answers and redacts secrets from errors.
    - `npx tsx scripts/iphone/send-test-push.ts` sends one notification by hand from Brandon's machine; Apple's push key is Brandon's, kept as `~/.config/command-center-iphone/push-key.p8` (docs/push-notifications.txt)

## Builds and TestFlight

- iPhone app builds (README "iPhone app"; spec `.scratch/iphone-app/spec.md`, ADR 0005): GitHub Actions on the `xcode-27` runner by default. Optional Apple setup and recovery in `docs/iphone/xcode-cloud.md`.
  - `scripts/iphone/macRoute.ts` chooses the Mac provider. When enabled, Apple handles the Mac work unless XCODE_CLOUD_QUOTA records confirmed exhaustion through a future UTC renewal. An error never switches providers. No documented remaining-hours API has been identified.
  - XCODE_CLOUD_PR_CONTEXT and XCODE_CLOUD_PR_APP identify the Apple check on the PR head. Apple's separate credential-free PR workflow uses `ios/App/ci_scripts/` for the unsigned compile and app inspection alongside the AppTests macOS test action. GitHub still checks the web code and waits for the Apple result.
  - XCODE_CLOUD_RELEASE_READY or a manual cloud_pilot selects Apple for releases. After Linux builds the web code, `scripts/iphone/xcodeCloud.ts` requests one manual branch archive, authorizes the Apple run with a GitHub artifact, checks the commit and upload, and confirms the exact TestFlight build ID and version for both pilots and main. The archive hook compares the bundled web files and Capacitor configuration with the verified Linux artifact. An active Apple archive is allowed to finish. Never retry an uncertain upload without checking Apple.
  - The Apple release hook `ios/App/ci_scripts/receive.py` needs COMMAND_ARTIFACT_TOKEN (repository Actions read-only, release workflow only). It verifies the live GitHub run, source, attempt and web bundle hash. The shared CommandCloud scheme archives with automatic signing. The App scheme retains manual Release signing.
  - `iphone.yml` builds and syncs the web code on every pull request, with no secrets.
  - Its `What changed` job decides the rest from the pull request's files: `Compile (unsigned)` and its check (`scripts/iphone/check-app.sh`) run for `ios/`, `scripts/iphone/`, packages, Capacitor, Vite, `index.html`, `customHttp.yml` or these workflows; `Swift tests` for `ios/` or `iphone.yml`.
  - GitHub has few `xcode-27` machines. A job that gets none in 15 minutes fails with "not acquired by Runner", which says nothing about the code: run it again.
  - Update the PR's `What changed` patterns and `scripts/iphone/releaseInputs.ts` when adding a new native archive input.
  - On pushes to `main`, `iphone-push.yml` checks all changes since the last successful main upload. Known docs, tooling and tests can skip immediately. Native app and archive changes request a release. For other changes Linux compares the synced web files and both generated configuration files with the previous `iphone-web` artifact (kept for 90 days on main releases). If an artifact has expired, only a main cache entry for that exact release run and attempt can stand in for it. Missing comparison data favors a release.
  - Only the comparison sync sets `IPHONE_COMPARE_WITH` so `scripts/iphone/buildInfo.ts` uses the previous release's deployed commit. A new commit alone would change Vite's hashed filenames. The release sync uses the real build identity.
  - A successful `iphone-release.yml` run on main signals an available update to installed phones. Keep skips in `iphone-push.yml`. Only its checkout-free dispatch job has Actions write permission. It can request the release on main using the built-in token.
  - `iphone-release.yml` signs the app and uploads to TestFlight after dispatch, on the 1st and 15th of each month, and by hand from `main` or a `t3/*` branch. Manual and scheduled builds bypass the push check. Pull requests cannot start releases.
  - The PR and release workflows use `iphone-web.yml` to run `npm run sync:iphone` on Linux and check the committed `ios/` project. Releases use production's configuration.
  - Signing secrets are in the `iphone-release` environment (only `main` and `t3/*`), and signed builds are skipped until the repository variable `IPHONE_RELEASE_READY` is `true`.
  - Production's configuration is read from the live site's scripts (`scripts/iphone/fetchProductionOutputs.ts`, `productionOutputs.ts`); a build from `main` first waits, up to 45 minutes, for the deploy of a commit with the same backend (`iphone-web.yml`'s `wait-until-deployed` input; `scripts/iphone/deployed.ts`, `BACKEND_INPUTS`, which includes `src/lib` and `src/data` since functions bundle them); a `t3/*` branch's build doesn't wait and warns in its log and summary that the backend isn't checked.
  - A `[skip-cd]` merge is matched as Amplify does, by the message's end.
  - Push checks and releases queue by branch. A skipped push cannot cancel an active release. A superseded push leaves the comparison to the newer one unless a notes-only merge skipped deployment.
  - The bundle ID is read from `capacitor.config.json` by the scripts.
  - GitHub build number `<run number>.<attempt>`. Apple uses its own integer, and quota fallback prefixes the GitHub number with the last Apple integer. Both use CommandRelease to preserve the GitHub number and attempt for update checks.
  - After upload and signing cleanup on main, `scripts/iphone/testFlight.ts` uses the existing App Store Connect key to check the exact iOS build against the single populated internal group. Only a valid, unexpired build in internal testing makes the run successful. The check stays in the provider job so the attempt matches the signed version. A timeout can mean the upload succeeded but distribution is unconfirmed. Check Apple before retrying.
  - Brandon sets up the Apple side and the environment with `scripts/iphone/setup.sh` (keeps its files in `~/.config/command-center-iphone/`; can sign with TinCan's certificate); agents don't run it.
  - No AWS resource is involved.
