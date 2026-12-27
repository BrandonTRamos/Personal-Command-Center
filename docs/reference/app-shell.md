# App shell

`src/App.tsx` owns shared data and picks the layout. `src/AppLayout.tsx` renders navigation, pages, search and sheets for both clients.

## Layouts and navigation state

- `src/desktop/DesktopApp.tsx` lazy-loads desktop views and styles starting at 900px. Each layout has its own `usePanels`. Phone state survives switching to desktop. Desktop panels unmount on return to phone.
- `useNow` shares one minute timer and visibility listener across callers. Mobile design reference at 390px in `docs/mockups/radar/`.

## Phone tab bar and glass

- `src/components/TabBar.tsx` renders `MOBILE_TABS` from `src/components/tabs.ts`. Five 27px icons have accessible names and hover titles. Dots flag unread Briefings and unopened research or answers under More.
- Drag to preview and release to navigate. Cancel keeps the page. Taps and keyboard preserve normal motion. A green lens follows selection. Use solid glass and an outline under Reduce Transparency or forced colours.
- `src/components/TabGlass.tsx` rebuilds the displacement map on resize. Keep the centre clear and bend only at rounded edges.
- Chromium filters the backdrop. WebKit filters rendered sections crossing the bar, including Calendar's timeline. Give each overlapping section its own filter and use `translate: 0` to anchor the map to that section. Subtract its origin from the bar position on scroll and layout changes. A map outside the section can leave it blank. Remeasure on screen padding changes, since safe areas can reposition the bar without resizing it.
- Skip fixed controls, dialogs, frames and page entrances. Filters can reposition fixed elements or blank a frame.
- Content scrolls underneath. Reserve `--tabbar-clear` below screens and for anything pinned above the bar. Show `SearchButton` on tab and destination headers except full-screen AWS (`search.md`).

## More links, Settings and sync

- `src/screens/More.tsx` shows Notes, House, Orders, Net worth and AWS in that order. Each `.more-link` is at least 72px with a text-colour icon, name, wrapping description and status words at right.
- The `.more-util` card has three `.more-util-row` rows, at least 57px each. Updates stay with `UpdateBanner` and `BuildBanner`.
- Notifications & Settings calls `onOpenSettings`. `pushRowLabel` in `src/lib/moreHub.ts` treats blocked as off and falls back to Settings while checking, unverifiable or unavailable.
- While visible, `followPushState` in `src/lib/push.ts` checks `pushState` and follows `onPushStateChange`. More never branches on `MODE`. Later announcements win over earlier checks (`src/lib/pushAnnounce.ts`).
- `pushState`, `enablePush`, `disablePush`, the app-open update and `clearLocalPush` announce only during their own session.
- Appearance uses `ViewSwitch` (`.more-theme`, Auto / Light / Dark, 44px targets) with `useThemePref` and `setThemePref`.
- Calendar sync runs `useSyncNow(sync)`. `syncRowLabel` in `src/lib/events.ts` and `.sync-dot` show up to date within a minute, errors in red.

## More counts and saved copies

- `src/lib/moreHub.ts` returns a `HubSummary` with `description` and nullable `status`. Status tones are green `new`, red `late` (also failed) and amber `outOfDate`.
- Flag new research or answers, overdue Jobs, late orders, stale Accounts and AWS problems. Keep other states (researching, booked, deploying, starting) in the description.
- Match rail counts via `newResearch`, `lateOrdersWords` and `awsWords` in `src/lib/railCounts.ts`. `netWorthHubSummary` never reads or shows amounts. Without saved Balances count no Accounts as Out of date.
- Notes and House reuse App state. `useMoreCache(active, today)` in `src/lib/useMoreCache.ts` refreshes Orders, Net worth and AWS from saved copies on opening and day change. Show only the description without a saved copy.
- `readSavedCopies` and `useDemoCopies` in `src/lib/savedCopies.ts` serve More and the rail. Keep summaries only. Never query, subscribe or call `checkAws` from More (Cost Explorer costs $0.01 per request).
- Lazy-load `src/data/mockMoreHub.ts` via `import()`. `mobileTabOf` in `tabs.ts` keeps More selected for its first four destinations, including opens from push, Today or Search. Support `onBack` and tapping More to return.
- Full-screen AWS keeps More mounted but inactive underneath. Back reloads its latest saved copy.

## Desktop rail and counts

