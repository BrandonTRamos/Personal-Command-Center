# App shell

## Layouts, navigation and More

- See `AGENTS.md` Stack for the split between `src/App.tsx` and `src/AppLayout.tsx`.
- The desktop entry (`src/desktop/DesktopApp.tsx`) loads its own views and styles lazily.
- Each layout has its own `usePanels` state.
- Phone panels survive a switch to desktop.
- Desktop panels unmount when returning to the phone layout.
- All `useNow` callers share one minute timer and visibility listener.

- Mobile-first (390px wide), using the Radar design in `docs/mockups/radar/`.
- The floating tab bar uses `MOBILE_TABS` in `src/components/tabs.ts` and renders in `src/components/TabBar.tsx`.
  Drag across the glass bar to preview a tab and release to open it. Cancellation leaves the current page in place. Taps and keyboard clicks keep the usual page motion.
  The five 27px icons have screen-reader names and hover titles. A green lens follows the selection. Reduce Transparency and forced colours use a solid bar and an outlined selection without refraction.
  The glass has a clear centre and bends the page at the rounded edges. `src/components/TabGlass.tsx` builds a displacement map when the bar changes size.
  Chromium filters the backdrop. WebKit filters the rendered sections crossing the bar, including Calendar’s timeline. Keep the map in viewport coordinates because scrolling happens inside the screen. Measure again when the screen’s padding changes, as the safe area can move the bar without resizing it.
  Skip fixed controls, dialogs, embedded frames and page entrances. A filter can change where a fixed control sits or leave a frame blank.
  Dots flag unread Briefings and, on More, unopened research or answers.
  - search is a round button in the phone tab and destination headers, except for the full-screen AWS dialog (`SearchButton`, see `search.md`);
  - content scrolls on underneath it (screens leave `--tabbar-clear` of room at the bottom; anything pinned above the bar uses it too).
- More (`src/screens/More.tsx`) is one card with a row for each page (`.more-link`, 72px minimum), always in this order: Notes, House, Orders, Net worth, AWS.
  - A row has the page's icon in the text colour, its name, a short description that wraps, and at the right what's waiting, in words.
- Under it, a utility card (`.more-util`, three 57px minimum `.more-util-row` rows):
  - Notifications & Settings opens Settings (`onOpenSettings`).
    See `pushRowLabel` in `src/lib/moreHub.ts`.
    Blocked counts as off.
    Checking, unverifiable or unavailable states fall back to Settings.
    Each time More opens, `followPushState` in `src/lib/push.ts` checks `pushState` for Web or Apple push and follows announcements while visible.
    More never checks `MODE`.
    Ignore checks that finish after an announcement (tested rules in `src/lib/pushAnnounce.ts`).
    - `pushState` (unless something newer was announced meanwhile), `enablePush`, `disablePush`, the app-open update and `clearLocalPush` announce what they find (`onPushStateChange`), each only while its session is current, so the row follows the Settings toggle and its checks;
  - Appearance is a one-tap Auto / Light / Dark switch (the shared `ViewSwitch` with `.more-theme`, `useThemePref`/`setThemePref`, each part 44px to press);
  - Calendar sync uses `syncRowLabel` in `src/lib/events.ts` beside `.sync-dot` (up to date within a minute, errors red).
    Tap runs `useSyncNow(sync)`.
- App updates stay with `UpdateBanner` / `BuildBanner`.
- Every row's words come from `src/lib/moreHub.ts` (pure, tested), which returns one shape, `HubSummary`: a `description` and a `status` or null.
  - A status has its words and a tone: `new` (green), `late` for late or failed (red), or `outOfDate` (amber). With nothing waiting there is none.
  - Notes says "1 answer" or "2 new", House "1 overdue", Orders "1 late", Net worth "1 out of date", and AWS "1 failed", "1 unhealthy" or "2 problems".
  - Notes, Orders and AWS can't disagree with the rail: both use `newResearch`, and `lateOrdersWords` and `awsWords` in `src/lib/railCounts.ts`.
  - Anything else, such as being researched, booked, deploying or starting, goes in the description.
  - `netWorthHubSummary` must never read amounts or show a dollar figure.
