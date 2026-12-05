# 05: A test push from a script

**Spec:** `.scratch/iphone-app/spec.md` ("Seams", "Notifications", "Order of work" step 3).

**What to build:** A spike. One notification, sent by hand from Brandon's machine, can reach the iPhone app, so that ticket 06 can try Apple push on his phone before the notify function is touched.

**On the phone**, a first cut of the native notifications code, our own Swift, reached only through the **native bridge**. This ticket starts the bridge with its first part. The part can:

- Ask for permission to notify, and say what the answer was
- Give the phone's Apple push address
- Say which notification the app was opened from, on a cold launch and when it was already open, as the address a tap goes to
- Set and clear the number on the app icon

A plain diagnostics row in Settings, in the iPhone app only, uses it: a button to ask for permission, the phone's address with Copy, the last tap's address, and whether the browser cache that saved briefings use exists inside the shell. It is there for the gate. Ticket 07 removes it.

**On Brandon's machine**, a script sends one notification straight to Apple. It asks for the phone's address, where Apple's push key is kept, and the IDs that go with it. It takes a title, a body, a tap address, a tag and a badge number. It saves nothing and prints no key. Nothing Apple-related is committed.

The rule that builds what is sent to Apple (the notification, its tag, its expiry, its badge) is written here as a pure rule with tests, and the script uses it. Ticket 07's sender reuses it. Apple limits the tag to 64 bytes: check today's tags against that, and if any can be longer, shorten them the same way every time, so that a newer notification still replaces the older one.

Brandon makes Apple's push key in the portal. Its file can be downloaded only once. The steps, and how to renew or replace it, go in the push notifications guide.

Follow TinCan's notes on adding a Swift plugin and adding to the native bridge. No npm plugin goes into the signed build.

**Infrastructure:** none in AWS. One push key in Apple's developer account, kept by Brandon. Cost: none.

**Blocked by:** 04

**Status:** done

- [x] The native bridge exists as one interface with a notifications part, and nothing else in the app touches native code
- [x] The diagnostics row shows in the iPhone app only, and the Web app's build is unchanged
- [x] The rule for what is sent to Apple has tests: title, body, tap address, tag, badge, a 15-minute expiry, and a tag longer than Apple allows
- [x] The script sends a notification to an address given to it, reports what Apple answered in plain words (accepted, address gone, key refused), and leaves nothing behind
- [x] No token, key or push address is written to a log or committed, and the tests check that the rule's output carries none it wasn't given
- [x] The Swift compiles in the pull request's check
- [x] The push notifications guide says how the key is made, where Brandon keeps it, and how to replace it
- [x] The notes under `docs/iphone/` say what was found: which of Apple's push services a TestFlight build uses, and anything about tags, badges or taps that the docs didn't say
- [x] `AGENTS.md` describes the native bridge; `CHANGELOG.md` has a line under Behind the scenes
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

### 2026-12-05: built (agent), branch `t3/spec5-ticket-05`

What was done and checked here (Linux, no Mac, no phone):
- The native bridge (`src/native/bridge.ts`) with its notifications part (`notifications.ts`, `capacitorNotifications.ts`, `capacitorBridge.ts`) and a fake (`src/test/fakeNativeBridge.ts`). `main.tsx` connects it in the iPhone build only (`src/native/connected.ts`). Our own Swift: `Push.swift`, `NotificationsPlugin.swift`, `CommandViewController.swift`, `AppDelegate.swift` (the notification centre's delegate from launch), `App.entitlements` (`aps-environment` production, Release). Capacitor's own notification handling is off (`capacitor.config.json`), checked by `check-app.sh`.
- The diagnostics section in Settings, iPhone build only: Ask to notify, the push address with Copy, the last tap, Clear badge, the briefing cache line. Seen in a browser from the iPhone build (no native code there, so it says Unknown), both themes. The Web build is byte for byte the same: all 42 files, without and with production-like `amplify_outputs.json`. `clientBuilds.test.ts` also checks the Web build has no native code and no diagnostics row.
- What is sent to Apple: `amplify/functions/notify/apple.ts`, with tests (title, body, tap address, tag, badge, 15-minute expiry, nothing it wasn't given, tags over 64 bytes shortened the same way every time, the provider token, Apple's answers). Today's tags that can pass 64 bytes: events (Outlook and Google ids) and builds (long branch names).
- `scripts/iphone/send-test-push.ts`: run against Apple's sandbox with a made-up key and IDs, it reached Apple over HTTP/2 and printed "Key refused (403 InvalidProviderToken)…". A bad address and an unreadable key are refused before anything is sent. It saves nothing and prints no key, token or address. Not ticked: "accepted" and "address gone" were only checked in the tests, never with a real key.

Left for Brandon and the pull request:
- The Swift compiling: the pull request's "Compile (unsigned)" check is its first compile.
- The push key: make it and keep it as the guide says (`docs/push-notifications.txt`, "Apple's push key").
- Which push service a TestFlight build uses: expected to be production (the docs and the entitlement say so), confirmed only when the script's notification arrives (ticket 06). Then tick the `docs/iphone/` box.
- Whether the signed build's entitlement is production: `release.sh` now warns if not; look for "ok: push is signed for production" in the signed build's log.

### 2026-12-05: the Swift compiles (agent)

- Pull request #78's iPhone workflow (run 47562472835) compiled this ticket's Swift, unsigned, on the `xcode-27` runner, with no errors.
- Review fixes (branch `t3/spec5-review-fixes`): `src/native/connected.ts` is now `src/native/bridgeState.ts`, with tests; the diagnostics row's fallbacks moved into `src/native/diagnostics.ts`, with tests; `apple.ts` takes its 15-minute expiry from `pushExpiry.ts`, shared with web push.

### 2026-12-05: the test push reached the phone (agent, with Brandon)

- Brandon made Apple's push key and keeps it as the guide says. He tapped Ask to notify in the TestFlight build's diagnostics row and allowed it.
- `npx tsx scripts/iphone/send-test-push.ts`, run on Brandon's machine on Apple's production service: "Accepted: Apple will deliver it to the phone." The notification arrived on the phone with its title, body and badge. So a TestFlight build uses the production service, as expected; `docs/iphone/README.md` says so.
- The signed build's log (iPhone release run 47570341862) says "ok: push is signed for production".
- The script saved nothing and printed no key, token or address. Nothing found about tags, badges or taps that the docs didn't say; the tap, the cold launch and the badge clearing are tried in ticket 06.
