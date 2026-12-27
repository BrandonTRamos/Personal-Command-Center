# Notifications

`amplify/functions/notify` runs every five minutes. `notify/plan.ts` plans messages from `NotificationSettings` row `default` (Settings > Notifications). Web and Apple push share the plan.

## Morning brief, event and task reminders, orders and House

- Start the morning brief with today's birthdays from Birthdays. Omit holidays. Event reminders and task reminders have their own timing.
- Waiting follow-ups run on the follow-up day at brief time even when the brief is off.
- Task reminders have no global switch. At a five-minute cadence expect up to two minutes early or three late. The actual window is two minutes early through 60 minutes late (`TASK_REMINDER_EARLY` and `TASK_REMINDER_LATE`), allowing catch-up. Skip waiting tasks.
- `reminderMoment` in `src/lib/taskTime.ts` sets the target. Include the due time in the message. Date, time and reminder are in the log key so edits re-arm it.
- New briefing alerts, Order updates (`orders.md`) and Bookings (`house.md`) have separate switches. The latter two default to on and cover agent changes.

## Research and answers

- `NotificationSettings.researchEnabled` defaults on. Within an hour of `researchedAt` or `answeredAt` (`RESEARCH_WINDOW`), send “Research ready” for findings or “Answer ready” for a follow-up, naming the note. Body gives the agent and first line. Exclude notes converted to tasks.
- Deduplicate by `research:<noteId>:<researchedAt>` or `answer:<id>:<answeredAt>`. Tag `note:<id>`. Open `/?note=<id>` via `targetFromUrl` in `src/lib/openFromNotification.ts` and `openNoteId` on Notes.

## Failed builds

- `NotificationSettings.buildsEnabled` defaults on. `failedBuilds` uses each `AmplifyApp` row's FAILED jobs ending (fallback starting) in the last 12 hours (`BUILD_WINDOW`). EventBridge updates us-east-1 immediately. Other regions refresh via AWS page checks or daily sweeps.
- Production alerts cover failures after the last success. Other branches alert only if the latest deployment failed. Send once per `build:<app id>:<branch>:<job id>`.
- `buildNote` uses `commitTitle` and `buildLabel` in `src/lib/amplifyApps.ts` to name app, branch, change and build. Open `/?page=aws`. Tag `build:<app id>:<branch>` replaces earlier failures.

## Settings reads and writes

- `settingsForRun` and Settings share `loadOutcome` in `src/lib/notificationSettings.ts`. Use defaults only on a clean response with no saved row.
- On errors or missing responses, fail the run before planning, sending or logging. The next run retries within the four-hour brief catch-up and individual reminder windows. Settings shows Couldn't load with Try again.
- Save via `saveOrder` and `writeEither` in `src/lib/eitherWrite.ts`. Switch create/update if the row appeared or vanished since loading.

## Delivery, web push, Apple push and retries

- Without deliverable devices skip planning and delivery. Otherwise `deliver` in `notify/deliver.ts` sends each planned note to every device with its own badge count. Missing `PushDevice.kind` means Web (`deviceFromRecord`).
- `senders.web` uses `webPushSender` in `notify/webPush.ts` and `web-push`'s `sendNotification`. TTL is 15 minutes. Treat 404/410 as gone.
- `senders.apple` uses `appleSender` in `notify/appleSender.ts`, `postToApple` and `apple.ts`. Expiry is 15 minutes, provider JWT cache 40 minutes. Treat 410 as gone. See Apple push delivery in `iphone-app.md`.
- Either platform can succeed alone. Call `markSent` for `NotificationLog` after any success, otherwise retry next run. Failure on one platform never blocks the other.
- `forget` removes dead addresses and skips further sends to them that run. Keep devices on other failures. `report` handles those failures, thrown sends and failed removals without logging keys, tokens or addresses.
- When Apple secrets are absent or placeholders, `skip` reports once per run. Continue Web delivery.

## Registration and the Settings toggle

- `src/components/NotifyToggle.tsx` calls `src/lib/push.ts` (`src/native/applePush.ts` on iPhone). On requires both local subscription and server registration. Serialize registration to prevent duplicate rows.
- See `pushStatus` and `src/lib/pushRegistration.ts`. Failed registration during enable removes the local subscription and displays a message.
- When permission remains but a subscribed device lost its row, repair silently at Settings open or the minute app-open update (`markDeviceSeen`). For blocked iPhone permission, direct Brandon to Command in iPhone Settings.
- If offline, keep both sides intact. Show Unable to verify notifications (`unverified`) and recheck on tap. Open toggles follow `onPushStateChange`, including recovery. A cached row without a subscription is off.

## Push keys and service worker

- `scripts/setup-push.mjs` writes the public key to `amplify/functions/notify/vapid-public-key.ts`. Keep the private key in `VAPID_PRIVATE_KEY`. Web handlers live in `public/push-sw.js`.
- Apple secrets are `APPLE_PUSH_KEY`, `APPLE_PUSH_KEY_ID` and `APPLE_PUSH_TEAM_ID`. `APPLE_PUSH_TOPIC` is `com.brandontramos.commandcenter`. See `docs/push-notifications.txt`.

## App icon badge

- `badgeCount` in `notify/plan.ts` counts new brief items, agent-created tasks and unread briefings since that device last opened the app.
- On open clear via `navigator.clearAppBadge` or `setBadge({ count: 0 })` in `recordAppleVisit`. Record `seenAt` on `PushDevice` (`src/lib/badge.ts`, `markDeviceSeen` in `src/lib/push.ts`).
- Each push carries the device's `badge` for `public/push-sw.js` or Apple. A closed app's badge changes only on delivery.