- `src/desktop/DesktopRail.tsx` renders `TABS` from `src/components/tabs.ts`. `rail.css` gives 196px at 1200px+ for names, counts and sync status. Allow for the extra 112px in page breakpoints.
- At 900–1199px show 84px of icons with names on hover and keyboard focus, dots for counts. Appearance stays in Settings. Stop the 5.2-second brand sweep for Reduce Motion.
- `railCounts` in `src/lib/railCounts.ts` uses `isOverdue`, `briefingSummary`, `newResearch`, the Late group of `ordersByArrival` and `awsProblems`. Include counts in accessible names. Red means late or failed, green means new. Hide zero.
- `src/desktop/useSavedCopies.ts` rereads Orders and AWS on `onDataSaved` from `src/lib/dataCache.ts`. No count before first use. Never query, subscribe, call `checkAws` or show money in the rail.

## Phone headers

- `src/components/PhoneHeader.tsx` (`.phone-head`) puts Back beside the title on More destinations, then one summary line and up to three 44px buttons. Away from today Calendar has four (Today, two arrows and Search).
- Place page actions around Search with + last. Name Back “Back to More” or “Back” on AWS. Desktop pages own their headers.
- Start the title 28px down or 8px below the safe area, whichever is lower. `.screen`, pinned Calendar and full-screen AWS must agree.
- Keep the title on one line at 375px. Wrap the summary under the title only. Move buttons to their own row if text enlargement requires it.
- `pinned` (Calendar and AWS) omits the slim header. Otherwise `src/components/NavTitle.tsx` and `useInView` show a frosted title after the large one scrolls away. Position against `.main`.

## Page motion

- Pressing a row highlights it and pressing a button dims it (Native feel in `src/index.css`).
- Direct bar and rail choices slide and fade only the incoming page, 26% of its width in 240 ms. Later buttons enter from the right, earlier from the left.
- Use 14% in 220 ms for Tasks, House and Orders view switches and the phone Today switch.
- `src/lib/useTabMotion.ts` matches the clicked button to committed selection in rendered order. Wait for real content. Glide the measured rail or switch highlight for 240 ms. Phone owns its lens.
- Reduce Motion makes changes instant. Skip entrance on initial display, resize, programmatic navigation, filtering and reselection. Keep lens selection current even after notification opens. Eligibility and direction in `src/lib/tabMotion.ts`.

## Visual style, touch targets and colour tokens

- Radar uses local Manrope with tabular figures, 18px phone insets and 32px top and 41px side insets on desktop. Use at least 44px touch targets.
- Use `:root` and `:root[data-theme='dark']` in `src/index.css`. Green (`--ink`, `--accent`, `--link`, `--badge`, `--new-soft`) signals action, new items, on switches and positive money movement.
- Dark (`--selected`, `--on-selected`) marks a selected view, period, option, chip or day. In Dark, use light on dark. Today's calendar mark stays green even when selected.
- Soft grey (`--selected-soft`) marks an open rail page or list item with regular text and forms a switch track. Neutral states like synced, running and deploying use grey with words.
- Red (`--danger`) marks late or failed. Outside lists and counts also use it for errors, deletion and negative money movement. Amber (`--high`, `--high-bg`) marks High or Out of date.
- Reserve `--radar` and `--radar-…` for Your brief, including text, controls, lines and focus. Calendars, order artwork and statuses, briefing covers and Asset mix have their own palettes.

## Text tokens, spacing and corners

- Sizes in px are `--size-label` 12, `--size-detail` 14 (details and controls), `--size-row` 16 (titles and body), `--size-section` 20, `--size-phone-title` 30, `--size-desktop-title` 36 and `--size-total` 44 (Net worth).
- Weights are `--weight-text` 500, `--weight-strong` 600 for rows and controls, `--weight-bold` 700 for headings and figures. `scripts/check-text.ts` enforces these tokens (see `testing.md`).
- Use sentence case. Apply `--tracking-tight` from 20px up and no letter spacing below it. Reset smaller counts inside headings with `letter-spacing: normal`.
- Use `--radius-brief` 22px, `--radius` 18px for cards with 1px borders, `--radius-control` 13px, `--radius-inner` 10px and `--radius-round` for chips, round buttons and tab bar. Sheets and small drawn shapes keep their own corners.
- Briefing content, sign-in and launch screens keep their own text.

## One switch, one chip, one row

- `src/components/ViewSwitch.tsx` is for views, periods and options across pages, sheets and Settings. Dark selection on grey track, 38px drawn inside a 44px target with clear border. Keep toggles and checkboxes separate.
- `src/components/FilterChips.tsx` is for Tasks, Briefings, House and Calendar filters. Draw 36px with 44px targets and scroll horizontally on overflow.
- Row details are 14px words on one baseline separated by dots or small icons. No pills. Shorten long repeats and notes first. Tasks use `.row-details` in `src/components/TaskRowDetails.tsx`. Other rows use text dots or plain `.tag`.
- Show due times or red late wording on the right (`.row-due`). For clipped text use scalable line height (`calc(20 / 14)`) to protect descenders at larger sizes.

