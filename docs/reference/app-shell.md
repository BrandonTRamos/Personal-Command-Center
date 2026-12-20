# App shell

## Layouts, navigation and More

- `src/App.tsx` owns the data, navigation and notification targets.
- `src/AppLayout.tsx` renders the shared pages, search and sheets.
- The desktop entry (`src/desktop/DesktopApp.tsx`) loads its own views and styles lazily.
- Each layout has its own `usePanels` state.
- Phone panels survive a switch to desktop.
- Desktop panels unmount when returning to the phone layout.
- All `useNow` callers share one minute timer and visibility listener.

- Mobile-first (390px wide), using the Radar design in `docs/mockups/radar/`.
- Floating frosted tab bar: **Today, Calendar, Tasks, Briefings, More** (dot on Briefings when any are unread, and on More while a note's research or an answer hasn't been opened), a capsule inset from the edges with the current tab in a pill (five tabs, so labels are 10.5px and fit with room to spare down to a 375px-wide phone);
  - search is a round button in the phone tab and destination headers, except for the full-screen AWS dialog (`SearchButton`, see `search.md`);
  - content scrolls on underneath it (screens leave `--tabbar-clear` of room at the bottom; anything pinned above the bar uses it too).
- More (`src/screens/More.tsx`, "Everything else at a glance") is a hub of live tiles, each a `.more-link` button: a 2×2 grid (`.more-grid`) of Notes, House, Orders and Net worth (`.more-tile`: a 46px pastel icon, a status pill or, on Orders, a dot per status on the way, the name and a wrapping summary), then a full-width AWS dashboard card (`.more-aws`) with a health dot.
- Under them, a utility card (`.more-util`, three 57px minimum `.more-util-row` rows):
  - Notifications & Settings opens the Settings sheet (`onOpenSettings`) and shows this device's push state (`pushRowLabel` in `moreHub.ts`: "Push on", "Push off" also when blocked, else "Settings" while checking, unverifiable or unavailable, as in demo mode),
    - checked through `src/lib/push.ts` each time More is shown and followed while it is (`followPushState`: `pushState`, Web or Apple push, no `MODE` check in More, then every announcement; a check that finishes after an announcement is ignored; rules in `src/lib/pushAnnounce.ts`, pure, tested).
    - `pushState` (unless something newer was announced meanwhile), `enablePush`, `disablePush`, the app-open update and `clearLocalPush` announce what they find (`onPushStateChange`), each only while its session is current, so the row follows the Settings toggle and its checks;
  - Appearance is a one-tap Auto / Light / Dark switch (`.more-theme-seg`, `useThemePref`/`setThemePref`, 28px segments stretched to a 44px touch area with `::after`);
  - Calendar sync shows `syncRowLabel` (`src/lib/events.ts`: "Up to date" within a minute, "Synced 2m ago", "Syncing…", "Sync failed" / "Sync error" in red, "Waiting for first sync", "Demo data") beside a `.sync-dot`, and a tap runs `useSyncNow(sync)`.
- App updates stay with `UpdateBanner` / `BuildBanner`.
- What each says comes from `src/lib/moreHub.ts` (pure, tested):
  - `notesHubSummary` ("5 notes · 2 research ready", badge "2 new" else "1 researching"),
  - `houseHubSummary` ("1 overdue · 2 due today · 4 need dates", badge overdue else booked; "Import 27 maintenance jobs" before the import),
  - `ordersHubSummary` (`ordersSummary` and the status dots),
  - `netWorthHubSummary` ("9 accounts · Amounts hidden here", badge "1 stale"; it never reads an amount, so no dollar figure reaches More)
  - and `awsHubSummary` ("2/3 EC2 up · Deploys OK · $24.80 MTD"; danger for a failed production deploy or failing status check, busy while one deploys or an instance starts or stops).
- Notes and House use what `App.tsx` already has (`notes`, `followUps`, `allTasks`);
  - Orders, Net worth and AWS read the device's saved copies each time More is shown and when the day changes (`useMoreCache(active, today)` in `src/lib/useMoreCache.ts`: `readCached` of `orders`, `netWorthAccounts`, `netWorthBalances`, `ec2`, `amplifyApps`, `awsCost`;
  - More stays mounted under the full-screen AWS page with `active` false, so Back from AWS shows what that page just saved;
  - Accounts saved without Balances count none as stale; keeps only the summaries), with no query or subscription of its own and never `checkAws` (a Cost Explorer request costs $0.01);
  - a tile whose page hasn't been opened on this device yet describes the page instead.
