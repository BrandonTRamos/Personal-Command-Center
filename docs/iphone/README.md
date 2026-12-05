# iPhone app: notes for agents

What building the iPhone app taught that the code doesn't show. How to build and release it, and Brandon's steps, are in the README ("iPhone app"). Spec: `.scratch/iphone-app/spec.md`; decision: `docs/adr/0005-iphone-app-is-a-bundled-shell-with-apple-push.md`.

This pipeline was adapted from TinCan's (the Podcasts repo, read from its `main`). Its notes cover much that holds here too and isn't repeated: `docs/iphone/capacitor-and-swift.md` (sync on Linux, the lockfile trap, Swift Package Manager, registering plugins in a view controller subclass, adding Swift files and unit tests) and `docs/iphone/builds-and-signing.md` (the runner, signing with no Mac, the keychain on the runner, the upload, why the build waits for the deploy). Read those before changing the workflows, `scripts/iphone/release.sh` or the Xcode project.

## Versions (checked 2026-12-05)

- **Capacitor 8.6.3**, the latest 8.x, as TinCan uses. Capacitor 9.1.0 came out 2026-12-04; it was not taken, to start from what TinCan has proven on this runner and iOS 27. Moving to 9 is its own change: run `npm run sync:iphone`, commit `Package.swift`, and watch the pull request's compile.
- **Runner** `xcode-27` (image 20261123, Xcode 27.1 by default). Swift tools version 6.4 is set in `capacitor.config.json` so sync writes a `Package.swift` that Xcode 27 accepts.
- **Actions** are pinned to commits, at the versions TinCan uses (checkout 6.1.0, setup-node 6.5.0, upload-artifact 7.0.2, download-artifact 8.0.2). Newer majors of checkout and setup-node exist; they were left for a change of their own.

## The web build

- **Byte for byte**: the web app's build is unchanged by this work (all 42 files, against the build before it and against the live site built with production's configuration). What keeps it so: the only change in shared code is `import.meta.env.MODE !== 'iphone'` written out where `<UpdateBanner />` is rendered (`src/App.tsx`, `src/desktop/DesktopApp.tsx`). A shared constant for the same test, in a module of its own, changed the minified web files (and left the banner's code in the iPhone build). Anything later that differs between the two builds (ticket 05's plugins, for one) should follow the same pattern, and be checked with the same comparison: build `main` and the branch with `npm run build` and compare `dist/` file by file.
- **What ticket 05 learned keeping it so** (each measured, by comparing all 42 files, with and without `amplify_outputs.json`):
  - **`{import.meta.env.MODE === 'iphone' && <X />}` in a list of children leaves a `false` in the Web build.** Choose between whole children instead: `{import.meta.env.MODE === 'iphone' ? <><A /><X /></> : <A />}` folds to exactly `<A />` (`SettingsSheet.tsx`).
  - **An `import()` moves Vite's preload helper** to the place of the module it's in, when that module comes earlier in the bundle than the helper's first user today (`App.tsx`), though the branch around it is removed. An `import()` in `SettingsSheet.tsx` changed 12 files. So the bridge is loaded with `import()` in `main.tsx`, the entry, which comes last: no change. TinCan's note that an `import()` in a written-out branch changes nothing held for the same reason.
  - **A new static import of an app module the Web build already has moves that module**, even from a module the Web build leaves out. `src/native/diagnostics.ts` writes `'cc-briefings'` out rather than importing it from `briefingCache.ts` for this reason.
  - A module the Web build doesn't use, with nothing run as it loads, costs nothing: `NativeDiagnostics.tsx`, `connected.ts` and `diagnostics.ts` are imported statically and dropped. `@capacitor/core` has side effects, so it may only be reached through the `import()` of `capacitorBridge.ts`.
  - `scripts/iphone/clientBuilds.test.ts` checks the Web build has no native code (`registerPlugin`, `openedFrom`) and no diagnostics row; the byte-for-byte comparison is still by hand.
