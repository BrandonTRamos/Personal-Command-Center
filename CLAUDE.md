# Command Center

Personal PWA for Brandon (single user): a daily brief, Google Calendar view, and tasks.

## Stack
Diagrams: `docs/architecture.svg` (static) and `docs/architecture.html` (interactive: pick a feature to see which parts it uses, or a part to see its features; open it in a browser).
- Vite + React + TypeScript, with `vite-plugin-pwa` for the service worker and manifest
- AWS Amplify Gen 2 for hosting and backend (`/amplify`)
- Auth: Cognito via `defineAuth`, single user
- Data: `defineData` (AppSync + DynamoDB)
  - `Task`: title, due, optional dueTime and reminder (remindBefore minutes / remindAt time), done, source (e.g. "Inbox agent"), optional category (free-form, one per task), optional repeat rule, optional waiting state (waitingSince, waitingOn, followUp)
  - `Summary`: date, source, text (agent-written brief items), optional links, snoozedUntil, taskId

## Deploy and operations
- Production: Amplify app `d2bie18ezxg8tg`, branch `main`, region `us-east-1`, https://main.d2bie18ezxg8tg.amplifyapp.com. Every push to `main` runs `amplify.yml`: `npm ci`, `npm test`, `ampx pipeline-deploy` (backend), then `npm run build` (app). A failing test stops the deploy.
- Every deploy adds its changes to `CHANGELOG.md` (see Working preferences).
- Check a build: `aws amplify list-jobs --app-id d2bie18ezxg8tg --branch-name main --region us-east-1 --max-items 3`. A deploy takes about 5–20 minutes (longer when tables change). App changes reach devices only after the user taps Refresh on the update banner.
- Production outputs (MCP URL, agent keys table): `npx ampx generate outputs --app-id d2bie18ezxg8tg --branch main --format json --out-dir /tmp/prod-outputs`. `amplify_outputs.json` is gitignored; without it the app runs in demo mode.
- Dependencies: Amplify builds with Node 22 / npm 10, and an npm 11 lockfile breaks its `npm ci`. Add packages with `npx -y npm@10 install <pkg> --package-lock-only`, then `npx -y npm@10 ci`, and check with `npx -y npm@10 ci --dry-run`. Make sure the lockfile diff only adds entries.
- Secrets (Amplify console > Hosting > Secrets; never ask the user to paste them in chat): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `VAPID_PRIVATE_KEY`. The sandbox has the Google ones only.
- Type-checking functions locally needs `.amplify/generated/env/<function>.ts` (written by `npx ampx sandbox`; gitignored). A copy of another function's file works as a stand-in.
- Hosting: rewrite `/<*>` → `/index.html` (200); `Cache-Control: no-cache` on `sw.js` and `index.html`.
- Amplify connects to GitHub through the Amplify GitHub App (migrated from a personal access token on Oct 23, 2026), so the connection doesn't expire.
- Cost tracking: every backend resource is tagged `project: command-center` (`Tags.of(backend.stack)` in `amplify/backend.ts`); the Amplify Hosting app gets the same tag by hand; the Amplify console has no tags screen, so use CloudShell: `aws amplify tag-resource --region us-east-1 --resource-arn arn:aws:amplify:us-east-1:481556163450:apps/d2bie18ezxg8tg --tags project=command-center` (or Tag Editor). Activate `project` under Billing > Cost allocation tags, then group or filter by it in Cost Explorer.
- New function checklist: `defineFunction` with `resourceGroupName: 'data'` if it touches the data schema, add it to `defineBackend` and to the schema's `allow.resource(...)`, a stand-in env file for local type checks, and update `docs/architecture.svg`.

## Screens
Mobile-first (390px wide). Bottom tab bar pinned on every screen: **Today, Calendar, Tasks, Briefings** (dot on Briefings when any are unread). Content scrolls above it.