- Demo mode loads its made-up data (`src/data/mockMoreHub.ts`) with `import()`, so it stays out of the main bundle; Notes, House, Orders and Net worth keep More selected (`mobileTabOf` in `tabs.ts`, also when opened from a push, Today's research pill or Search) and have Back to More (`onBack`, phone only), while AWS opens full screen with Back returning to More; tapping the More tab also returns to it.
- Mobile uses `MOBILE_TABS`; desktop uses `TABS` (Today, Calendar, Tasks, Briefings, then Notes, House, Orders, Net worth and AWS) in an 84px rail at 900px and wider (`src/components/tabs.ts`, `src/desktop/DesktopRail.tsx`, `rail.css`).
- The rail also has Search, the native Theme dropdown, sync status and refresh, and Settings.
- Labels appear on hover and keyboard focus.
- Briefings and Notes carry dots for unread editions and new research.
- The decorative brand sweeps every 5.2 seconds unless Reduce Motion is on.
- Each screen's large title gives way to a slim frosted bar with the screen's name once it scrolls away (`src/components/NavTitle.tsx` + `useInView`; it sits in `.main`, outside the scroll area).
- Radar sheets share a blurred backdrop, a 90dvh height limit, 23px titles and scroll clearance for sticky actions.
- On the phone they slide up with a grabber and close with a swipe down.
- Desktop centres them at 450px (560px for wide forms).
- Pressing a row highlights it and buttons dim (CSS under "Native feel" in `src/index.css`).

- Direct choices on the main bar and rail slide and fade in only the incoming page (26% of its width in 240 ms, from the right for later buttons and the left for earlier ones).
- The Today, Tasks, House and Orders view switches on both layouts use 14% in 220 ms.
- `useTabMotion` in `src/lib/useTabMotion.ts` matches the clicked button to the committed selection in rendered order, glides a measured highlight for 240 ms and waits for the actual page rather than animating a loading placeholder.
- Reduced motion, initial display, resize, programmatic navigation, filters and repeat selections add no motion.
- Direction and eligibility: `src/lib/tabMotion.ts`.

## Visual style

- Radar uses local Manrope with tabular figures, 18px phone insets, 32px top and 41px side insets on desktop, and touch targets of at least 44px.
- In `src/index.css`, `:root` and `:root[data-theme='dark']` set the shared tokens.
  - Light and Dark use #F3F6F8 / #101419 pages, #13222D / #F2F5F8 text, #566878 / #A2B0BC secondary text, #006D56 / #76EFBF accents and #00785E / #77EDBD actions.
  - Cards have 18px corners, #FFFFFF / #1A2026 surfaces and a 1px #DDE5E9 / #2A343D border.
  - Use tokens in rules.
- A System/Light/Dark choice sits at the top of the Settings sheet (Appearance, a segmented switch, phone and desktop), as a dropdown in the desktop rail (`ThemeSelect`), both using `THEME_OPTIONS`, and as More's Auto / Light / Dark switch on the phone (its own shorter labels, same `setThemePref`); the choice is stored per device (`src/lib/theme.ts`, mirrored by the inline script in `index.html` so there's no flash).

## Launch, updates and bundle

