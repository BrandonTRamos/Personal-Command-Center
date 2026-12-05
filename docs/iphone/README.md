# iPhone app: notes for agents

What building the iPhone app taught that the code doesn't show. How to build and release it, and Brandon's steps, are in the README ("iPhone app"). Spec: `.scratch/iphone-app/spec.md`; decision: `docs/adr/0005-iphone-app-is-a-bundled-shell-with-apple-push.md`.

This pipeline was adapted from TinCan's (the Podcasts repo, read from its `main`). Its notes cover much that holds here too and isn't repeated: `docs/iphone/capacitor-and-swift.md` (sync on Linux, the lockfile trap, Swift Package Manager, registering plugins in a view controller subclass, adding Swift files and unit tests) and `docs/iphone/builds-and-signing.md` (the runner, signing with no Mac, the keychain on the runner, the upload, why the build waits for the deploy). Read those before changing the workflows, `scripts/iphone/release.sh` or the Xcode project.

## Versions (checked 2026-12-05)

- **Capacitor 8.6.3**, the latest 8.x, as TinCan uses. Capacitor 9.1.0 came out 2026-12-04; it was not taken, to start from what TinCan has proven on this runner and iOS 27. Moving to 9 is its own change: run `npm run sync:iphone`, commit `Package.swift`, and watch the pull request's compile.
- **Runner** `xcode-27` (image 20261123, Xcode 27.1 by default). Swift tools version 6.4 is set in `capacitor.config.json` so sync writes a `Package.swift` that Xcode 27 accepts.
- **Actions** are pinned to commits, at the versions TinCan uses (checkout 6.1.0, setup-node 6.5.0, upload-artifact 7.0.2, download-artifact 8.0.2). Newer majors of checkout and setup-node exist; they were left for a change of their own.

## The web build

- **Byte for byte**: the web app's build is unchanged by this work (all 42 files, against the build before it and against the live site built with production's configuration). What keeps it so: the only change in shared code is `import.meta.env.MODE !== 'iphone'` written out where `<UpdateBanner />` is rendered (`src/App.tsx`, `src/desktop/DesktopApp.tsx`). A shared constant for the same test, in a module of its own, changed the minified web files (and left the banner's code in the iPhone build). Anything later that differs between the two builds (ticket 05's plugins, for one) should follow the same pattern, and be checked with the same comparison: build `main` and the branch with `npm run build` and compare `dist/` file by file.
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

- Copied from TinCan's shell at its ticket 01: `AppDelegate.swift` and `SceneDelegate.swift`, no `Main.storyboard`. TinCan's later view controller subclass (where its plugins are registered) isn't here yet; ticket 05 adds one for its plugin.
- **Launch screen**: `LaunchScreen.storyboard` takes the named colour `LaunchBackground` (light `#F6F6F4`, dark `#111210`, the app's backgrounds). Whether iOS shows the dark one on a phone in dark mode is unproven until the phone shows it.
- **Icon**: the radar (`public/favicon.svg`) rendered at 1024 px, with no transparency (Apple refuses an icon with an alpha channel).
- **No Swift unit tests yet** (no `AppTests` target); TinCan's notes say how to add one when there is Swift to test.
- Not checked here, as there's no Mac: the Swift compiling, `check-app.sh`, signing and upload. The pull request's compile is the first real check.