- **The iPhone build** turns the PWA plugin off with `VitePWA({ disable: true })` rather than leaving it out, so `virtual:pwa-register/react` still resolves; with `publicDir: false` the manifest, icons and service worker files never reach `dist-iphone`. The home-screen `<link>` tags are taken out of `index.html` by `scripts/iphone/page.ts`.
- **The content security policy** is the live site's header (`customHttp.yml`, `**`) as a `<meta>` tag right after `<meta charset>`, minus what a page's own policy can't hold (`frame-ancestors`, `report-uri`, `sandbox`). Briefings keep `frame-src 'self' about:` and their own policy inside the frame. **Unproven until the phone shows it** (ticket 06): that `'self'` covers the shell's own address (`capacitor://localhost`) in iOS's web view, so the bundled scripts and styles load. If the app opens blank, that is the first thing to check.
- **Tests** for both builds are in `scripts/iphone/clientBuilds.test.ts` and build each for real (about 30 s together).

## Production's configuration

- The live site carries `amplify_outputs.json` inside a **shared script chunk** (named like `useSavedCopy-….js`), not the entry script, so `scripts/iphone/productionOutputs.ts` follows the page's static imports. A test build with demo outputs inlines it as an `Object.assign({...})` argument, so every object literal with `auth` and `data` is a candidate.
- **Missing files on the live site** answer 404 with an empty body (the hosting rewrite to `index.html` is for paths without an extension).
- **What counts as the backend** for the wait (`BACKEND_INPUTS` in `scripts/iphone/deployed.ts`) includes `src/lib` and `src/data`: the Lambda functions bundle app code from there (`notify`, `mcp`, `task-repeat` and others import it). A test checks a function's own entry and a file it imports from `src/lib`.
- **`deployed-commit.txt`** is written by `amplify.yml` after the web build (`<commit> <sha256 of index.html>`), served with `no-cache` (`customHttp.yml`). Ticket 11 reads the same file. Until a deploy containing it has run, signed builds from `main` wait and then fail; a `t3/*` branch build doesn't wait.

## Workflows

