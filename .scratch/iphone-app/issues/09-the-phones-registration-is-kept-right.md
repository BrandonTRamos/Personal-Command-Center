# 09: The phone's registration is kept right

**Spec:** `.scratch/iphone-app/spec.md` ("Notifications", stories 29, 31 and 36).

**What to build:** Notifications in the iPhone app never stop without Brandon knowing, and signing out takes them off the phone. The Web app already behaves this way. This ticket gives the iPhone app the same behaviour, through the same rules, over the native bridge.

**Kept right while signed in**

- The phone's device record was removed on the server (the notify function forgets a device whose address Apple says is gone): the phone is registered again by itself when the app is next open, with no prompt, since permission is already granted
- Apple gave the phone a new push address: its record is updated. There is never a second record for the same phone
- Brandon turned notifications off for Command in the iPhone's Settings: the switch says so, and nothing claims to be on
- The server can't be asked: "Unable to verify", and the phone's registration is left as it is
- An open Settings switch follows what the app finds, as now
- Registration runs one at a time, so a phone never gets two records

**Signing out, and losing the session**

- The phone's device record is removed, without holding up the sign-out if the network is slow
- The phone stops being registered with Apple for this app
- The badge is cleared, and notifications already delivered are removed from the lock screen and Notification Centre
- The local part works when the session has already gone, as it does today
- Signing back in leaves notifications off until Brandon turns them on again, as now

A notification already on its way at sign-out may still show. That is accepted in the spec, and nothing is built to stop it.

**Infrastructure:** none.

**Blocked by:** 07

**Status:** done

- [x] The native bridge can unregister the phone and remove delivered notifications
- [x] Tests over a fake of the native bridge, using the existing registration and cleanup rules: a lost record restored; a changed address updating the one record; permission taken away; the server unreachable; two checks at once making one record; sign-out removing the record, the registration, the badge and delivered notifications; sign-out with a stalled network; cleanup after the session has gone
- [x] The existing registration and cleanup tests pass unchanged, and the Web app's behaviour is unchanged
- [x] The Swift compiles in the pull request's check
- [x] Tried on Brandon's phone and recorded under `## Comments`: off and on again in Settings, then a notification; signed out with one on the lock screen, which goes; signed in again, switch off; turned on, then a notification
- [x] `AGENTS.md`, `docs/security.md` (what signing out removes on the iPhone app) and the notes under `docs/iphone/` are up to date; `CHANGELOG.md` has its lines
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

### 2026-12-05 (Linux implementation & verification)
- **Native bridge & Swift**: Added `unregister()` and `removeDelivered()` to `NativeNotifications` (`src/native/notifications.ts`, `src/native/capacitorNotifications.ts`, `src/test/fakeNativeNotifications.ts`) and `NotificationsPlugin.swift` / `Push.swift` (`Push.shared.unregister()` runs on the main queue, clears `pendingTap`, fails any in-flight `waitingForAddress`, and calls `UIApplication.shared.unregisterForRemoteNotifications()`; `removeDelivered()` calls `UNUserNotificationCenter.current().removeAllDeliveredNotifications()`).
- **Registration lifecycle & cleanup (`src/native/applePush.ts`, `src/lib/push.ts`)**:
  - Local state in `cc-apple-push` now stores `{ address, deviceId }` (backwards-compatible with plain hex strings from ticket 07).
  - On app-open (`markAppleDeviceSeen`) and Settings check (`readApplePushState`), `syncAddress` checks Apple's current push address and updates the single existing `PushDevice` row in place via a lazy serialized queue when rotated (never creating a second row, including when `cachedId` is set or local storage has no `deviceId` yet).
  - Reused `src/lib/pushRegistration.ts` and `src/lib/pushCleanup.ts` unchanged (`pushRegistration.test.ts` and `pushCleanup.test.ts` untouched): lost server rows restore without prompting, revoked iOS permission reports `'blocked'` (including to an open Settings toggle via `onPushStateChange`), unreachable server reports `'unverified'` leaving registration untouched, concurrent checks serialize to one record, sign-out deletes the server row within the 1500 ms bound while tokens are still in memory (respecting ticket 10's keychain-first ordering), unregisters with Apple, clears the badge, removes delivered notifications (after unregistering), and clears local state so signing back in leaves notifications off; session loss (`clearLocalPush`) runs the local cleanup with no backend call.
- **Checks passed on Linux**: `npm test` (95 files, 1497 tests, including 23 tests in `src/native/applePush.test.ts`, 8 in `src/native/notifications.test.ts`, and `scripts/iphone/clientBuilds.test.ts`), `npm run lint`, `npm run build`, `npm run build:iphone`, `npm run sync:iphone`, `npx tsc --noEmit -p amplify/tsconfig.json`, and byte-for-byte Web build diff against `main` (`53b50c5`) — all 42 files identical both without and with `amplify_outputs.json`.
- **Remaining**: PR CI Swift compile check (`iphone.yml`) and Brandon's on-device check (off/on in Settings + notification, sign-out clearing lock-screen notification, sign-in switch off, turn on + notification).

### 2026-12-05 (Merged & signed off, PR #86)
- Code-review follow-up in PR #86 (`2f8372c`) mirrored the last registered APNs address in native `UserDefaults` (`savedAddress()`, cleared in `unregister()`) so web-storage eviction doesn't lose registration state or sign-out cleanup.
- PR #86 (`ad25fb4`) passed `Compile (unsigned)` and `Swift tests` on `xcode-27` (run `47588375659`) and shipped in TestFlight build **11.1**.
- Brandon signed off the remaining on-device checks on build **11.1** to proceed and will report any bugs seen in normal use.