**Today**
- Date and greeting ("Good afternoon, Brandon")
- Dark brief card: agent summaries with a check-off box, header "Your brief · N things need you"
  - Agent link buttons (up to 3 pills under an item) open in the browser or app. On iPhone/iPad, Gmail links (mail.google.com) open the Gmail app instead (`googlegmail://`, to the inbox: the app has no working link to a single email; `googlegmail:///cv=…` fails with "Unable to understand the link"), since a home-screen app always opens web links in the browser; the same applies to links in task notes (`appHref`/`linkAttrs` in `src/lib/links.ts`, `isAppleMobile` in `src/lib/platform.ts`)
  - "⋯" per item: Make it a task (due today, agent kept as source, links copied into its notes; item leaves the brief with `taskId` set) or Snooze (an hour, this evening, tomorrow 8 AM). Undo for each, for 8 seconds
  - A snoozed item shows on the day its snooze ends, even a later day: `src/lib/briefDay.ts` (`briefDayFilter`, `onBriefDay`, `showingNow`) decides what is on a day's brief, shared by the app, `get_today` and the notify function. Logic for the menu is in `src/lib/briefActions.ts`
- Day switcher for the events and tasks below the brief: swipe left/right on the phone (`src/components/DaySwipe.tsx`; swipes starting on a task row stay with the row), arrows above the Tasks/Events cards on desktop. The heading names the day ("Tomorrow · Sun, Oct 25"), with Back to today. Goes back to today when the app is reopened or returns from the background (`src/lib/useDayOffset.ts`, via `useResumeCount`). On another day: + adds a task due that day, the row's left swipe is "Next day", and Calendar opens on that day. The brief always stays today's. Logic: `src/lib/dayView.ts`
- The day's events as compact cards (up to 3, then "+N more"), with a link to Calendar
- Newest unread briefing as a card under the brief (for now; may be dropped later), opening it
- Task checklist (open tasks due that day, plus waiting tasks whose follow-up day it is, tagged "Follow up"; their left swipe moves the follow-up a day), with an "Upcoming" link to Tasks and a + button. On the phone, task rows have no checkbox: swipe right to complete (or Mark done in the task sheet); desktop keeps checkboxes. A completed task leaves the list at once, with "Done: …" and Undo for 8 seconds (`src/lib/useJustDone.ts`, `src/components/TaskDoneUndo.tsx`); same on desktop Today

**Calendar**
- Title, "Synced with Google Calendar" status
- Month label with previous/next week buttons
- 7-day strip: tap to select a day, dot on days with events
- Event cards: color bar per Google calendar (Work orange, Family = the shared calendar green, Personal = the private one blue; `CALENDAR_COLORS` in `src/lib/calendars.ts`), time · location, calendar tag
- Empty state for open days; "Open in Google Calendar" link