- Notes and House reuse `src/App.tsx` state.
  Orders, Net worth and AWS use the device's saved copies when More appears and the day changes (`useMoreCache(active, today)` in `src/lib/useMoreCache.ts`).
  `src/lib/savedCopies.ts` holds what More and the rail share: reading those copies (`readSavedCopies`) and loading demo data (`useDemoCopies`).
  - Keep summaries only.
    Never query, subscribe or call `checkAws` from More (a Cost Explorer request costs $0.01).
  - More stays mounted under the full-screen AWS page with `active` false, so Back from AWS shows what that page just saved.
  - Accounts saved without Balances count none as Out of date.
  - A row whose page hasn't been opened on this device yet describes the page instead.
- Demo mode loads its made-up data (`src/data/mockMoreHub.ts`) with `import()`, so it stays out of the main bundle; Notes, House, Orders and Net worth keep More selected (`mobileTabOf` in `tabs.ts`, also when opened from a push, Today's research pill or Search) and have Back to More (`onBack`, phone only), while AWS opens full screen with Back returning to More; tapping the More tab also returns to it.
- Desktop renders `TABS` from `src/components/tabs.ts` in a rail (`src/desktop/DesktopRail.tsx`, `rail.css`).
  - At 1200px and wider it is 196px wide, with page names, counts and the sync status in words.
  - From 900px to 1199px it is an 84px icon rail: names appear on hover and keyboard focus, and counts become dots.
  - Appearance is in Settings only, not in the rail.
- Rail counts are `railCounts` in `src/lib/railCounts.ts` (pure, tested), which uses each page's own rule:
  - Tasks: `isOverdue`. Briefings: `briefingSummary`. Notes: `newResearch`. Orders: the Late group of `ordersByArrival`. AWS: `awsProblems`.
  - Red means late or failed; the others are green, for new. Zero shows nothing. Each button's accessible name includes its count.
  - Orders and AWS count this device's saved copies (`src/desktop/useSavedCopies.ts`), read again when `onDataSaved` (`src/lib/dataCache.ts`) says a page saved a newer one.
  - Never query, subscribe or call `checkAws` for the rail, and never show money in it.
  - A page not opened on this device yet has no count.
- The wide rail takes 112px more than the icon rail, so breakpoints for desktop page layouts must allow for it.
- The decorative brand sweeps every 5.2 seconds unless Reduce Motion is on.
- One header draws the title row on every phone page (`src/components/PhoneHeader.tsx`, `.phone-head`): Back on pages under More, the title, one summary line, then up to three 44px buttons (four on Calendar away from today, when Today joins the two week arrows and Search).
  - Buttons go in this order: the page's own, Search, then the page's own with + last.
  - The title starts 28px down, or 8px below the safe area when that's lower. `.screen` sets it; Calendar's pinned header and the full-screen AWS page repeat the same value.
  - Back is an arrow beside the title, named "Back to More" ("Back" on AWS). There is no separate Back row.
  - The title stays on one line at 375px. The summary wraps under it, never beneath the buttons. When enlarged text leaves too little room, the buttons move to a row of their own.
  - `pinned` is for a header that never scrolls away (Calendar and AWS), so it has no slim bar.
  - Desktop pages keep their own headers.
- Each phone screen's large title gives way to a slim frosted bar with the screen's name once it scrolls away (`src/components/NavTitle.tsx` + `useInView`; `PhoneHeader` renders it, positioned against `.main` so it doesn't scroll).
- Radar sheets share a blurred backdrop, a 90dvh height limit, 20px titles and scroll clearance for sticky actions.
- On the phone they slide up with a grabber and close with a swipe down.
- Desktop centres them at 450px (560px for wide forms).
- Pressing a row highlights it and buttons dim (CSS under "Native feel" in `src/index.css`).

- Direct choices on the main bar and rail slide and fade in only the incoming page (26% of its width in 240 ms, from the right for later buttons and the left for earlier ones).
- The Tasks, House and Orders view switches on both layouts, and the phone's Today switch, use 14% in 220 ms.
- `useTabMotion` in `src/lib/useTabMotion.ts` matches the clicked button to the committed selection in rendered order, glides a measured highlight for 240 ms on the rail and view switches (the phone bar moves its own lens) and waits for the actual page rather than animating a loading placeholder.
- Reduced motion keeps all changes instant. Initial display, resize, programmatic navigation, filters and repeat selections skip the page entrance. The phone lens tracks the selected tab even when a notification opens a page.
- Direction and eligibility: `src/lib/tabMotion.ts`.

## Visual style

- Radar uses local Manrope with tabular figures, 18px phone insets, 32px top and 41px side insets on desktop, and touch targets of at least 44px.
- Use shared tokens from `:root` and `:root[data-theme='dark']` in `src/index.css` for page, text, accents, actions and cards.
- Each colour has one job:
  - Green (`--ink`, `--accent`, `--link`, `--badge`, `--new-soft`): press it, or it's new. Also switches that are on, and money going the right way.
  - Dark (`--selected`, `--on-selected`): the chosen view, period, option, filter chip or day. Light on dark in Dark.
  - Soft grey (`--selected-soft`): the open page in the rail, the open item in a list (with normal text), and a switch's track.
  - Red (`--danger`): late or failed. Outside lists and counts, also errors, delete buttons and money going the wrong way.
  - Amber (`--high`, `--high-bg`): High priority, or Out of date.
  - Radar green (`--radar`, `--radar-…`): the panel of Your brief and nothing else, with its own text, buttons, lines and focus rings.
  - A state that is none of these, such as synced, running or deploying, is grey with its words.
  - Today's date in Calendar keeps its green mark. The chosen day is dark, also when it is today.
  - Calendar colours, order pictures and statuses, briefing covers and the Asset mix keep their own.
- Seven text sizes, as tokens: `--size-label` 12px (small labels), `--size-detail` 14px (details and controls), `--size-row` 16px (row titles and normal text), `--size-section` 20px, `--size-phone-title` 30px, `--size-desktop-title` 36px, `--size-total` 44px (the Net worth total).
- Three weights: `--weight-text` 500 for reading, `--weight-strong` 600 for row titles and controls, `--weight-bold` 700 for headings and figures.
- `scripts/check-text.ts` refuses any other size or weight (see `testing.md`).
- Text under 20px has no letter spacing. From 20px up, use `--tracking-tight`. A smaller count inside a heading needs `letter-spacing: normal`.
- Labels are in sentence case, never all capitals.
- Corners: `--radius-brief` 22px, `--radius` 18px for cards (with a 1px border), `--radius-control` 13px for switches and fields, `--radius-inner` 10px for what's inside them, and `--radius-round` for chips, round buttons and the tab bar.
  Sheets and small drawn shapes, such as calendar events and chart bars, keep their own.
- One switch, one chip, one row:
  - Switch: `src/components/ViewSwitch.tsx` for every choice between views, periods or options, in pages, sheets and Settings. A grey track, the chosen part filled dark. Each part is 44px to press and draws 38px (a clear border shows the track). On/off toggles and checkboxes are something else.
  - Filter chips: `src/components/FilterChips.tsx` for every strip of filters (Tasks, Briefings, House, Calendar). 36px drawn, 44px to press. The strip scrolls sideways when they don't fit.
  - Row details: a row's second line is 14px words on one line and one baseline, with a dot or a small icon between them and never a pill. A long repeat or note is shortened first.
    Tasks use `.row-details` (`src/components/TaskRowDetails.tsx`).
    Other rows put their dots in the text or use `.tag`, which is plain words.
  - How late something is goes at the right of the row, in red words (`.row-due`). A due time goes there too.
  - Text that is shortened or clipped needs a line height that grows with it (`calc(20 / 14)`, not `20px`), or larger text loses its tails.
- The briefing reader's content, the sign-in screen and the launch screen keep their own text.
- A System/Light/Dark choice sits at the top of the Settings sheet (Appearance, a switch, phone and desktop, using `THEME_OPTIONS`) and as More's Auto / Light / Dark switch on the phone (its own shorter labels, same `setThemePref`); the choice is stored per device (`src/lib/theme.ts`, mirrored by the inline script in `index.html` so there's no flash).

## Launch, updates and bundle

- Launch screen: `#splash` in `index.html` (plain HTML so it shows before any script loads; styles under "Launch screen" in `src/index.css`) is the radar icon rebuilt in CSS with a turning sweep and a blip that flares as the arm passes, over a typed status line ("Acquiring signal" until scripts run, then what's still loading, then "Locked on") and Brief · Tasks · Calendar checks that tick as each loads.
  - Never put a CSS `filter` on the launch screen's turning parts: iPhones draw the filtered box's edges as thin magenta lines.
  - `src/lib/splash.ts` fades it out once tasks, the brief and events have loaded (each hook calls `splashLoaded` on its first result or error, or once its saved copy has rendered), after at least 0.6 s from page start and at most 5 s, with a short pause on "Locked on" only when something came from the network (timings and `hideDelay` in `src/lib/splashTiming.ts`, tested); the fade stops catching taps as it starts.
  - The sign-in screen and demo mode hide it straight away.
  - Reduce Motion stops the sweep.
  - The brief header uses `TodayDial`.
- Updates: both banners have a 44px minimum action height.
  - In the Web app, the service worker waits for the user; `src/components/UpdateBanner.tsx` shows "A new version is available · Refresh" and checks for deploys every 30 min and on resume.
  - The banner lives in the signed-in app only; signed out, a sign-in screen that won't load switches to a waiting version by itself (see Bundle below).
  - In the iPhone app, `src/components/BuildBanner.tsx` sits in the Refresh banner's place (`src/AppLayout.tsx`):
    - On open, return and every 30 minutes, the native bridge reads the latest successful main iPhone release from the public GitHub Actions API. `src/native/buildUpdate.ts` compares its run and attempt numerically with the installed CFBundleVersion. Only a newer release less than 90 days old shows "A newer version is ready · Open TestFlight". The release workflow checks Apple first (see `iphone-app.md`).
  - Branch builds, failed checks and malformed markers show nothing; tapping opens TestFlight through `UpdatesPlugin.swift`.
- In a configured production build `vite.config.ts` sets `import.meta.env.CONFIGURED_BUILD` so both clients drop demo records and local hooks.
  - Keep the literal check in `useDemoCopies` (`src/lib/savedCopies.ts`), which `src/lib/useMoreCache.ts` and `src/desktop/useSavedCopies.ts` both use, so the mock import disappears too.
  - Rolldown keeps React separate and groups app modules shared by at least three entries.
  - Recheck the initial files and sign-in exclusions when changing these groups.
  - Missing outputs, a version-only stub and local dev still use the runtime check.
  - `src/signIn.css` imports only the Amplify styles needed by the Authenticator in their original order.
  - Check password recovery, authenticator setup and MFA when upgrading Amplify UI.
- Bundle: the sign-in screen (`src/SignInScreen.tsx`) and the desktop layout load lazily; keep heavy UI out of the main bundle.
  - The service worker precaches the app and the Latin Manrope font but not the sign-in screen (about 720 KB, only needed signed out; `workbox` in `vite.config.ts`).
  - So a page still running a version from before a deploy can't fetch it (its file name changed):
    - `SignedIn.tsx` loads it through `loadSignInScreen` (`src/lib/signInRecovery.ts`: the browser parts) and `loadOrRecover` (`src/lib/signInLoad.ts`, pure, tested), which on a failed load looks for a newer service worker (`registration.update()`), tells a waiting one to take over (`SKIP_WAITING`) and reloads, with no prompt (signed out, nothing to lose), at most once until the screen loads (`cc-signin-reloaded` in sessionStorage, cleared by a successful load so a later deploy in the same tab recovers too; no reload if it can't be recorded).
  - No newer version, offline, or a second failure: "Couldn't load the sign-in screen" with Try again (`.signin-unavailable`), which runs the same load again.

## Settings and sheets

- Settings sheet (`src/components/SettingsSheet.tsx`): Notifications & Settings in More's utility card (phone), the gear in the desktop rail, or Settings in global search.
  - For section order and switch placement see `src/components/SettingsSheet.tsx`.
    Appearance comes first and takes effect immediately on this device.
- Sheets (bottom sheets on mobile, centred dialogs on desktop): every sheet uses `src/components/Sheet.tsx`, which calls `useSheet(onClose)` (`src/lib/useSheet.ts`) and puts the returned ref on its `.sheet` element: Escape closes the top one (`useEscape`), and on the phone (inside `.app`) a swipe down closes it, from the top of the sheet (grabber and title) at any time, or from anywhere while its content is scrolled to the top; it follows the finger and closes past 140px (or 30% of a short sheet) or on a quick flick, else springs back.
  - `panel` turns a sheet into a card in the page (desktop Tasks): a labelled region instead of a dialog, with no backdrop. Focus moves in when it opens and back when it closes.
  - Text areas, selects and sliders don't start it (`data-no-sheet-drag` opts an element out).
  - Rules in `src/lib/sheetDrag.ts`, and a sheet's last `.sheet-actions` row stays pinned to the bottom while a long sheet scrolls.
  - Swipe rows (`src/components/SwipeRow.tsx`) move the row directly during a drag rather than re-rendering per touch.
