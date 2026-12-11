# 02: Today, animated radar, agent brief and schedule

**What to build:** Reproduce the approved Today screen at both sizes. On the phone, show the next meeting first and actionable one-off agent items immediately underneath. On desktop, put task progress and the queue beside meetings and the brief. Use the existing data and actions on both clients.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** done

[Radar spec](../spec.md#today-on-the-phone) · [Desktop](../spec.md#today-on-desktop) · [Motion](../spec.md#radar-motion) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [x] Keep the phone header, Search, Settings, day summary shortcuts and Add task reachable. Place Up next above Your brief, then Tasks and Schedule, research and a compact Briefings preview. Keep research routing for one update versus several. Tasks and HTML editions never occupy the agent card.
- [x] Use the desktop 1.38-to-1 columns. Put progress and Task queue on the left, Up next, Your brief and short Briefings preview on the right. Display real day counts and progress only from available data. Preserve the full timeline, all-day events, day controls, per-item brief actions and All tasks.
- [x] Match the dial sizes, gradient, fixed rings and progress marks. A constant clockwise sweep takes 5.2 seconds. Each contact pulses as the beam reaches it, with a fading echo. Verify one full turn, clear and Undo, a pane or theme change without a phase jump, and live Reduce Motion changes. The still dial never blocks interaction.
- [x] Check Now, upcoming, merged, conflicting and empty calendars, including tomorrow's fallback. Details and provider-specific Join remain separate. Preserve out-of-office, all-day and background exclusions, event colours, time strip, place and links.
- [x] Show every visible summary with source, text and links. Test a live arrival, a returning snooze, one item, none and the compact all-clear state. Check completion, Make task with source and links, inline snooze choices, cancel, done counts and eight-second Undo including the last item. No duplicate Task or changed date.
- [x] Tasks and Schedule share the shown day while the header, meeting and brief stay on today. Compare day stepping, swipe precedence, reorder, follow-up moves, desktop completion, notes, Undo, Add task due date and Calendar handoff across midnight. The preview still opens the newest unread briefing under the existing visibility rules.
- [x] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [x] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.

## Implementation and comparison

Started on the local integration commit `6dfe4f9` and incorporated `1427dab` and `2d9d0f5`. Implementation in `e35cd4d` and `b87da2c`. [Paired screenshots, motion frames, measurements and repeatable workflows](../evidence/02/README.md).

**Inputs.** Linux, Playwright, en-US, device scale 1, America/New_York, Friday December 11, 2026 at 09:41. Demo only, with local Manrope, fresh preferences and no production configuration. The behaviour comparison starts with the stock fictional data on `74bda09` and this branch. The visual comparison uses an isolated fixture for the same meeting, brief items, task queue and progress as the offline Radar prototype. Both Light and Dark stills use Reduce Motion. No fixture, transport, timer or test switch was added to the product.

**Phone.** The app uses the device safe area. It retains Settings, greeting, the day's headline, the three day shortcuts when applicable, provider and place, calendar edges and the seven-hour strip. These and the Day Stepper take more vertical space than the sample. Add task is available in the header and on the stepper. Both use the shown day. Tasks and Schedule are jump buttons above a continuous list, keeping the day’s Calendar link, All tasks and every row action directly available. Keyboard activation also moves focus to the section. Task rows retain priority, notes, due, follow-up, repeat and reminder controls. Agent links can wrap alongside the action pills. Research and the newest unread edition follow Schedule.

**Desktop.** The day controls stay above the queue. The date and greeting remain in the header. The left side keeps the full timeline, all-day strip and Google Calendar link below the tasks. Progress combines the day’s open queue with already loaded tasks completed on that day. A task past its due time can have an overdue tag even though the phone's header counts earlier dates only. The new Up next card uses the same selector, details and provider link as the phone. The desktop brief keeps individual menus, completion and real links in place of the prototype’s sample Review action. This can wrap longer items. The preview uses the existing newspaper icon, newest unread edition, count and metadata. The second sample row and View all are omitted because these would change Today’s entry points. The rail retains the additional destinations and utilities from 01.

**Motion.** The phone dial is 78px high and shrinks to 45px. The desktop dial occupies 91% of the reference card’s inner height and scales down in narrower columns. Both use the document clock, a fixed grid and ticks, a steady hub, up to ten contacts, a clockwise 5.2 second beam and contact echoes. The rail, app icons and splash are unchanged. No per-frame application renders or data fetches are needed.

**Test-first checks.** The first phone check found the old headline instead of Today. Desktop lacked a progress readout. The old brief icon produced identical moving frames. The compact edition lacked its separate heading. The final comparison caught the old external arrow on Join Zoom. The pill now uses the prototype video icon, with room for the provider label. Each check passed after the corresponding change. The two comparison paths are independent. The Playwright scripts check user-visible actions and rendered geometry, and the existing pure tests cover date, event and mutation rules.

**Limits.** The arrival test supplies an isolated observer at the data-client boundary. Reorder and swipe use browser touch events. Links are inspected without opening meeting providers, Gmail or Calendar. No authenticated subscription, real hardware, installed app, screen reader, iOS picker or external provider was exercised. The timing checks sample rendered frames, with tolerance for screenshot latency. No live service, deployment, schema, permissions or native code changes.

## Verification

- Playwright Chromium and WebKit passed the Today layout checks at 375, 390, 430, 899, 900, 1216 and 1440px. This included keyboard jumps, the Calendar and overdue shortcuts, clearance above the tabs, progress after completion and Undo, and 115% CSS zoom on the four main sections at 375px. The final Join label and size checks passed in both browsers.
- Each browser passed all 23 replay scenarios. Eleven exercise the original app and twelve exercise the new one, including the new desktop meeting card. No unexpected external requests or uncaught page errors. The [replay guide](../evidence/02/README.md#replay) lists the actions, setup and expected results.
- Compared the [twelve matched stills](../evidence/02/README.md#stills) across both themes and sizes, plus three scrolled views. Each browser passed all four sweep checks, including live motion settings, theme changes, clear and Undo on the phone, and advancing a day on desktop. The [motion frames and measured angles](../evidence/02/README.md#motion) show the moving beam against the fixed grid.
- In Chromium the interactive architecture diagram highlighted the Web app for day selection, AppSync and DynamoDB for Tasks, calendar sync and the two providers for meetings, and the agent path for the daily brief. No overlap observed.
- Backend TypeScript passed with ignored local environment declarations. The isolated reader browser security check passed. Lint passed with the two existing Date warnings in App and DesktopApp.
- The Web and iPhone builds passed. The Web build retained the sign-in chunk size warning.
- `npm test -- --maxWorkers=3` passed all 1,718 tests in 100 files at `b87da2c`. Earlier runs under high machine load exceeded the timing limits for the briefing preview parser, Lambda runtime and local key setup tests. The final run used the original limits and unchanged tests.

## Comments

2026-12-11 — Implemented and verified locally for [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) in `e35cd4d` and `b87da2c`. All eight ticket checks passed in the demo scope described above.