## Launch screen and startup

- `#splash` in `index.html` shows before scripts. Launch screen CSS in `src/index.css` draws the radar, sweep and blip. Never filter rotating elements because iPhones draw magenta box edges. Reduce Motion stops the sweep.
- Progress runs from Acquiring signal through pending data to Locked on. Each Brief, Tasks and Calendar hook calls `splashLoaded` on first result, error or rendered saved copy.
- `src/lib/splash.ts` fades after all three, minimum 0.6 s and maximum 5 s. Pause on Locked on only after network data (`hideDelay` in `src/lib/splashTiming.ts`). Stop catching taps as fading starts.
- Sign-in and demo hide it immediately. The brief header uses `TodayDial`.

## Update banners and TestFlight

- Both actions need 44px height. `src/components/UpdateBanner.tsx` checks the Web service worker every 30 minutes and on resume. The signed-in user taps Refresh. Signed-out recovery is automatic on a failed sign-in screen load.
- `src/AppLayout.tsx` substitutes `src/components/BuildBanner.tsx` on iPhone. On open, return and every 30 minutes the bridge reads the latest successful main release from public GitHub Actions.
- `src/native/buildUpdate.ts` compares numeric run and attempt with installed CFBundleVersion. Offer Open TestFlight via `UpdatesPlugin.swift` only for a newer release under 90 days old. Ignore branch builds, failures and malformed markers. The release workflow checks Apple first (`iphone-app.md`).

## Bundle, lazy loading and sign-in recovery

- `vite.config.ts` sets `import.meta.env.CONFIGURED_BUILD` on configured production builds. Keep the literal check in `useDemoCopies` (`src/lib/savedCopies.ts`, used by `src/lib/useMoreCache.ts` and `src/desktop/useSavedCopies.ts`) so both clients drop demo data and local hooks. Missing outputs, version-only stubs and local dev retain runtime checks.
- Rolldown separates React and groups app modules shared by at least three entries. Recheck initial files and sign-in exclusions after regrouping. Lazy-load desktop and `src/SignInScreen.tsx`.
- `src/signIn.css` loads only required Authenticator styles in original order. Check password recovery, enrollment and MFA after Amplify UI upgrades.
- `workbox` precaches app and Latin Manrope, excluding sign-in (about 720 KB). After deployment an old page can lose access to its hashed sign-in file.
- `SignedIn.tsx` uses `loadSignInScreen` in `src/lib/signInRecovery.ts` and `loadOrRecover` in `src/lib/signInLoad.ts`. On failure call `registration.update()`, send `SKIP_WAITING` to a waiting worker and reload without prompting.
- Require a recorded `cc-signin-reloaded` flag in sessionStorage. Allow one reload until successful load clears it. Offline, no newer version or another failure shows Try again (`.signin-unavailable`), which repeats the load.

## Settings sheet, appearance and Dark mode

- Open `src/components/SettingsSheet.tsx` from the utility card in `src/screens/More.tsx`, the desktop rail gear or global search.
- Appearance comes first. Both layouts offer System / Light / Dark (`THEME_OPTIONS`). More shortens System to Auto. Both call `setThemePref` in `src/lib/theme.ts`.
- Apply changes immediately on this device. Mirror the stored preference in the inline script in `index.html` to avoid a flash.

## Sheets and swipe gestures

- `src/components/Sheet.tsx` calls `useSheet(onClose)` from `src/lib/useSheet.ts` and attaches the ref to `.sheet`. Escape closes the topmost via `useEscape`.
- Use a blurred backdrop, 90dvh limit, 20px title and space to scroll above the last pinned `.sheet-actions`. Desktop centres dialogs at 450px or 560px for wide forms.
- Phone sheets slide up. Swipe down inside `.app` from the grabber or title at any time, elsewhere only at scroll top. Ignore text areas, selects, sliders and `data-no-sheet-drag`.
- Follow the finger. Close past 140px, 30% on short sheets, or a quick flick. Otherwise spring back (`src/lib/sheetDrag.ts`).
- Desktop Tasks uses `panel` for a labelled region without backdrop. Move focus in and restore it on close.
- `src/components/SwipeRow.tsx` moves the row directly during a drag to avoid rendering per touch.
