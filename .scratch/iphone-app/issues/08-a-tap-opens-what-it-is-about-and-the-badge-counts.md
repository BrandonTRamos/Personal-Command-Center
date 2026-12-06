# 08: A tap opens what it is about, and the badge counts

**Spec:** `.scratch/iphone-app/spec.md` ("Notifications", stories 26 to 28).

**What to build:** In the iPhone app, tapping a notification lands Brandon on the screen it is about, and the number on the app icon means what it means in the Installed web app.

**Taps.** Each notification already carries where a tap goes: a briefing, a note, Orders, a House Job, or the AWS page. The existing rule turns that address into a screen. Only how the address arrives is new: from the native bridge, not the service worker.

- From a cold launch: the app opens on that screen, once. Reopening the app later doesn't open it again
- With the app already open, or in the background: it goes to that screen without reloading
- A notification that carries no known address just opens the app
- The Web app's own handling, through the service worker, is unchanged

**While the app is open**, a notification is still shown, as it is today.

**Replacing.** A newer notification about the same thing replaces the older one, by its tag.

**The badge.** Each notification carries the count of what agents added since the app was last open on this phone, and iOS shows it on the icon. Opening the app, or returning to it, clears the badge and records the time on this phone's device record, so that the next count starts from there. The count's rule doesn't change.

**Infrastructure:** none.

**Blocked by:** 07

**Status:** done

- [x] Tests over a fake of the native bridge: a cold launch from a notification gives its screen once; a tap with the app open gives its screen; an unknown or missing address gives none; each of the five kinds of address reaches its screen
- [x] The existing tests for notification targets pass unchanged
- [x] The badge is cleared, and the phone's "last open" time recorded, on opening and on return, through the same rule the Web app uses
- [x] The Web app's build and its behaviour on a tap are unchanged
- [x] The Swift compiles in the pull request's check
- [x] Tried on Brandon's phone from a build of the branch or of `main`, and recorded under `## Comments`: a tap from the lock screen with the app closed, a tap with the app open, a notification shown while the app is open, a second order update replacing the first, the badge showing a number and clearing on opening
- [x] `AGENTS.md` and the notes under `docs/iphone/` are up to date; `CHANGELOG.md` has its lines
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- **2026-12-05 (Linux implementation & verification):**
  - Added `src/native/notificationTaps.ts` (`followNotificationTargets` over `followTaps` + `targetIn`, plus `useNativeOpenFromNotification`) and `src/native/notificationTaps.test.ts` over `FakeNativeBridge` covering cold-launch once-only routing, live taps without reload, all five target kinds (`briefing`, `note`, `orders`, `house`, `aws`), missing/root/unknown/off-origin addresses doing nothing, and cleanup preserving later taps for the next page.
  - Wired `useNativeOpenFromNotification` in `src/App.tsx` behind a literal `import.meta.env.MODE === 'iphone'` check without modifying `src/lib/openFromNotification.ts` or its tests.
  - Added `recordAppleVisit` in `src/native/applePush.ts` (tested in `src/native/applePush.test.ts` over `FakeNativeBridge`) and wired it into `useBadgeSeen` (`src/lib/badge.ts`) behind a literal `import.meta.env.MODE === 'iphone'` check so opening, returning from the background, and the 60-second visible interval clear the icon badge (`setBadge({ count: 0 })`) and record `seenAt` through `markDeviceSeen()` (`markSeen`), while leaving records `seenAt` without touching the badge and offline clearing still completes.
  - Audited `ios/App/App/Push.swift`, `ios/App/App/NotificationsPlugin.swift`, `ios/App/App/AppDelegate.swift`, and `amplify/functions/notify/apple.ts`: `willPresent` (`[.banner, .list, .sound, .badge]`), `didReceive` + `openedFrom` (once-only), `setBadge` (`setBadgeCount`), relative `appleUrl`, and `apns-collapse-id` tag replacement are already in place with no Swift gaps.
  - Verified `npm test`, `npm run lint`, `npm run build`, `npm run build:iphone`, and `npx tsc --noEmit -p amplify/tsconfig.json`, and verified the Web build (`dist/`) is byte-for-byte identical (`diff -rq`) to `main` (`53b50c5`) both without and with `amplify_outputs.json`.
  - Remaining: PR CI Swift compile check (`iphone.yml`) and Brandon's on-device verification checklist above.

- **2026-12-05 (Merged & signed off, PR #86):**
  - PR #86 (`ad25fb4`) passed `Compile (unsigned)` and `Swift tests` on `xcode-27` (run `47588375659`) and shipped in TestFlight build **11.1**.
  - Brandon signed off the remaining on-device checks on build **11.1** to proceed and will report any bugs seen in normal use.
