# 01: Tighter Today header, Settings Appearance control, and Up Next inline Join CTA

**Spec:** `.scratch/today-redesign/spec.md` (sections 1 and 2, stories 1 to 6). Visual reference: `.scratch/today-redesign/mockup.png` (and original concept `.scratch/today-redesign/concept.png`).

**What to build:** Tighten the phone Today header (`src/screens/Today.tsx`), move theme switching into `SettingsSheet` (`src/components/SettingsSheet.tsx`), and add a calendar-colour accent edge plus direct one-tap `Join … ↗` CTA to the `Up next` card, matching `.scratch/today-redesign/mockup.png`.

- **Tighter phone Today header:** Combine the date and greeting into one `.eyebrow-date` line (`${headerDate(now)} · ${greeting(now)}`, e.g., `SAT, DEC 5 · GOOD MORNING`), removing the separate `.greet` row on phone `Today.tsx`. Remove `<ThemeSelect />` from `.screen-top-actions` so only the Settings button and `<SearchButton />` sit on the right. Tighten vertical spacing above the fold while keeping `<NavTitle title="Today" shown={!titleInView} />`, `dayHeadline(stats, now)`, and all `.stat-chips` (`events`, `tasks`, `overdue`, `<ResearchChip />`).
- **Settings → Appearance:** Add an `Appearance` section at the top of `SettingsSheet.tsx` (above `Notifications`) with a `.segmented` `role="group" aria-label="Appearance"` control (`System`, `Light`, `Dark`, using `aria-pressed`) wired to `useThemePref()` and `setThemePref()` from `src/lib/theme.ts`. Keep `<ThemeSelect className="dt-theme" />` in `src/desktop/DesktopApp.tsx` untouched.
- **Pure `meetingJoinLabel` helper:** Export `meetingJoinLabel(url: string): string` from `src/lib/links.ts` (pure, zero DOM), returning `'Join Meet'`, `'Join Zoom'`, `'Join Teams'`, `'Join Webex'`, `'Join FaceTime'`, or `'Join'` for unknown/invalid URLs.
- **Up Next card accent edge + sibling `Join` link:** Add a 4px calendar-colour left stripe to `.upnext` (and include `.upnext` in the `[data-merged]` split-stripe rule in `src/index.css`), include the calendar name in `.upnext-meta` (deduplicated against `where`), and highlight `.mini-now` with `var(--accent)`. When `next.event.meetingUrl` is set, wrap `.upnext` in `.upnext-wrap` with a sibling `<a className="upnext-join">` (never nesting `<a>` inside `<button>`, matching `.cal-ev-wrap` in `Calendar.tsx`) using `linkAttrs(next.event.meetingUrl, isAppleMobile())`, `--swipe-later` / `--swipe-text` tokens, an expanded `::after` ≥ 44px touch target, and reserved right padding on `.upnext-label` (`data-has-join`) so long countdown labels never overlap at 375px. Leave the `.upnext-free` empty state untouched.
- **Scope guardrails:** Keep the existing 7-tab `TabBar`, desktop `TodayDesktop.tsx`, and `EventSheet` untouched.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `meetingJoinLabel` in `src/lib/links.ts` handles Google Meet, Zoom (root + subdomains), Teams (`teams.microsoft.com`, `teams.live.com`), Webex, FaceTime, unknown hosts, and malformed URLs, with unit tests in `src/lib/links.test.ts`
- [x] Phone `Today.tsx` header combines date + greeting into `.eyebrow-date`, removes `.greet` and `<ThemeSelect />`, and fits cleanly with Settings + Search on 375px width
- [x] `SettingsSheet.tsx` renders an **Appearance** segmented control (`System` / `Light` / `Dark`) above Notifications that switches theme live and persists via `setThemePref`; desktop sidebar `<ThemeSelect />` remains untouched
- [x] `.upnext` draws a 4px calendar-colour left edge (split edge on `[data-merged]`) and displays `[time, calendar, where]` without duplicating `calendar` when `where` matches it
- [x] When `next.event.meetingUrl` is set, `.upnext-wrap` renders valid accessible markup (sibling `<a>` outside `<button>`); tapping `Join … ↗` opens the meeting URL via `linkAttrs(..., isAppleMobile())` without opening `EventSheet`, while tapping anywhere else on the card opens `EventSheet`
- [x] Long countdown labels (`NOW · ENDS IN 25 MIN`, `UP NEXT · IN 1H 56M`) never collide with the `Join … ↗` pill on a 375px phone
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/today-redesign/mockup.png`
- [x] `AGENTS.md` (Today section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments
- 2026-12-06: Built on t3/today-redesign, PR #93.