**Tasks**
- Title with "N open · N overdue" and a + button. On the phone, once that + scrolls out of view a floating + appears at the bottom-right above the tab bar (`.fab`, sticky inside the screen's scroll area; `useInView` in `src/lib/useInView.ts`)
- Search box (`src/components/TaskSearch.tsx`) filtering as you type: every word must appear somewhere in the task (title, notes, category, agent or "You", priority, repeat schedule, due date; `matchesSearch` in `src/lib/tasks.ts`). On desktop it sits above the table, and Escape clears it
- Upcoming / Waiting / Completed segmented toggle (dot on Waiting when a follow-up is due)
- Waiting on: a task can be open, waiting on someone else, or done (`src/lib/waiting.ts`, shared with the MCP tool and the notify function). The task sheet's Status switch (Open / Waiting on someone) sets it, with optional "Waiting on" (who) and "Follow up" (a date); saved as `waitingSince`/`waitingOn`/`followUp`. A stopwatch button on Tasks rows (phone and desktop, beside Edit; link-coloured while waiting) opens just those fields: Move to Waiting, or Save / Back to open for a waiting task (`src/components/WaitingSheet.tsx`, whose `WaitingFields` the task sheet shares). Waiting tasks leave Upcoming and Today, never count as overdue, and their due-time reminder is paused. The Waiting tab groups them as Follow up (day reached) and Waiting (longest first); rows say "Waiting on Mike · 3 days", swipe right completes, swipe left ("Open") puts it back to open (`setWaiting` in `useTasks`). On the follow-up day the task shows on Today again and a push goes out at the morning brief time. Going back to open clears the waiting fields; completing keeps them, so unchecking returns it to waiting. The next occurrence of a repeating task starts open
- Groups: Overdue, Today, Tomorrow, This week (weekdays before the coming weekend), This weekend (its Sat/Sun), Next week (Mon–Sun after it), Later (`groupOf` in `src/lib/tasks.ts`; on a Sunday the weekend ahead is the next one)
- Due time and reminder: with a due date a task can have a time ("HH:MM", app timezone); with a time, a push reminder either some minutes/hours before (0 = at the time, up to the day before) or at a set time on the due date (`src/components/DueTimeFields.tsx`; rules and labels in `src/lib/taskTime.ts`, shared with the MCP tool and the notify function: no time without a date, no reminder without a time). Timed tasks sort first on their day; one due today whose time has passed shows red and counts as overdue but stays under Today. Rows show the time (Today: on the right) and a bell for a reminder (`src/components/ReminderTag.tsx`)
- Notes: one "Notes" field per task (add sheet, task sheet, desktop Quick add), stored in `Task.description`. The old separate `Task.notes` field is legacy: `taskNotes` (`src/lib/tasks.ts`) shows it after the description, and saving the task sheet folds it into `description` and clears it. Not to be confused with `note`, the short agent-set line under a title ("3 emails")
- Notes button: task rows with notes (Today and Tasks, phone and desktop) get a notes icon that pops up just the notes, with Close and Edit task (`src/components/TaskNotes.tsx`). Rows without notes show no button
- Rows: title, due date (red if overdue), category tag (label icon), source tag for agent-created tasks, "↻ Every Mon" for repeating tasks. On the phone the title runs the full row width on its own line; the details and the row buttons (notes, stopwatch, Edit, delete) share the lines below (`.row-split` in `src/index.css`). No checkbox on the phone (swipe right to complete; the task sheet's Mark done / Mark not done does it without swiping); checkboxes on desktop. Swipe left moves a task a day later: "Tomorrow" for one due today, overdue or undated, "Next day" (its own date + 1) for one due later (`oneDayLater` in `src/lib/tasks.ts`). Desktop has no swipe, so open rows on Today and Tasks get a calendar-arrow button that does the same (`src/components/LaterButton.tsx`; on Today it follows the day shown and moves a waiting task's follow-up, as the swipe does). The Tasks table drops its Added, Source and Priority columns at wider card sizes than before so the row's buttons stay inside the card
- Categories: free-form, one per task, typed in the add/edit sheets and desktop quick add with the ones in use suggested (`src/components/CategoryField.tsx`). A category that matches an existing one apart from case takes the existing spelling (`cleanCategory`, `matchCategory`, `taskCategories` in `src/lib/tasks.ts`, shared with the MCP tool)

**Repeating tasks**
- One open occurrence at a time: completing it creates the next (same title, notes, category, due time, reminder and schedule); unchecking removes that next one again if it hasn't been edited. The next one starts open, not waiting. Skip (task sheet) moves it to the next date without completing.
- The server does this, not the app: `amplify/functions/task-repeat` runs on the Task table's DynamoDB stream (wired in `amplify/backend.ts`), so it works whichever device, app version or agent completes the task. It writes through the data API so open apps get live updates, records the new occurrence as `nextId` on the completed one, and adopts an occurrence an older app version already made instead of adding a second. The app only flips `done` (demo mode still does it all locally). Decision logic: `task-repeat/decide.ts`.
- Rules are RFC 5545 RRULEs without DTSTART in `Task.repeat` (e.g. `FREQ=MONTHLY;BYDAY=-1FR`), parsed with the `rrule` library. `repeatFrom`: `due` (fixed schedule; finishing late skips missed dates, no backlog) or `done` (counted from completion; months clamp, so 3 months after Aug 31 is Nov 30). Fixed-schedule rules are pinned to the due date's weekday/day so they don't drift; days past the 28th use `BYMONTHDAY=28..N;BYSETPOS=-1` to land on the last day of shorter months. `COUNT` counts down per occurrence.
- All logic is in `src/lib/repeat.ts` (no DOM or AWS imports; the MCP endpoint uses it too). The picker (`src/components/RepeatField.tsx`): presets for the due date, a custom editor (every N days/weeks/months/years; weekdays; days of the month incl. "last"; "the first/last Monday/day/weekday/weekend day"; months; ends never/on a date/after N times), or a typed rule in English or RRULE, with a preview of upcoming dates. Labels come from `ruleLabel` (rrule's own `toText` mislabels some rules).
- Node's ESM loader picks rrule's CommonJS build, which lacks named exports; Vite, Vitest (configured) and the Lambda bundler (esbuild) are fine. Don't run files that import it with plain tsx.

**Briefings**
- HTML pages agents publish (news digests and the like), a few a day, kept 3 days (`KEEP_BRIEFING_DAYS` in `amplify/functions/cleanup/resource.ts`, shown via `KEEP_DAYS` in `src/lib/briefings.ts`)
- Each has a category the agent picks: News, Film, Social or Personal (`BRIEFING_CATEGORIES` in `src/lib/briefings.ts`, shared with the MCP tool; add new ones there). Older briefings without one go under Other, a tab that only shows while it has something.
- The screen shows the 3 newest under "Latest" (with their category), then a News / Film / Social / Personal switch for the rest, grouped by day (Today, Yesterday, "Mon, Oct 19"), unread dots on rows and on tabs. Logic: `splitBriefings` in `src/lib/briefings.ts`; tab choice `src/lib/useBriefingTab.ts`.
- Mobile: that list, with a full-screen reader with Back and Delete
- Desktop: that list on the left, the selected briefing filling the right

**Visual style**
- Font: Manrope
- Background #F6F6F4, text #1A1A18, secondary text #5E5E58
- Cards white, 1px #E4E4DF border, 16px radius
- Brief card #1C1C1A; accent #F07A3E (decorative only, not for text)
- Touch targets at least 44px
- Dark mode: themed on the radar app icon (charcoal surfaces, green accent). All colours are tokens in `src/index.css` (`:root` and `:root[data-theme='dark']`); don't hard-code colours in rules. A System/Light/Dark picker sits in the mobile Today header and the desktop sidebar; the choice is stored per device (`src/lib/theme.ts`, mirrored by the inline script in `index.html` so there's no flash).

## MCP endpoint
For external agents (they run elsewhere, never in AWS). A Lambda (`amplify/functions/mcp`) behind a Function URL, stateless Streamable HTTP with JSON responses only (POST; GET returns 405). The URL is in `amplify_outputs.json` as `custom.mcpUrl`.
- Tools: `add_summary` (brief item; optional `links`, up to 3 `{label, url}`), `add_task` (optional `due`, `due_time` "HH:MM", `remind_minutes_before` or `remind_at` (both need `due_time`), `note`, `description`, `notes` (older name `description` still accepted), `priority` low/normal/high, `category` (free-form, matched to an existing spelling), `repeat` in English or RRULE, `repeat_from` due/done, `waiting_on` (adds it as waiting on someone) and `follow_up` (needs `waiting_on`)), `get_today` (also lists brief items the user checked off, under `completedSummaries` with `movedToTask` when turned into a task, and snoozed ones with `snoozedUntil`, so agents don't re-add them) (today's brief + overdue/due-today open tasks with their category, due time and reminder, waiting tasks under `waiting` with who, since when and follow-up day, plus `taskCategories`: every category in use), `publish_briefing` (`html` up to 350 KB, required `category` news/film/social/personal, optional `title` defaulting to the page's `<title>`, optional `key`: same agent + key replaces that briefing). Items are tagged with the agent's name as `source`.
- The Function URL is public, so the function has reserved concurrency 5 (`amplify/backend.ts`); requests beyond that get 429.
- Auth: `Authorization: Bearer <key>`, one key per agent. Only the SHA-256 hash is stored, in a DynamoDB table defined in `amplify/backend.ts` (not in the data schema, so app users can't read it). Settings > Agent keys shows the MCP URL with a Copy button (`mcpUrl` in `src/lib/backend.ts`, from the outputs) and makes, lists and revokes keys, backed by the `createAgentKey`/`listAgentKeys`/`revokeAgentKey` operations and `amplify/functions/agent-keys` (key format and name rules in `keys.ts`). A new key is returned once and shown once (copy it, then Done); only its hash is stored. `scripts/new-agent-key.sh <agent>` still works from a terminal (see its header for production). MCP records `lastUsedAt` at most hourly.
- "Today" for default dates uses `APP_TIMEZONE` (`amplify/functions/mcp/resource.ts`).
- Protocol logic is in `server.ts` with no AWS imports; `handler.ts` wires DynamoDB and the data client.

## Google Calendar sync
Read-only. A scheduled Lambda (`amplify/functions/calendar-sync`, every 10 min) copies events from all of one Google account's calendars (owned or editable) into the `Event` model; the app reads `Event` and never talks to Google. `CalendarSync` (id `google`) holds the last sync time or error, shown in the status line.
- Credentials: Amplify secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`. Get the refresh token with `scripts/google-auth.mjs`. Setup guide: `docs/connect-google-calendar.txt`.
- Calendars map to Work/Family/Personal by name; override with `CALENDAR_MAP` in the function's `resource.ts` (many calendars can share a name).
- Sync logic with no AWS imports is in `google.ts`; `handler.ts` does the network and data calls. `src/lib/events.ts` turns stored events into per-day display events (all-day events are expanded per day and kept out of the hourly timelines).
- Without a backend the app shows generated demo events.

## Briefings
- Stored in the database, not S3: `Briefing` (title, source, publishedAt, readAt, replaceKey, category) for the list and live updates, and `BriefingBody` (same id, `html`) fetched only when opened, which keeps subscription messages under AppSync's 240 KB cap. DynamoDB's 400 KB item limit is why `publish_briefing` caps pages at 350 KB.
- Shown in a sandboxed iframe (`src/components/BriefingFrame.tsx`): `srcdoc`, `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` (no same-origin, so no access to the app or its tokens). `prepareBriefing` in `src/lib/briefings.ts` injects a CSP that blocks network requests, `<base target="_blank">` so links open in the browser, and a click handler for `#anchor` links. Never show briefing HTML any other way (e.g. a blob URL would run it with the app's origin).
- The iframe's `color-scheme` follows the app theme, so pages using `prefers-color-scheme` match it.
- Offline: `src/lib/useBriefings.ts` saves each page in Cache Storage (`cc-briefings`) and the list in localStorage, and prefetches every kept page.
- Notification "new briefing" (Settings toggle, off by default) opens `/?briefing=<id>`; `src/lib/openFromNotification.ts` handles it at launch and via a service-worker message when the app is already open.

## Notifications, updates and housekeeping
- Push notifications: `amplify/functions/notify` (every 5 min) sends the morning brief, event reminders, task reminders, follow-ups for waiting tasks (on the follow-up day, at the brief time, even with the brief off) and new-briefing alerts using web-push. Task reminders are set per task (no global switch), go out on the run nearest their time (up to 2 minutes early, 3 late; skipped if over an hour late) and say when the task is due; their log key includes the due date, time and reminder so editing any of them re-arms it; what and when come from the `NotificationSettings` row `default` (Settings > Notifications, defaults in `notify/plan.ts`). Devices subscribe under Settings > Notifications (`src/components/NotifyToggle.tsx`, `src/lib/push.ts`) into `PushDevice`; `NotificationLog` dedupes. Service-worker handlers: `public/push-sw.js`. Keys: `scripts/setup-push.mjs` writes the public key to `amplify/functions/notify/vapid-public-key.ts`; the private key is the `VAPID_PRIVATE_KEY` secret. Guide: `docs/push-notifications.txt`.
- App icon badge, per device: what agents added since the app was last open there (new brief items, agent-created tasks, unread briefings; `badgeCount` in `notify/plan.ts`). The open app clears it and records `seenAt` on its `PushDevice` row (`src/lib/badge.ts`, `markDeviceSeen` in `src/lib/push.ts`); each push carries the device's count as `badge` for `public/push-sw.js`, since a closed app's badge only changes when a notification arrives.
- Launch screen: `#splash` in `index.html` (plain HTML so it shows before any script loads; styles under "Launch screen" in `src/index.css`) is the radar icon rebuilt in CSS with a turning sweep and a blip that flares as the arm passes, over a typed status line ("Acquiring signal" until scripts run, then what's still loading, then "Locked on") and Brief · Tasks · Calendar checks that tick as each loads. `src/lib/splash.ts` fades it out once tasks, the brief and events have loaded (each hook calls `splashLoaded` on its first result or error), after at least 1.2 s and at most 5 s; the sign-in screen and demo mode hide it straight away. Reduce Motion stops the sweep. The small icon in the brief header and desktop sidebar (`src/components/Logo.tsx`) is the same CSS radar, sweeping too, sized through `--u`.
- Live data: every `observeQuery` effect lists `useResumeCount()` (`src/lib/resume.ts`) in its deps, so it reloads when the app returns from the background or comes back online. iOS drops the live connection while a home-screen app is suspended and missed changes are never re-sent. New live queries must do the same.
- Instant changes: tasks and brief items show the user's edits at once instead of waiting a few seconds for the live query to echo them. `src/lib/useOptimistic.ts` keeps each pending change on top of the server list until the list catches up (matched by `updatedAt`), and drops it if the save fails, which puts the server's version back and shows a red message at the top ("Couldn't add “…” · You're offline. Your change was undone."; `src/components/SaveErrorToast.tsx`, `src/lib/saveErrors.ts`; `write` takes the action's wording). New tasks get their id in the app so the shown row and the saved one match. Logic: `src/lib/optimistic.ts`. New write paths should go through `write`.
- Updates: the service worker waits for the user; `src/components/UpdateBanner.tsx` shows "A new version is available · Refresh" and checks for deploys every 30 min and on resume.
- Calendar sync failing for over an hour posts one brief item (source "Command Center") per failure streak (`failingSince`/`alertedAt` on `CalendarSync`).
- `amplify/functions/cleanup` runs daily: deletes brief items older than 90 days, briefings older than 3 days, notification records older than 14 days and completed occurrences of repeating tasks older than 90 days (one-off completed tasks are kept). Old events are already dropped by the calendar sync.
- Bundle: the sign-in screen (`src/SignInScreen.tsx`) and the desktop layout load lazily; keep heavy UI out of the main bundle. The service worker precaches the app and the Latin Manrope font but not the sign-in screen (~830 KB, only needed signed out; `workbox` in `vite.config.ts`).
- Settings sheet (`src/components/SettingsSheet.tsx`): gear in the mobile Today header, "Settings" in the desktop sidebar.
- Sheets (bottom sheets on mobile, centred dialogs on desktop): Escape closes the top one (`useEscape` in `src/lib/useEscape.ts`; call it in any new sheet), and a sheet's last `.sheet-actions` row stays pinned to the bottom while a long sheet scrolls. Swipe rows (`src/components/SwipeRow.tsx`) move the row directly during a drag rather than re-rendering per touch.
- Ideas not yet built: `docs/future-improvements.md`.

## Testing
- `npm test` runs Vitest (`vitest.config.ts`) over `src/**/*.test.ts` and `amplify/**/*.test.ts`, next to the code they test: MCP protocol and tools, notification planning and badge counts, calendar sync, repeat rules, brief day/snooze/make-a-task, Today's day switcher, task grouping, labels, categories and search, waiting tasks and follow-ups, due times and task reminders, pending changes and save-error wording, briefings (incl. category tabs), event mapping, link detection.
- Amplify runs `npm test` before `ampx pipeline-deploy` (`amplify.yml`), so a failing test stops the whole deploy.
- Tests run in America/New_York (set in `vitest.config.ts`); write times for that zone. Only pure modules are tested; keep logic out of hooks and components so it stays testable (hooks import `backend.ts`, which needs Vite's `import.meta.glob`).
- `rrule` is inlined in the test config because Node's ESM loader picks its CommonJS build.

## Not built yet
- Creating or editing Google events (the calendar is read-only; there's no New event button)
- Questions with answer buttons on the brief (links, Make it a task and Snooze are built)
- More in `docs/future-improvements.md`

## Working preferences
- Keep this file up to date: when a change adds, removes or alters a feature, model, function, tool, setting or workflow, update the matching section here in the same commit (and `docs/architecture.svg` if services change). Future sessions rely on it being accurate.
- Keep `docs/architecture.html` up to date in the same commit: a new or changed feature gets an entry (or edit) in its `FEATURES` list, with the connections it uses, how it works and its main files; a new, renamed or removed function, table, schedule or outside service changes `COMPONENTS` and `EDGES` (and `docs/architecture.svg`). Then open the page and check that the feature lights up the right path and nothing overlaps.
- Keep `CHANGELOG.md` up to date: every push to `main` (a deploy) adds a line for each feature, change, fix or behind-the-scenes improvement it ships, under today's date (newest first; add the date heading if it isn't there yet) and the right section (Added, Changed, Fixed, Behind the scenes). Write it in the same commit or push, in plain language for Brandon, not code terms. Notes-only pushes (docs, CLAUDE.md) don't need an entry.
- Keep answers short and direct
- When troubleshooting, one command at a time
- Explain in plain language; Brandon often reads from his phone
- Confirm before every push to `main` (it deploys), even when an earlier push was approved
- Never ask for or display secrets: refresh tokens, VAPID private key, GitHub tokens, agent keys
- Before saying a change is done: `npm test`, `npm run lint`, `npm run build`, and look at UI changes in a browser (demo mode works without a backend)