- Launch screen: `#splash` in `index.html` (plain HTML so it shows before any script loads; styles under "Launch screen" in `src/index.css`) is the radar icon rebuilt in CSS with a turning sweep and a blip that flares as the arm passes, over a typed status line ("Acquiring signal" until scripts run, then what's still loading, then "Locked on") and Brief · Tasks · Calendar checks that tick as each loads.
  - `src/lib/splash.ts` fades it out once tasks, the brief and events have loaded (each hook calls `splashLoaded` on its first result or error, or once its saved copy has rendered), after at least 0.6 s from page start and at most 5 s, with a short pause on "Locked on" only when something came from the network (timings and `hideDelay` in `src/lib/splashTiming.ts`, tested); the fade stops catching taps as it starts.
  - The sign-in screen and demo mode hide it straight away.
  - Reduce Motion stops the sweep.
  - The brief header uses `TodayDial`.
- Updates: both banners have a 44px minimum action height.
  - In the Web app, the service worker waits for the user; `src/components/UpdateBanner.tsx` shows "A new version is available · Refresh" and checks for deploys every 30 min and on resume.
  - The banner lives in the signed-in app only; signed out, a sign-in screen that won't load switches to a waiting version by itself (see Bundle below).
  - In the iPhone app, `src/components/BuildBanner.tsx` sits in the Refresh banner's place (`src/AppLayout.tsx`):
    - the iPhone build records its commit and whether it was built from `main` (`scripts/iphone/buildInfo.ts`, injected in `vite.config.ts` in `iphone` mode only; checks `GITHUB_REF === 'refs/heads/main'` for CI's detached HEAD, else `git rev-parse --abbrev-ref HEAD`),
    - compares it against production's `deployed-commit.txt` through the native bridge (`src/native/buildUpdate.ts`, pure, tested) on opening, on return and every 30 min while open,
    - and shows "A newer version is ready · Open TestFlight" when they differ.
  - Branch builds, failed checks and malformed markers show nothing; tapping opens TestFlight through `UpdatesPlugin.swift`.
- In a configured production build `vite.config.ts` sets `import.meta.env.CONFIGURED_BUILD` so both clients drop demo records and local hooks.
  - Keep the literal check in `useMoreCache.ts` so the mock import disappears too.
  - Rolldown keeps React separate and groups app modules shared by at least three entries.
  - Recheck the initial files and sign-in exclusions when changing these groups.
  - Missing outputs, a version-only stub and local dev still use the runtime check.
  - `src/signIn.css` imports only the Amplify styles needed by the Authenticator in their original order.
  - Check password recovery, authenticator setup and MFA when upgrading Amplify UI.
- Bundle: the sign-in screen (`src/SignInScreen.tsx`) and the desktop layout load lazily; keep heavy UI out of the main bundle.
  - The service worker precaches the app and the Latin Manrope font but not the sign-in screen (about 720 KB, only needed signed out; `workbox` in `vite.config.ts`).
  - So a page still running a version from before a deploy can't fetch it (its file name changed):
    - `SignedIn.tsx` loads it through `loadSignInScreen` (`src/lib/signInRecovery.ts`: the browser parts) and `loadOrRecover` (`src/lib/signInLoad.ts`, pure, tested), which on a failed load looks for a newer service worker (`registration.update()`), tells a waiting one to take over (`SKIP_WAITING`) and reloads, with no prompt (signed out, nothing to lose),
    - at most once until the screen loads (`cc-signin-reloaded` in sessionStorage, cleared by a successful load so a later deploy in the same tab recovers too; no reload if it can't be recorded).
  - No newer version, offline, or a second failure: "Couldn't load the sign-in screen" with Try again (`.signin-unavailable`), which runs the same load again.

## Settings and sheets

- Settings sheet (`src/components/SettingsSheet.tsx`): gear in the mobile Today header, Notifications & Settings in More's utility card (phone), the gear in the desktop rail, or Settings in global search.
  - Its sections are separate cards, with the notification switches on the right.
  - It opens with Appearance (System / Light / Dark, switched at once and remembered on the device through `setThemePref`), then Notifications, Agent keys and Sign out.
- Sheets (bottom sheets on mobile, centred dialogs on desktop): every sheet uses `src/components/Sheet.tsx`, which calls `useSheet(onClose)` (`src/lib/useSheet.ts`) and puts the returned ref on its `.sheet` element: Escape closes the top one (`useEscape`), and on the phone (inside `.app`) a swipe down closes it, from the top of the sheet (grabber and title) at any time, or from anywhere while its content is scrolled to the top; it follows the finger and closes past 140px (or 30% of a short sheet) or on a quick flick, else springs back.
  - Text areas, selects and sliders don't start it (`data-no-sheet-drag` opts an element out).
  - Rules in `src/lib/sheetDrag.ts`, and a sheet's last `.sheet-actions` row stays pinned to the bottom while a long sheet scrolls.
  - Swipe rows (`src/components/SwipeRow.tsx`) move the row directly during a drag rather than re-rendering per touch.
