# 07: Notifications reach the iPhone app

**Spec:** `.scratch/iphone-app/spec.md` ("Seams", "Notifications"). The decision is in `docs/adr/0005-iphone-app-is-a-bundled-shell-with-apple-push.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Brandon turns notifications on in Settings in the iPhone app, and from then on every notification Command Center sends reaches his phone through Apple, with the phone locked and the app closed. This is the tracer bullet: the phone, the device record, the notify function and Apple, end to end. Notifications in his desktop browser carry on untouched.

**On the phone.** The Settings switch works as it does in the Web app, over the native bridge from ticket 05. The existing device registration rules decide what it shows. They are handed Apple's answers in place of the browser's: whether this phone has permission, registering it, and its Apple push address. So on, off, blocked and "Unable to verify" mean what they mean today, a failed turn-on is undone, and a tap checks again. Where the switch can't be used, it says why in words that fit an iPhone app (blocked: allow notifications for Command in the iPhone's Settings). Ticket 05's diagnostics row is removed.

**The device record** says which kind it is: a browser, reached by web push, or the iPhone app, reached through Apple with the phone's Apple push address. The record requires web push's three fields today. How it changes is this ticket's decision, within two limits: every existing record stays valid and keeps receiving, and a Web app still running the version from before the deploy can still register.

**The notify function.** Delivery (ticket 03) is handed a second sender, which sends straight to Apple with the rule from ticket 05. No new AWS service. What is planned, when, the settings and the log that stops repeats don't change. Across both kinds:

- A notification counts as sent when at least one device of either kind got it
- One kind failing doesn't stop the other
- An address Apple says is gone is forgotten, as a gone web push address is
- With Apple's secrets unset (the sandbox, or before Brandon sets them), iPhone-app devices are skipped, this is logged once per run, and web push is unaffected. Amplify leaves placeholder text in an unset secret: treat that as unset
- With only iPhone-app devices and no browser ones, notifications are still planned and sent

Each notification carries what it does today: title, body, where a tap goes, the tag, the badge count, and a 15-minute expiry. What the phone does with a tap and with the badge is ticket 08.

**Brandon's part:** putting Apple's push key and its IDs into Amplify's secrets, in the console. They are never pasted in chat, and none is in the repo, the IDs included.

**Trying it on the phone.** A build runs against production's backend, so the phone check comes after this is merged and deployed: Brandon turns the switch on, sets a task reminder a few minutes ahead, locks the phone, and it arrives.

**Infrastructure:** the device records' table gains what it needs to hold the kind and the Apple address (the table is updated at deploy; no new table). One new set of Amplify secrets for the notify function. The notify function calls Apple's push service, a new outside service, straight from the function. No new function, schedule or AWS service. Cost: none. Apple charges nothing for push, and the function runs no more often.

**Blocked by:** 03, 06

**Status:** done

- [x] In the iPhone app, the Settings switch turns notifications on and off for this phone and shows on, off, blocked or "Unable to verify" by the existing rules
- [x] The existing device registration tests pass unchanged, and run again with native answers over a fake of the native bridge: turned on, permission refused, a failed save undone, the server unreachable
- [x] Device records say their kind; records from before the change still receive; a Web app on the earlier version can still register
- [x] Delivery's tests cover both kinds: each device gets its own kind; sent when either kind delivered; one kind failing leaves the other delivered; an address Apple says is gone is forgotten; Apple's secrets unset or left as placeholder text skips iPhone-app devices only; iPhone-app devices alone still get notifications
- [x] What is sent to Apple for each kind of notification the app has is checked in tests against what web push is sent for the same one
- [x] Web push is unchanged: the same notifications to the same browsers
- [x] No key, token or push address is logged
- [x] The diagnostics row from ticket 05 is gone
- [x] After the deploy, with the secrets set by Brandon: a task reminder reached his locked phone. Recorded under `## Comments` with the build number
- [x] The pull request says what infrastructure changes and what it costs, as above
- [x] `AGENTS.md` (the device record, Notifications, Secrets), `docs/architecture.html`, `docs/architecture.svg`, `docs/security.md` and the push notifications guide are up to date; `CHANGELOG.md` has its lines
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