- **`[skip-cd]`**: Amplify skips a merge whose message *ends* with it; the release workflow skips any push whose head commit message *contains* it (GitHub expressions have no "ends with" that's safe here). A notes-only merge ends with it anyway.
- **Branch names**: this repo's branches are `t3/<what>`, so the environment allows `main` and `t3/*`, and a hand-started build must come from one of those.

## Signing

- **One certificate for both apps**: `scripts/iphone/setup.sh` offers TinCan's key and certificate (from `~/.config/tincan-iphone/`) and its upload key, so the account needs no second distribution certificate. A profile is per app, so Command has its own. Renewing the shared certificate means new profiles for both apps.
- **Notifications on the bundle ID** come before the profile, so ticket 05 needs no new one. Both the setup script and `release.sh` refuse a profile without `aps-environment`. The app itself has no entitlements file yet: ticket 05 adds one (`aps-environment`) and sets `CODE_SIGN_ENTITLEMENTS`.
- **Signing settings** in the Xcode project come from the build's variables `COMMAND_TEAM_ID` and `COMMAND_PROVISIONING_PROFILE`, set by `release.sh` from the secrets, so nothing naming the account is committed.

## The shell

- Copied from TinCan's shell at its ticket 01: `AppDelegate.swift` and `SceneDelegate.swift`, no `Main.storyboard`. `SceneDelegate` makes `CommandViewController` (ticket 05), where our plugins are registered, as TinCan's `TinCanViewController` does.
- **Launch screen**: `LaunchScreen.storyboard` takes the named colour `LaunchBackground` (light `#F6F6F4`, dark `#111210`, the app's backgrounds). Whether iOS shows the dark one on a phone in dark mode is unproven until the phone shows it.
- **Icon**: the radar (`public/favicon.svg`) rendered at 1024 px, with no transparency (Apple refuses an icon with an alpha channel).
- **No Swift unit tests yet** (no `AppTests` target); TinCan's notes say how to add one when there is Swift to test. Ticket 05's Swift is all calls into iOS, with nothing of its own worth a macOS test.
- **Swift files are added to `project.pbxproj`** with the Capacitor CLI's helper, as TinCan's notes say, then tidied by hand: the short file reference form and `0920` put back.
- Not checked here, as there's no Mac: the Swift compiling, `check-app.sh`, signing and upload. The pull request's compile is the first real check.

## The native bridge (ticket 05)

- **One interface** (`src/native/bridge.ts`), a part per area. Ticket 05 made the first, notifications (`src/native/notifications.ts`). Only `src/native/capacitor*.ts` import `@capacitor/core`. `main.tsx` makes it and hands it to `src/native/connected.ts`; for now only the diagnostics row reads it there. Tests use `FakeNativeBridge` (`src/test/fakeNativeBridge.ts`), whose `openPage()` ends the page before it, as TinCan's does.
- **Adding a part**, as TinCan's "Adding to the native bridge" says: its interface in its own file in `src/native/`, its Capacitor half in `capacitor<Part>.ts`, a line each in `bridge.ts` and `capacitorBridge.ts`; its own Swift plugin, registered in `CommandViewController.swift` and added to `project.pbxproj`; its own fake in `src/test/`, with a line in `FakeNativeBridge`. Anything native that must outlast a window is shared (`Push.shared`), as TinCan's notes explain.
- **Taps**: `Push.swift` is the notification centre's delegate, set in `AppDelegate`'s `didFinishLaunching`, before launching ends, which is when iOS needs one to hand over the tap the app was opened from. Capacitor would otherwise make its own `NotificationRouter` the delegate when the bridge loads (`handleApplicationNotifications`, on by default; read in Capacitor 8.6.3's source), so `capacitor.config.json` turns that off and `check-app.sh` checks it. A tap goes to the page if one is listening (`hasListeners("tap")`), else it waits for `openedFrom()`, which gives it once. `followTaps` (`src/native/diagnostics.ts`) listens first, then asks, so none falls between.
- **The address a tap goes to** is `url`, beside `aps` in the payload (`apple.ts`). Only one starting with `/` (not `//`) is taken; anything else opens the app on Today.
- **Shown while the app is open**: `willPresent` answers banner, list, sound and badge.
- **The push address** comes to the app delegate (`didRegisterForRemoteNotificationsWithDeviceToken`), not to the plugin, so `Push` keeps the calls waiting for it and answers them all. It is the token's bytes as lower-case hex.
- **Entitlements**: `App.entitlements` has `aps-environment` = `production`, set as `CODE_SIGN_ENTITLEMENTS` for Release only. The signed build is an App Store Connect one, whose profile carries production; Debug (never built here) would need `development`. `release.sh` warns, without failing, if the signed app's value isn't production (the `codesign` call hasn't been tried on the runner yet).

## Apple push (ticket 05)

- **What is sent** is `amplify/functions/notify/apple.ts`, for the script now and the notify function in ticket 07. Apple's reference: https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
- **Tags**: Apple's `apns-collapse-id` is at most 64 bytes. Today's tags fit except an event's (`event:<id>`: an Outlook id holds its UID, often over 100 characters; a Google id holds its calendar's id, such as a holiday calendar's) and a build's (`build:<app>:<branch>`, with a long branch name). `appleTag` keeps a tag that fits and turns a longer one into its kind, `#` and the base64url SHA-256 of the whole tag (at most 64 bytes), so a newer notification about the same thing still replaces the older one. A shortened tag has no `:`, so it can't equal one that was kept.
- **Badge**: the payload's `badge` sets the number outright; 0 clears it. The app sets it with `setBadgeCount` (iOS 16 and later).
- **Expiry**: `apns-expiration` is a time (seconds since 1970), not a length: now plus 15 minutes, as web push's `TTL` of 900.
- **Which push service a TestFlight build uses**: production (`api.push.apple.com`), as Apple documents for distribution-signed builds and as the entitlement says. **Not yet seen on the phone**: ticket 06 confirms it with the script (an address refused with `BadDeviceToken` on production would mean otherwise; `--sandbox` tries the other).
- **Apple's answers**: 200 accepted; 410 `Unregistered`, gone (forget the device); 403 `InvalidProviderToken`, `ExpiredProviderToken` or `MissingProviderToken`, the key refused; 400 `BadDeviceToken` or `DeviceTokenNotForTopic`, the address refused, which can mean an address for the other service and so isn't treated as gone. Anything else is a failure in Apple's own words.
- **Tried from here (Linux) against Apple's sandbox** with a made-up key and IDs: the HTTP/2 call works and Apple answers `403 InvalidProviderToken`, which the script words as "Key refused". Nothing was tried with a real key or phone.
- **The provider token** is an ES256 JWT (`appleProviderToken`); Apple accepts one for up to an hour and refuses new ones made more often than every 20 minutes (`TooManyProviderTokenUpdates`), so ticket 07's sender should make one per run, or keep one for about 20 to 50 minutes, not one per notification.
- **Payload size**: Apple's limit is 4 KB. Today's notifications are far below it (a briefing's title is the longest part); nothing shortens them yet.
