# 04: iPhone pipeline skeleton

**Spec:** `.scratch/iphone-app/spec.md` ("Shape", "Security in the shell", "Delivery"). Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Today's Web app, unchanged, opens on Brandon's iPhone as the iPhone app: bundled in a native shell, built and signed in the cloud, delivered through TestFlight. Nothing native yet beyond the shell. Notifications don't work in it, and that is expected.

Follow TinCan's ticket 01 and its notes for agents (the Podcasts repo: `docs/iphone/`, especially the notes on Capacitor and Swift and on builds and signing). They settle most of what this ticket would otherwise have to find out: sync running on Linux, the lockfile trap, signing with no Mac, the runner to use, the keychain on the runner, how the upload works. Start from its workflows and scripts and adapt them. Check its versions and links again before relying on them.

**The iPhone build** of the web code:

- Leaves out the service worker, the home-screen install pieces and the Refresh banner
- Carries the live site's content security policy in the page itself, since hosting headers don't apply to bundled files. Read `docs/security.md` first, and keep briefings as closed off as they are now
- Has Capacitor's logging off
- The Web app's build is byte for byte what it was before this ticket

**The shell**: name Command, bundle ID `com.brandontramos.commandcenter`, the radar icon, a launch screen in the app's background colour, iPhone only, iOS 27 as the minimum, portrait. Notifications are turned on for the bundle ID before its profile is made, so that ticket 05 needs no new profile.

**The pipeline**:

- Every pull request compiles the iPhone app, unsigned, with no secrets
- Signed builds run on a push to `main`, twice a month on a schedule, and when Brandon starts one by hand from `main` or a branch. Never on `pull_request`. A notes-only merge (`[skip-cd]`) makes none
- Signing secrets live in a GitHub environment limited to `main` and a branch pattern, chosen here to fit how branches are named in this repo
- The build takes production's configuration from the live site, and goes ahead only when it matches what is deployed. For that the deploy publishes a small file naming the commit it deployed, as TinCan's does. Ticket 11 uses the same file
- The build number comes from the workflow run
- Nothing Apple-related, and nothing that identifies the Apple account, is committed

**Brandon's part**, walked through by a setup script in the form of TinCan's: a new app in Apple's portal, its bundle ID with notifications on, its profile, and the secrets put into the GitHub environment. Preference: sign with the certificate TinCan already uses. Fallback: a new one. The script is tried with stand-ins before he runs it.

**Infrastructure:** GitHub Actions workflows and one GitHub environment with secrets. One small file more published by each deploy. A new app in Apple's developer account. No AWS resource is added or changed. Cost: none (public-repo runners and TestFlight are free; the developer programme fee is already paid).

**Blocked by:** 02 (the builds are free only once the repo is public)

**Status:** done

- [x] The iPhone build has no service worker, no web app manifest and no Refresh banner, and its page carries the content security policy; tests check each of these on the built files
- [x] The Web app's built files are identical before and after this ticket, apart from the new published file
- [x] A pull request that breaks the Swift goes red, and the log names the file and line
- [x] The unsigned build is checked on the runner: its name, bundle ID, iPhone only, minimum iOS, icon, and that the web code is inside
- [x] A signed build is made from `main` by hand, from a push to `main`, and from a branch; a notes-only merge makes none; a pull request can't reach the signing secrets
- [x] The deploy publishes the commit it deployed, always served fresh, and a signed build waits for or refuses a deploy that doesn't match it
- [x] The setup script was tried with stand-ins, then run by Brandon; the certificate's and profile's expiry dates are recorded under `## Comments`
- [x] Brandon installed a build from TestFlight, opened it, signed in with his authenticator code and saw Today. Recorded under `## Comments` with the build number and the minutes from starting the build to opening it
- [x] Capacitor was added by the repo's rule for dependencies, and Amplify's install still works with the new lockfile
- [x] `README.md` has an iPhone app section: how it is built and released, Brandon's manual steps, and how to renew what expires
- [x] Notes for agents are started under `docs/iphone/`, with what this ticket found that the code doesn't show, and a pointer to TinCan's for the rest
- [x] `AGENTS.md`, `docs/architecture.html`, `docs/architecture.svg` and `docs/security.md` are up to date; `CHANGELOG.md` has its lines
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

### 2026-12-05: built, and what's left for Brandon