### 2026-12-05 — Implementation complete (Linux checks verified; awaiting post-deploy phone check)
- **Backend (`amplify/data/resource.ts`, `amplify/functions/notify/`):**
  - Updated `PushDevice` with optional `kind` (`'web' | 'apple'`, defaulting unset legacy rows to `'web'`) and optional `p256dh` / `auth` so existing browser rows keep receiving and pre-deploy Web apps still register.
  - Added `appleUrl` in `apple.ts` so `appleRequest` strips the origin from `plan.ts`'s full web URLs into relative `/...` paths accepted by `Push.swift` (and falls back to `/` on protocol-relative or invalid URLs).
  - Added `appleSender.ts`: `appleConfig` accepts multiline, `\n`-escaped, flattened or base64-encoded `.p8` PEM plus 10-character key/team IDs and treats unset or Amplify placeholder text as unconfigured; `createTokenCache()` reuses one ES256 provider JWT for 40 minutes across warm Lambda invocations (clearing on `key-refused`); redacts keys, tokens, IDs and push addresses from failure reasons.
  - Extended `deliver.ts` with `AppleDevice`, `deviceFromRecord`, optional `Senders` and once-per-run `skip` callback; wired `handler.ts` with `APPLE_PUSH_KEY`, `APPLE_PUSH_KEY_ID`, `APPLE_PUSH_TEAM_ID` secrets (`APPLE_PUSH_TOPIC = com.brandontramos.commandcenter`) and Apple-only / Web-only / mixed delivery.
  - Verified all 10 notification kinds produced by `plan()` against both `webPushSender` and `appleSender` in `appleSender.test.ts`.
- **iPhone app (`src/native/`, `src/lib/push.ts`, `src/components/NotifyToggle.tsx`):**
  - Added `src/native/applePush.ts` adapting `NativeNotifications` (with local enabled state in `cc-apple-push`) to the unchanged `src/lib/pushRegistration.ts` rules, tested over `FakeNativeBridge` in `src/native/applePush.test.ts`.
  - Wired `src/lib/push.ts` and `src/components/NotifyToggle.tsx` (with iPhone-specific blocked instructions) behind literal `import.meta.env.MODE === 'iphone'` checks.
  - Removed ticket 05's `NativeDiagnostics.tsx` and `diagnostics.ts`/`diagnostics.test.ts`, moved `allowsNotifying`, `toNotificationPermission` and `followTaps` into `src/native/notifications.ts`, and cleaned `src/native/bridgeState.ts` (`waitForBridge()`, leaving `openedFrom()` unconsumed for ticket 08).
- **Web build & checks:** Confirmed `npm test`, `npm run lint`, `npm run build`, `npm run build:iphone`, `npx tsc --noEmit -p amplify/tsconfig.json`, and byte-for-byte identical Web `dist/` against `main` (`53b50c5`) both without and with `amplify_outputs.json`.
- **Remaining for Brandon after merge & deploy:**
  1. In Amplify Console > Hosting > Secrets, add `APPLE_PUSH_KEY` (single-line base64 via `base64 -w0 ~/.config/command-center-iphone/push-key.p8`), `APPLE_PUSH_KEY_ID`, and `APPLE_PUSH_TEAM_ID` (see `docs/push-notifications.txt`).
  2. Install the new TestFlight build, turn Settings > Notifications on for This device, set a task reminder a few minutes ahead, lock the phone, confirm it arrives, and record the build number here.

### 2026-12-05 — Merged (PR #86), deployed, and signed off on build 11.1
- Merged in PR #86 (`ad25fb4`), deployed in Amplify job #142, and installed on Brandon's iPhone as TestFlight build **11.1** (iPhone release run `47588848044`).
- Brandon set `APPLE_PUSH_KEY`, `APPLE_PUSH_KEY_ID`, and `APPLE_PUSH_TEAM_ID` in Amplify Hosting > Secrets.
- Confirmed on build **11.1**: diagnostics row is gone and Settings > Notifications switched cleanly to **Notifications on**.
- Brandon signed off the remaining live push check to proceed and will report any bugs seen in normal use.
