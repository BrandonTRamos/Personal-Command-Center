# Personal-Command-Center
Personal Command Center Webapp

- [Grok Bot MCP setup, troubleshooting, and key rotation](docs/connect-grokbot.md)

House tracks the 27-item home-maintenance checklist: one-time import, due dates, recurring schedules, completion history, and archive/restore. Scheduled jobs also appear in Today and Tasks.

For local UI work, `VITE_DEMO=1 npm run dev` uses in-memory demo data even when backend outputs exist. The switch applies only to the development server. Open House and import the checklist to try it.

With that demo server running, `node scripts/maintenance-browser-check.mjs` checks the phone/desktop maintenance workflow. It requires Playwright Chromium (`npx playwright install chromium`).

## Checks

Start with [AGENTS.md](AGENTS.md) for project rules. From the repository root, `node scripts/ref.ts tasks` lists topics and `node scripts/ref.ts tasks:repeat testing:tasks` reads matching sections, even before installing packages.

After `npm run packages`, try `node scripts/map.ts task reminders` for the main files and tests, `node scripts/map.ts src/lib/taskTime.ts` for their structure and imports, or `node scripts/map.ts --find reminderMoment` for exact locations. See [Code navigation](docs/reference/testing.md#code-navigation-and-file-outlines).

Run `npm run format` to fix formatting with the pinned version of Prettier.

The `Checks` job in `.github/workflows/ci.yml` must pass before merging into `main`. It limits `AGENTS.md` to 12 KB and each reference doc line to 1,000 characters. A file named in those docs must exist, and a change to more than notes needs a line in `CHANGELOG.md`. Screens use named colors, not fixed ones. Files can't import each other in a circle, and shared rules (`src/lib/`) and backend code (`amplify/`) can't import the app's screens. Run the same checks locally with `npm run check`. It runs them side by side and prints one line for each that passes, and the errors of each that fails with the path of its full log. Name checks to run only those: `npm run check lint tests`. The list is in `scripts/check.ts`. Run `npm run check:browser` for the required Chromium checks, including data recovery, phone and desktop interaction, layout and the briefing sandbox. See the [testing guide](docs/reference/testing.md#browser-checks-on-pull-requests) for individual checks.

Oxlint checks correctness (accessibility included), suspicious code and performance in the app, backend, scripts and tests. A warning fails `npm run lint` locally and in CI. Keep a finding only with a named rule and a reason immediately above the flagged line, for example `// oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed restarts the subscription to recover list changes missed while disconnected`.

## iPhone app

The iPhone app, Command, is the same web code inside a native shell ([Capacitor](https://capacitorjs.com)), in `ios/`. Its web code is bundled with it, not loaded from the live web app. GitHub's Macs build it by default. [Xcode Cloud setup](docs/iphone/xcode-cloud.md) covers moving the Mac work to Apple, quota fallback and one-time enrollment on a Mac. TestFlight delivers it. Spec: `.scratch/iphone-app/spec.md`; why it's built this way: `docs/adr/0005-iphone-app-is-a-bundled-shell-with-apple-push.md`. Notes for agents: [`docs/iphone/`](docs/iphone/README.md).

```sh
npm run build:iphone   # the web code for the shell, into dist-iphone/
npm run sync:iphone    # the same, then copied into ios/ (works on Linux)
```

- `build:iphone` is `vite build --mode iphone`. It leaves out the service worker, the home-screen install pieces (manifest and icons) and the "new version" banner, and puts the live site's content security policy into the page itself. `npm run build`, the web app's build, is unchanged byte for byte.
- Sync writes `ios/App/CapApp-SPM/Package.swift`, which is committed: after changing a Capacitor package or the minimum iOS version, run `npm run sync:iphone` and commit the result. Pull requests fail if it is out of date. The rest of what sync writes is git-ignored.
- Follow [Dependencies and lockfile](docs/reference/deploy.md#dependencies-and-lockfile) when adding npm packages.
- The Swift is in `ios/App/App/` (Capacitor's start-up and our own notifications plugin), and only the cloud builds compile it. The web code reaches it only through the native bridge (`src/native/`). No npm plugin goes into the signed build.

### Builds

| Workflow | Runs on | Does |
| --- | --- | --- |
| `iphone.yml` | every pull request | Builds the web code. When the pull request changes what the app is compiled from (`ios/`, packages, build settings, `scripts/iphone/`), also compiles the app unsigned and checks it: name, bundle ID, iPhone only, minimum iOS, portrait, icon, the web code and its security policy inside, no service worker, Capacitor's logging off (`scripts/iphone/check-app.sh`). Uses no secrets and no environment. |
| `iphone-push.yml` | daily or push to `main` except a `[skip-cd]` merge | Checks for renewals daily. On push, compares the iPhone app with the last successful main upload and requests a release only when needed. |
| `iphone-release.yml` | request from the push or renewal check, or by hand from `main` or a `t3/*` branch | Signs the app and uploads it to TestFlight. |
| `iphone-web.yml` | called by `iphone.yml` and `iphone-release.yml` | Builds and syncs the web code on Linux, checks the committed native project matches, and hands the result over. |

- **Runner**: `xcode-27`. The images named after macOS stop at Xcode 26, which can't build for iOS 27. It uses the image's default Xcode.
- **Secrets** stay in the `iphone-release` environment, which only `main` and `t3/*` branches can use. The signing jobs run no npm. Never add a `pull_request` trigger to `iphone-release.yml` or expose signing credentials to the other workflows. The [push check](docs/iphone/README.md) uses only GitHub's built-in token.
- **The switch**: signed builds are skipped, not failed, unless the repository variable `IPHONE_RELEASE_READY` is `true`. The setup script sets it last. To turn signed builds off: `gh variable set IPHONE_RELEASE_READY --body false`. Turn them off before deleting or renaming the environment.
- **By hand**: Actions → iPhone release → Run workflow, then choose the branch. GitHub shows that button only once the workflow file is on `main`.
- **Build number**: `<run number>.<attempt>`, so every upload is accepted, re-runs included. Renaming or replacing `iphone-release.yml` starts the count again from 1; if you do that, raise `MARKETING_VERSION` in the Xcode project too.
- **Production's configuration** (`amplify_outputs.json`) isn't committed. It holds no secrets (every visitor to the web app is served it), so `scripts/iphone/fetchProductionOutputs.ts` reads it out of the live web app's scripts without running them, with no AWS access. A pull request's build doesn't need it. A `t3/*` branch is never deployed, so its build uses production's current configuration straight away, and its run warns that the backend wasn't checked against the branch.
- **The wait, on `main`**: each deploy publishes `deployed-commit.txt` (the commit it deployed and its page's fingerprint; `amplify.yml`, served uncached). A signed build from `main` waits, up to 45 minutes, until (`scripts/iphone/deployed.ts`): the deployed commit has the same backend as this one, with nothing between them changing it (`amplify/`, `src/lib`, `src/data`, the package files and the rest of `BACKEND_INPUTS`); the live page is the one that went out with that file; and building the web app from this commit with that configuration gives exactly that page. If the Amplify deploy fails, so does the iPhone build; its message says which check didn't pass.
- **Expiry**: a TestFlight build lasts 90 days, and the daily check requests a renewal after 45 days without a successful main build. **GitHub turns the schedule off after 60 days with no activity in a public repository.** If that happens: Actions → Check iPhone release → Enable workflow (or `gh workflow enable iphone-push.yml`), then run iPhone release manually if needed.

### Setting up signed builds (Brandon, once)

These steps need the Apple Developer Program membership, `gh` signed in as the repo's owner, and OpenSSL. The script walks through each, checks what it's given, and can be run again. Open your browser before starting.

```sh
scripts/iphone/setup.sh
```

1. Accept any pending Apple agreement.
2. Register the bundle ID `com.brandontramos.commandcenter`, with **Push Notifications** ticked (before the profile is made, so the notifications work later needs no new profile).
3. Create the app record, Command Center.
4. The upload key: reuse TinCan's (it works for every app in the account), or make a team App Store Connect API key with the Developer role.
5. The signing certificate: reuse TinCan's key and certificate (preferred, so the account needs no second one), or make a new one from a request the script creates.
6. Create the App Store Connect provisioning profile. The script refuses one without notifications or without that certificate.
7. Add yourself to an internal TestFlight group with automatic distribution.
8. The script creates the `iphone-release` environment, limited to `main` and `t3/*`, and reads the limits back.
9. It puts the six secrets in it: `IPHONE_CERTIFICATE_P12`, `IPHONE_CERTIFICATE_PASSWORD`, `IPHONE_PROVISIONING_PROFILE`, `APP_STORE_CONNECT_KEY`, `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`.
10. Last, it checks everything again and sets `IPHONE_RELEASE_READY` to `true`, then shows the certificate's and profile's expiry dates to record in ticket 04.

The script keeps the key, certificate, profile and API key in `~/.config/command-center-iphone/`, readable only by you. **Back that folder up somewhere private. Never copy it into the repo.** `.gitignore` covers these kinds of file as a safety net.

`ITSAppUsesNonExemptEncryption` is `false` in `Info.plist` (the app only uses exempt encryption, such as HTTPS), so TestFlight doesn't ask about it for each build.

### A test push (Brandon)

Apple's push key and a script that sends one notification straight to the phone, before the notify function sends to it: see "Apple's push key" in [`docs/push-notifications.txt`](docs/push-notifications.txt). In short: make the key once on Apple's developer site and keep it as `~/.config/command-center-iphone/push-key.p8`; in the app, turn on Settings > Notifications, then take the phone's address from the PushDevice table in the AWS console (the `endpoint` of the row whose `kind` is `apple`); then `npx tsx scripts/iphone/send-test-push.ts`.

### Renewing

| What | Lasts | When it runs out |
| --- | --- | --- |
| Signing certificate | Until the date the script shows, normally a year | New builds can't be signed. |
| Provisioning profile | Until the date the script shows; it stops working when its certificate does | New builds can't be signed. |
| API key | Until it is revoked | Builds can't be uploaded. |
| Apple membership | A year | No uploads, and TestFlight stops. |

From 30 days before the certificate expires, each signed build shows a warning. To renew, run `scripts/iphone/setup.sh` again: it keeps whatever is good for another 30 days and walks through replacing the rest. A new certificate always needs a new profile. **When Command signs with TinCan's certificate, renewing it for either app means a new profile for both**: run both apps' setup scripts. Then start a build by hand to check.

To replace the API key (lost, leaked or revoked): revoke it in App Store Connect → Users and Access → Integrations, then run the script again with the new file, key ID and issuer ID.