Built on `t3/spec5-ticket-04`: the iPhone build (`npm run build:iphone`, `sync:iphone`), the Capacitor project in `ios/` (Command, `com.brandontramos.commandcenter`, radar icon, launch screen in the app's background colour, iPhone only, iOS 27, portrait), the three workflows, `deployed-commit.txt` from `amplify.yml` (served `no-cache`), the wait before a signed build, `scripts/iphone/setup.sh`, and the docs. Capacitor 8.6.3, as TinCan uses (9.1.0 came out the day before; not taken). The environment's branch pattern is `t3/*`, to match how branches are named here.

Verified here: the tests on both builds; the Web app's 42 built files identical to before, and to the live site when built with production's configuration; the lockfile only gains entries and `npm ci` (npm 10) works with it; production's configuration read from the live site; shellcheck and actionlint (only the unknown `xcode-27` label); the setup script against stand-ins for `gh`, `curl` and Apple's files (a full run, a re-run keeping everything, a profile without notifications refused, an extra branch limit, a refused secret, "no" at the end, and a new certificate instead of TinCan's).

Not verifiable without a Mac, so left for the pull request's workflow: the Swift compiling (a red pull request naming the file and line), `check-app.sh` on the runner, the launch screen's named colour. Not verifiable before merging: Amplify's own install with the new lockfile, and the deploy publishing `deployed-commit.txt`.

Left for Brandon, in order:
1. Merge the pull request (the first deploy publishes `deployed-commit.txt`; check `https://main.d2bie18ezxg8tg.amplifyapp.com/deployed-commit.txt`).
2. Run `scripts/iphone/setup.sh` (Apple portal: bundle ID with Push Notifications, app record, profile; reusing TinCan's certificate and upload key if offered; then the GitHub environment, secrets and switch). Record here the certificate's and profile's expiry dates it prints.
3. Start a signed build by hand from `main`, install it from TestFlight, sign in with the authenticator code and see Today. Record the build number and the minutes from starting the build to opening it.
4. Check a build from a push to `main`, one by hand from a `t3/*` branch, and that a `[skip-cd]` merge makes none.
5. Open a throwaway pull request that breaks the Swift, to see it go red with the file and line.

### 2026-12-05: Brandon ran the setup script

Run from the merged `main` (PR #78), with the fixes from `t3/setup-open-url-no-wait` (each step's instructions now show before its page opens; the opener no longer freezes on Linux). It reused TinCan's upload key and signing certificate, registered `com.brandontramos.commandcenter` with Push Notifications, created the app record (named "Command Center BR": "Command Center" is taken on the App Store; the home-screen name is still Command), made the profile, and set the six secrets and `IPHONE_RELEASE_READY`.

- Certificate good until 2027-11-29
- Profile good until 2027-11-29

### 2026-12-05: First signed build, on the phone

- Started by hand from `main` at 20:39 UTC: iPhone release run 2, build **2.1** (commit bb06ae7, PR #78's merge). Web code 1 min, sign and upload 2.5 min.
- The web job's deploy check passed: "Production is this commit, or differs from it in nothing deployed." `deployed-commit.txt` is live, names bb06ae7, and is served with `Cache-Control: no-cache`. The wait and refuse paths are covered by `scripts/iphone/deployed.test.ts`; they haven't been seen on a real run yet.
- Brandon installed it from TestFlight, opened Command, signed in with his authenticator code and saw Today at about 20:56 UTC: **about 17 minutes** from starting the build to opening it.
- PR #78's unsigned compile (iPhone run 47563802467) ran `check-app.sh` on the runner and passed.
- Amplify's `npm ci` with the new lockfile: deploy 138 (PR #78's merge) succeeded.

Still open: a signed build from a push to `main` and from a `t3/*` branch, a `[skip-cd]` merge making none, and a pull request with broken Swift going red.

### 2026-12-05: Builds from a push and a branch; broken Swift goes red

- **Push to `main`**: merging PR #79 started iPhone release run 3 on its own. It didn't wait: the commit differed from the deployed one only in scripts and notes, so the deploy check passed at once. Build 3.1 reached TestFlight about 4 minutes after the merge.
- **A `t3/*` branch by hand**: run 4, from the throwaway branch `t3/iphone-branch-build-check` (identical to `main`), signed and uploaded as build 4.1. Its log and summary carry the "Backend not checked" warning. Branch deleted.
- **Broken Swift in a pull request**: throwaway draft PR #80 added a type error to `Push.swift`. The iPhone check's Compile (unsigned) job failed with `ios/App/App/Push.swift:11:35: error: cannot convert value of type 'String' to specified type 'Int'`. No signed build ran for it. PR closed and branch deleted.

Left: a notes-only `[skip-cd]` merge makes no signed build.

### 2026-12-05: The `[skip-cd]` check

PR #81 was merged from GitHub's merge box without the tag (the title line wasn't edited), so it deployed (Amplify build 140) and made a signed build (run 5): harmless, the same app. This PR is notes-only and was merged from the terminal with `gh pr merge --subject "… [skip-cd]" --body ""` to check that a tagged merge makes neither. Its result is recorded in the next PR that touches this ticket.

### 2026-12-05: `[skip-cd]` checked, and a fix it showed up

PR #82 (notes only) was merged from the terminal with a `[skip-cd]` subject: no Amplify build, and its iPhone release run (6) was skipped. But that skipped run cancelled run 5, PR #81's build, still in progress: the workflow-level concurrency group took in runs whose jobs were all skipped. So a notes-only merge soon after a real one could have stopped the real one's build reaching TestFlight. Fixed by moving the concurrency groups onto the two jobs (`t3/iphone-release-concurrency`), which a skipped run never starts. A pull request can't reach the signing secrets: `iphone.yml` names no secret or environment, and throwaway PR #80 ran no signed build. Every box an agent can check is now ticked.

### 2026-12-05: done (agent)

Every box is ticked: Brandon's setup, signed builds to TestFlight from a push to `main`, by hand and from a `t3/*` branch, the deploy check, a broken Swift change going red (PR #80), `[skip-cd]` merges starting no build, and a skipped release run no longer cancelling a running one (PR #83).
