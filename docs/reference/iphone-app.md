# iPhone app

Command bundles the Web app in Capacitor 8 (`ios/`), iPhone portrait only, iOS 27+. Name and bundle ID come from `capacitor.config.json`. See `docs/iphone/README.md` for detailed checks.
Brandon alone runs `scripts/iphone/setup.sh` for Apple enrollment and signing (`~/.config/command-center-iphone/`, can share TinCan's certificate). Check Apple before retrying any uncertain upload.

## Web build differences and Capacitor sync

- `npm run build:iphone` builds into ignored `dist-iphone` via `vite build --mode iphone`. Omit service worker, manifest, icons and Refresh. Embed the live CSP as a meta tag (`scripts/iphone/page.ts` reads `customHttp.yml`).
- `npm run sync:iphone` also copies into `ios/` on Linux. Commit `ios/App/CapApp-SPM/Package.swift` when changed.
- Keep Web output byte-identical. Write `import.meta.env.MODE !== 'iphone'` directly at the branch. A shared constant changed Web files. Choose between whole JSX children instead of `&&`. Preserve import order, avoid earlier `import()` of existing app modules and keep iPhone-only modules free of top-level side effects.
- The glass tab bar uses the WebKit path in iPhone mode even without prefixed CSS support. See `app-shell.md`.

## Native bridge and plugins

- `src/native/bridge.ts` is the single native interface. Each area has its own `src/native/` module, Swift plugin in `ios/App/App/` registered in `CommandViewController.swift` and fake in `src/test/` (`FakeNativeBridge`). No npm plugins in signed builds.
- Only `src/native/capacitor*.ts` imports `@capacitor/core`. Before mounting `<SignedIn />`, `main.tsx` dynamically imports `iphoneStart.ts` behind literal `import.meta.env.MODE === 'iphone'`.
- `assembleIphoneApp` strips `tokens` before passing `AppNativeBridge` to `src/native/bridgeState.ts` (`connectedBridge`, `waitForBridge`, `onNativeChange`). Only `src/native/iphoneSession.ts` gets token access.

## Apple push permissions and notification taps

- `src/native/notifications.ts` uses `NotificationsPlugin.swift` over `Push.swift`. See `allowsNotifying` and `toNotificationPermission` for permission and `NativeNotifications.setBadge` and `removeDelivered` for cleanup.
- `register` mirrors the address in UserDefaults (`com.brandontramos.commandcenter.push.address`). `savedAddress` recovers it after Web storage eviction. Main-queue `unregister` clears the mirror, pending tap and address waits.
- `AppDelegate.swift` installs `Push.swift` as notification centre delegate from launch. Keep `ios.handleApplicationNotifications: false` so cold taps survive. Foreground notifications also display.
- `followNotificationTargets` in `src/native/notificationTaps.ts` uses `followTaps` and `targetIn`. `src/App.tsx` wires `useNativeOpenFromNotification` behind the literal iPhone check.
- Route cold taps once and live taps without reload. Accept briefing, note, Orders, House Job and AWS targets. Ignore missing, unknown or off-origin URLs.
- Release and Cloud need production `aps-environment` in `App.entitlements` for TestFlight. Device sign-off is ticket 12 in `.scratch/iphone-app/`.

## Apple push registration, badge and cleanup

- `src/native/applePush.ts` adapts `NativeNotifications` to `src/lib/pushRegistration.ts` and `src/lib/pushCleanup.ts`. Restore the address in `cc-apple-push` ({address, deviceId}) via `savedAddress()` after `localStorage` eviction.
- On open or Settings, check rotation and update the same `PushDevice` through the lazy queue in `src/native/serialize.ts`. Notify visible toggles of revocation and offline failures.
- When visible, `recordAppleVisit` clears the badge and `markDeviceSeen` records `seenAt`. On disable, sign-out or session loss, unregister with Apple, clear the mirrored address, badge and delivered notifications, and remove the server row within 1500 ms.
- `src/lib/push.ts` and `src/lib/badge.ts` delegate in iPhone mode. Preserve native import order after `./pushCleanup`, `./pushRegistration` and `./push` for Web parity.

## Apple push delivery and headers

- `amplify/functions/notify/apple.ts` uses Node modules and `pushExpiry.ts`. `appleRequest` sets title, body, default sound (otherwise silent), badge and relative `appleUrl` as `url` beside `aps`. `applePath` adapts `plan.ts` URLs for `Push.swift`.
- `apns-collapse-id` uses `appleTag`. Over 64 bytes, use kind plus # and SHA-256 of the full tag. `apns-expiration` uses the shared 15-minute `PUSH_TTL_SECONDS`.
- `appleProviderToken` signs an ES256 JWT with the private key, key ID and team ID. Never print the key. `appleHttp.ts` handles HTTP/2 without logging.
- `amplify/functions/notify/appleSender.ts` parallels `webPush.ts`. `appleConfig` accepts multiline, escaped, flattened or base64 PEM and 10-character IDs. Treat placeholders and unset values as unconfigured.
- `createTokenCache` reuses tokens across warm runs for 40 minutes. Evict on `key-refused`. `appleAnswer` and `answerInWords` distinguish accepted, gone (410), key refused (403 provider token), device refused (400 BadDeviceToken or DeviceTokenNotForTopic, often wrong service) and failed. Redact secrets.
- Manual single push from Brandon's machine via `npx tsx scripts/iphone/send-test-push.ts` uses `~/.config/command-center-iphone/push-key.p8`. See `docs/push-notifications.txt`.

## Update banner and TestFlight links

- `updates.ts`, `UpdatesPlugin.swift` and `FakeNativeUpdates` cover installed CommandRelease (fallback CFBundleVersion), latest successful main iPhone release and opening TestFlight.
- Native `URLSession` reads a fixed public GitHub Actions endpoint without caching or changes to CORS or `customHttp.yml`. Open `itms-beta://` directly without `canOpenURL`, falling back to https://testflight.apple.com/. See `app-shell.md` for eligibility.

## Sign-in, tokens, keychain and logout

- `tokens.ts`, `capacitorTokens.ts` and `TokensPlugin.swift` wrap `TokenItem.swift`. Store all Cognito tokens in one device-only keychain item (`com.brandontramos.commandcenter.sign-in` / `tokens`, `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`, never iCloud). Never log tokens or usernames.
- `iphoneStart.ts` calls `cognitoUserPoolsTokenProvider.setKeyValueStorage(session.storage)` after `Amplify.configure` in `backend.ts` and before mounting `<SignedIn />`. Keep the session in `src/native/sessionState.ts`.
- `iphoneSession.ts` reads the keychain before any Amplify request. On unreadable, timed-out or unknown status use `unconfirmed`. Keep caches, open saved copies, retry with backoff and on return, reload on recovery.
- Migrate legacy Web storage once. Write, read back and compare before removal. Wrap Authenticator's `getCurrentUser`, `handleSignIn` and `handleConfirmSignIn` for TOTP MFA.
- Sign-out first empties the keychain in one write and verifies by reading it. Stay signed in if unconfirmed. Then clear Web storage, private data and push while tokens remain in memory. Revoke at Cognito last.
- See `docs/iphone/sign-in.md` and `ios/App/AppTests/TokenItemTests.swift` (macOS XCTest in the Swift tests job of `.github/workflows/iphone.yml`).

## Xcode Cloud builds, quota and archive handoff

- Default to GitHub Actions on `xcode-27`. Check actual setup per `docs/iphone/xcode-cloud.md`. See ADR 0005 and `.scratch/iphone-app/spec.md`.
- `scripts/iphone/macRoute.ts` selects Apple when enabled unless XCODE_CLOUD_QUOTA records confirmed exhaustion through a future UTC renewal. Errors never switch providers. No documented remaining-hours API has been identified.
- XCODE_CLOUD_PR_CONTEXT and XCODE_CLOUD_PR_APP identify the head check. The credential-free Apple PR workflow uses `ios/App/ci_scripts/` for unsigned compile and inspection alongside AppTests. GitHub checks web code and waits.
- XCODE_CLOUD_RELEASE_READY or a manual cloud_pilot selects Apple for releases. After the Linux build `scripts/iphone/xcodeCloud.ts` requests one manual branch archive, authorizes it by GitHub artifact and verifies commit, upload, exact TestFlight build ID and version for pilot and main.
- `ios/App/ci_scripts/receive.py` needs COMMAND_ARTIFACT_TOKEN (Actions read-only, release workflow only). Verify live run, source, attempt and web hash. Compare archived web files and Capacitor config with the verified Linux artifact. Let active archives finish.
- CommandCloud archives with automatic signing. App retains manual Release signing.

## Pull request builds and Swift tests

- `iphone.yml` builds and syncs Web code on every PR without secrets. Pull requests cannot start releases.
- What changed selects unsigned compile and `scripts/iphone/check-app.sh` for `ios/`, `scripts/iphone/`, packages, Capacitor, Vite, `index.html`, `customHttp.yml` and relevant workflows. Run Swift tests for `ios/` or `iphone.yml`.
- Update both the path filters and `scripts/iphone/releaseInputs.ts` for new native archive inputs.
- “Not acquired by Runner” after 15 minutes indicates scarce GitHub Mac capacity. Retry that unsigned check.

## Release checks on push and unchanged builds

- `iphone-push.yml` compares main with the last successful main upload across failed or superseded pushes. Known tooling, docs and tests can skip. Native or archive changes request release.
- Otherwise Linux compares synced web files and both generated configs with the previous `iphone-web` artifact (90-day retention). After expiry accept only a main cache entry for the exact release run and attempt. Missing comparison data favors release.
- Only the comparison sets `IPHONE_COMPARE_WITH`. `scripts/iphone/buildInfo.ts` reuses the previous deployed commit so a new commit alone cannot change hashed filenames. Real releases use the actual build identity.
- Keep skips in the push workflow. Only its checkout-free dispatch job gets Actions write permission. A successful main `iphone-release.yml` run signals an update to phones.
- Queue checks and releases by branch. A skipped push cannot cancel an active release. A newer push takes over a superseded comparison unless the notes-only merge skipped deployment. Match `[skip-cd]` at the end of the message.

- At 09:41 UTC daily, `iphone-push.yml` requests a renewal if no successful main upload exists or the latest is at least 45 days old. Use the successful provider job’s completion time. Manual main releases, renewals and push releases count. Failed runs and branch previews do not. A history lookup error fails the check without dispatching.

## TestFlight signing, production outputs and availability

- `iphone-release.yml` signs and uploads on dispatch, including manual runs from main or `t3/*`. Manual runs bypass the age check. Require IPHONE_RELEASE_READY=true. Signing secrets stay in the `iphone-release` environment for those branches.
- Both workflows run `npm run sync:iphone` and verify committed `ios/` files via Linux `iphone-web.yml`. Releases read production configuration from live scripts (`scripts/iphone/fetchProductionOutputs.ts`, `productionOutputs.ts`). No AWS resource is needed for signing.
- Main waits up to 45 minutes for a deployment with the same backend (`wait-until-deployed`, `scripts/iphone/deployed.ts`, `BACKEND_INPUTS` including shared `src/lib` and `src/data`). A `t3/*` build skips this and warns in log and summary.
- GitHub uses run number and attempt. Apple uses an integer. Quota fallback prefixes the GitHub number with the last Apple integer. Both retain GitHub number and attempt in CommandRelease for updates.
- After upload and signing cleanup on main, `scripts/iphone/testFlight.ts` uses the existing App Store Connect key to verify the exact build in the single populated internal group. Require a valid unexpired build in internal testing. Keep the check in the provider job to match the attempt. Timeout can mean successful upload with unconfirmed distribution.
