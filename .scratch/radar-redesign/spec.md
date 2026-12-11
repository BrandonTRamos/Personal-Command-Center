# Radar for Command Center

Status: done

**Scope** — Presentation only, across the Web app, Installed web app and iPhone app. Use the approved Radar design in both Light and Dark. Preserve every existing capability and its result.

## Problem Statement

I want to see my next meeting, the one-off items my agents have sent me and the work still on my plate at a glance. I want to recognize the same app on my computer and my iPhone. I like the exact Radar layout, colours and motion. I also rely on controls and edge cases that a mockup with a single sample day cannot show.

In particular, I need **Your brief** in front of me on my phone. It contains individual items from agents. A Task count or a news digest in that space would hide the things I need to act on. When I go to **Briefings** I want to browse all the editions still available. When I pick a destination in **More** I want the full working page.

## Solution

Use [the approved interactive prototype](../../docs/mockups/radar/index.html) as the visual reference. Open the HTML locally, select **Radar**, and use Web, Mobile or Both. Try Light and Dark, scroll within each surface and open the other screens. The controls around the previews, phone frame, simulated status bar, sample records and Reset belong to the demonstration only.

| Approved view | Light | Dark |
| --- | --- | --- |
| Today, desktop and phone | [Light Today](../../docs/mockups/radar/today-light.png) | [Dark Today](../../docs/mockups/radar/today-dark.png) |
| Briefings, desktop and phone | [Light Briefings](../../docs/mockups/radar/briefings-light.png) | [Dark Briefings](../../docs/mockups/radar/briefings-dark.png) |

**Two requirements govern every screen.** Match the appearance of the last animated Radar prototype. Match the functionality of the app before this change. The starting point for this spec is commit `7991e97`. Include any functionality added to the app before implementation, too.

- Use the prototype for geometry, hierarchy, illustration, type, spacing, colour and motion. The stills show the same design with motion at rest. Follow Radar throughout, including the pages behind More.
- Use the app for what is shown, which records qualify, what each action does, which controls exist and when they appear. Keep real links, metadata, editing, errors, confirmations, gestures, keyboard access, privacy and accessibility even where the mockup abbreviates them.
- Repositioning a control or showing the same data in a different card is a visual change. A different action, additional permission, extra required tap, new notification, changed default, lost field or different saved result is a regression.
- Where the sample omits a control, fit the existing control into the corresponding header, card, row or sheet using Radar styling. Keep it as directly accessible as it is today. If an exact visual match would require removing or changing a capability, preserve the capability and flag that specific discrepancy for review. Do not silently change behaviour to match a screenshot.

## User Stories

### Everyday use

1. As Brandon, I want the same Radar layout in Light and Dark, so that changing appearance never moves a control.
2. As Brandon, I want System appearance and my saved choice respected from first paint, so that the screen follows my device when I choose Auto.
3. As Brandon, I want the radar to sweep smoothly and light up each contact as it passes, so that the icon feels alive without distracting me from the text.
4. As Brandon, I want Reduce Motion to leave a complete, still radar, so that animation is optional.
5. As Brandon, I want the five familiar phone tabs, active pill and badges, so that I can tell where I am and what is new.
6. As Brandon, I want a compact desktop rail with recognizable icons and discoverable names, so that I can reach every page, Search, Settings, theme and sync controls.
7. As Brandon, I want my search shortcuts, search results, notification taps and Back actions to keep opening the same places, so that I can resume a workflow from any entry point.

### Today

8. As Brandon, I want Up next first on the phone, so that I can join a meeting immediately.
9. As Brandon, I want the rest of that card to keep opening event details, so that looking up an address never joins a call.
10. As Brandon, I want to see ongoing meetings, conflicting events and the end of my day accurately, so that a mock countdown never substitutes for my calendar.
11. As Brandon, I want Your brief directly beneath Up next on the phone, so that I can see incoming agent items without going through Tasks or Briefings.
12. As Brandon, I want the agent name, message and links on every brief item, so that I can act with context.
13. As Brandon, I want to clear an item, Make task, Snooze or Undo in place, so that managing my brief takes the same effort as today.
14. As Brandon, I want open and done counts and a compact all-clear state, so that I can see progress and undo the last change.
15. As Brandon, I want Tasks and Schedule below my brief, so that I can review either for the day I am looking at.
16. As Brandon, I want day controls, day swipes, row gestures and Add task to agree on the selected day, so that I never reschedule or create work for the wrong date.
17. As Brandon, I want desktop task progress and the queue on the left, so that I can see and complete my work in one place.
18. As Brandon, I want Up next, Your brief and a short Briefings preview together on the right, so that I can scan them without losing my queue.
19. As Brandon, I want my full schedule, day summary, overdue indicators and research shortcuts to stay available, so that the compact design preserves the information I use.

### Calendar, Tasks and Briefings

20. As Brandon, I want the phone day timeline and desktop week grid in Radar colours, so that I can distinguish calendars, overlaps, all-day events and merged events.
21. As Brandon, I want to inspect an event, copy notes, join, follow a link or resolve a duplicate as before, so that the calendar remains useful beyond its preview.
22. As Brandon, I want Upcoming, Waiting and completed work, with my groups, filters, counts and search, so that I can find the same Tasks.
23. As Brandon, I want my dates, times, categories, notes, priorities, reminders, repeats and follow-ups preserved, so that my Tasks keep their meaning.
24. As Brandon, I want to add, edit, reorder, move, complete, reopen and undo work on either device using the controls available there, so that I can keep my current habits.
25. As Brandon, I want a featured edition and a compact, scrollable list in Briefings, so that I can see beyond three editions without leaving the page.
26. As Brandon, I want to browse by day and category and see accurate unread indicators, so that I can find an older edition without marking it read.
27. As Brandon, I want to read the complete published HTML, use its links and interactions, mark all read and confirm deletion, so that the reader keeps its current capabilities.

### More and the remaining screens

28. As Brandon, I want every More tile to open its full destination with a way back, so that I can do the work indicated by its summary.
29. As Brandon, I want to capture, edit, research and follow up on Notes and make Tasks from them, so that research stays connected to my work.
30. As Brandon, I want my House views, Jobs, Vendors, Home profile and Service history intact, so that upkeep, booking and scheduling remain reliable.
31. As Brandon, I want to filter, track, edit and finish Orders, so that I can follow a delivery from purchase to arrival.
32. As Brandon, I want the full Net worth chart, Accounts, Balances, Holdings and Fidelity review, so that I can update and check my figures as before.
33. As Brandon, I want Hide amounts and the privacy of the More tile preserved, so that financial details stay hidden wherever I expect.
34. As Brandon, I want my existing AWS status, cost views and control safeguards, so that a new visual treatment never changes which actions are available.
35. As Brandon, I want Settings, Appearance, notification permissions, sync, updates and sign-out to work exactly as they do on each client, so that I stay in control of my device.
36. As Brandon, I want sheets, drafts, focus, scroll position and selections to survive a theme change, so that I can finish what I started.
37. As Brandon, I want long text, empty screens, offline copies, loading states and failed saves to remain legible and actionable, so that the design works on real days as well as the sample day.

## Implementation Decisions

### Use one design on the existing clients

- Restyle the shared screen components, desktop compositions, phone tab bar, desktop rail, rows, cards, sheets and dialogs. Keep the existing page and sheet ownership, navigation callbacks, loading boundaries, data hooks, selectors and mutation handlers. Keep the shared web code and bundled iPhone shell per ADR 0005. Radar replaces the in-app styling. There is no layout preference.
- Preserve the current 900 CSS pixel desktop breakpoint. Compare at **390 × 844** on the phone and **1216 × 844** on desktop. These are the inner app surfaces. Allow normal reflow at other widths, safe area insets, keyboard clearance, zoom and large text. Do not shrink a fixed canvas to fit a real device.
- Use Manrope, tabular figures, the reference line icons, tight heading tracking, and restrained elevation. Phone content has 18 px side insets, 13 px between Today cards, 18 px card radii, 1 px borders, 29 px Today title, 26 px brief heading, 15 px body and 11–13 px metadata. Desktop has an 84 px rail, 41 px horizontal and 32 px top content insets, a 36 px Today title, 20 px section titles and a 42 px task readout. Use the reference for per-screen differences.
- Express both appearances through shared colour tokens. Match the first paint and browser bar to the resolved appearance. Preserve System, Light and Dark, including Auto in More, the desktop selector, Settings and device-local persistence. A theme change is a repaint. Keep the selected date, page, filters, focus, scroll position, expanded rows, sheets, reader selection and unsaved text.

| Role | Light | Dark |
| --- | --- | --- |
| Page / surface | #F3F6F8 / #FFFFFF | #101419 / #1A2026 |
| Primary / secondary text | #13222D / #566878 | #F2F5F8 / #A2B0BC |
| Rules / dividers | #DDE5E9 | #2A343D |
| Accent / primary action / selected tint | #006D56 / #00785E / #DCF4EB | #76EFBF / #77EDBD / #1B3C35 |
| Overdue text / fill | #B33325 / #FFEDE9 | #FF9589 / #3B2829 |
| Join fill / label | #4D58BB / #FFFFFF | #BFC6FF / #1A1B38 |

Keep the illustrated green radar surface distinct from the lavender Up next card. Match the reference gradients, dot pattern, borders, glow, separators, thumbnail artwork, active fills and shadows in each theme. Preserve semantic colours and labels for calendars, statuses, urgency and financial changes. Use local artwork and existing assets. No image lookups or third-party requests.

### Radar motion

- Reuse one visual treatment for the desktop progress dial and phone brief dial. The desktop dial occupies about 91% of its card height. The phone dial sits at the right of the brief header at 78 px high, shrinking to 45 px when clear. Preserve the small sweeping brand mark on the desktop rail.
- Match the approved animation. The beam starts 32° above the rightward horizontal and sweeps clockwise at constant speed once per **5.2 seconds**. The translucent green trail moves with the bright leading edge. The hub, crosshairs, four rings, contacts and progress ticks stay fixed in place.
- As the sweep hits each off-centre contact, its core grows to about 1.45 times its diameter, then settles. A thin echo ring expands and fades within 18% of a turn. Keep the centre steady. Contacts hint at open items, with the reference's bounded set of positions. The text carries the exact count. Zero open items leaves the hub and sweep without false contacts.
- Keep the animation phase through live updates, completion, Undo, pane and theme changes. Avoid per-frame application renders, new data timers or network work. Respect the system's reduced-motion setting at startup and when changed. In that mode show the still reference with no sweep or pulses. The dial is decorative, cannot intercept input and does not announce motion. Leave the installed icons and launch mechanism alone.

### Today on the phone

1. **Header.** Keep the Today title, date, round Search and Add task controls. Keep access to Settings, the day headline and tappable event, due and overdue counts in the compact header treatment. Keep the existing research indicator and its one-update versus multiple-update destinations. The header, Up next and brief refer to today even when the day below changes.
2. **Up next.** The first card is the meeting card. Use the small status dot, countdown, title and time, with a separate Join pill when a meeting link exists. Retain calendar colours, merged calendar indication, place and calendar metadata, time strip, active-event state, details and provider-specific links. Keep the empty-day and tomorrow fallback. Preserve the rules for out-of-office, all-day and background events.
3. **Your brief.** Place the green radar card immediately below Up next. Render every currently visible one-off agent summary, including newly arrived and resurfaced items. Use the existing open and done counts. Show the source, linked text, right-hand circular completion control, agent links and compact Make task and Snooze pills. Allow natural wrapping. Keep one inline snooze chooser at a time, the existing choices, carried-over dates, source and link transfer on task creation, and eight-second Undo for each action. Leave Undo reachable below the collapsed all-clear card. Never fill this slot with Task progress, a Task list, research or published HTML.
4. **Tasks and Schedule.** Apply the two-segment treatment below the brief, Tasks first. These are two views of the existing day's content. Retain the day stepper, previous and next navigation, swipes and return to today. Both views and Add task share the existing shown day. Preserve All tasks and the Calendar link for that day. Swipes beginning on a Task belong to the row. Keep tap for details, swipe right for Done, swipe left to advance the due or follow-up day, press-and-hold reorder and Undo. Keep phone rows free of desktop checkboxes.
5. **Lower content.** Keep the research shortcut and compact Briefings treatment separate from the brief. Keep the existing newest-unread entry point, unread count and visibility rules. Use the compact list styling for available previews. The mockup's two sample rows do not impose a new fetch, a read action or a required record count.

### Today on desktop

- Follow the asymmetric two-column reference, approximately 1.38 to 1 with a 21 px gutter and 19 px between cards. Keep the date and Today heading on the left and research and Add task on the right. Preserve greeting and day navigation information in the corresponding header areas.
- **Left column** — Task progress, then Task queue. Bind the remaining number to the existing day list, including the applicable overdue work and waiting follow-ups. Show completions using available completion dates for that day and label the day unambiguously. Segments are a visual summary of done and remaining work. No persisted progress, changed inclusion rules, extra history fetch or invented totals. Retain the existing ordering, links, due tags, notes, checkbox, move, edit, Undo, All tasks and Add task actions.
- **Right column** — Up next with the time strip, Your brief with agent icons and individual actions, then the compact Briefings preview. Use the same event and meeting-link rules as the phone. Keep the full existing events timeline, all-day items, overlap layout, day arrows, Back to today and Google Calendar access available with the schedule. Preserve desktop brief links, completion, per-item actions and Undo. Sample Review and Join controls must map to real existing actions. Never substitute a simulated confirmation for the action.

### Navigation and full destinations

Use the prototype for each destination's visual composition. Apply the same treatment to states and controls only present in the app.

| Surface | Presentation and behaviour to preserve |
| --- | --- |
| Phone navigation | Floating frosted capsule with Today, Calendar, Tasks, Briefings and More. Keep the selected pill, unread and research indicators, scrolling title bars and room to reach the final row. Notes, House, Orders and Net worth keep More selected with Back to More. AWS opens full screen and returns to More. Retain tab reselection, Search, notification and deep-link behaviour. |
| Desktop navigation | Use the narrow icon rail and selected tile. Keep each existing desktop destination directly accessible, including House. Preserve theme, Search, Settings, sync status and refresh. Retain names for keyboard and screen-reader users and reveal icon labels on focus and hover. The sample ellipsis does not require a new desktop route. |
| Calendar | Match Radar's day strip, event colours, type, cards and desktop grid. Keep the real 24-hour phone timeline, week controls, scroll targeting, day swipe, all-day and timed layouts, filters, gaps, now marker, event details, merge choices, copy, meeting and calendar links. Keep the desktop week and detail panel. The sample's short list and fixed hours cannot limit the real day. |
| Tasks | Use the segmented views, chips, grouped panels and desktop secondary column. Preserve desktop Quick add and search, sorting, counts, priority, categories, sources, notes, reminders, repeats, Waiting, follow-ups, grouped reorder, Move to Today exclusions, rescheduling, Undo and completed-work controls. Retain the floating add control, date picker and validation. |
| More | Four tiles followed by the full-width AWS card and utilities. Preserve live summaries, badges, cache fallbacks, push status, theme control and sync action. No financial amounts and no additional AWS check on this page. Every tile opens the complete destination, including its existing actions. |
| Notes | Style quick capture, Research, filters, compact notes, dossiers, answers and sheets as in Radar. Keep ordering, findings, follow-ups, seen state, editing, delete confirmation and conversion to a Task. |
| House | Use the illustrated summary, segmented views, Job rows and desktop detail area. Keep Home, Upcoming, Checklist, History, setup, scheduling, Booking, Waiting, Postpone, Home facts, Vendors, Service details and archive flows. Keep the same Occurrences shared with Today and Tasks under ADR 0001. |
| Orders | Keep the status tiles, delivery cards, status accents and desktop detail treatment. Preserve all statuses, counts, filtering, arrival windows, group ordering, tracking and order links, edit sheet, Mark arrived, Done gestures and deletion rules. Use local generic artwork when there is no product image. |
| Net worth | Match the total, change, chart, period controls, Assets, Debts, Kind breakdown and Account rows. Keep chart inspection, start date, Out of date indicators, reminders, Hide amounts, history, Closed Accounts, Fidelity review and Holdings. Preserve the Balance-based calculations and privacy rules of ADRs 0002 and 0003. |
| AWS | Use Radar status rows, cost charts and detail cards. Keep the three independently collapsed sections, existing data freshness, refresh costs, project and period choices, instance eligibility, actions, confirmations, deployment details and errors. |
| Settings, sync, Search and overlays | Carry Radar typography, grouping, inputs and action colours into existing sheets, dialogs and utility rows. Keep their actual fields, validation, status messages, permissions and routes. Retain shortcut keys, keyboard focus, swipe dismissal, Escape, safe areas, stacked confirmations and unsaved input. The demo's stand-alone utility screens and switches do not define new settings or navigation. |

### Briefings

Keep these separate from the one-off items in Your brief. Use the reference's illustrated cover, title, deck, category, time, unread marker and Read briefing treatment, followed by compact, divided earlier editions. Use the globe, film reel, conversation and chart illustrations for News, Film, Social and Personal. Keep the real author, read time, preview, day grouping, unread count, retention information and Mark all read action wherever supplied.

- **Phone.** Feature the newest unread edition, falling back to the newest. Keep All and category filtering. The default list omits the feature, while category results can include it. Keep the unread-dot rules. Use the 108 px cover and compact rows around 64 px high as the sample target. Open the existing full-screen reader with Back and Delete.
- **Desktop.** Match the reference's broad featured area on the left and dense, scrollable list on the right. Retain the working split reader and its current selection, initial loading and read timing. Put the selected edition's real content in the reading area and retain the list alongside it. A cover or Read briefing affordance must never gate an article that already opens automatically. Preserve Latest and the existing category access to older editions.
- **No three-edition ceiling.** The desktop Latest grouping of three is not a limit on the screen. Continue into earlier editions in the same scrollable layout. Use the already retained set, newest first, with existing category and day rules. Do not duplicate the feature in the default feed or count a repeated category appearance twice. Keep three-day retention and all existing loading, unread, read, failure, delete confirmation and offline behaviour. Scrolling past a thumbnail does not mark it read.
- With the reference's 12 sample editions, the design shows five complete entries on the phone and seven on desktop before scrolling, counting the feature. These are density targets at the reference sizes. Longer titles, accessibility settings and real controls may require more room. Every available edition must remain reachable, including the last one above the phone bar. Never truncate the collection or fill it with sample data.

## Testing Decisions

**Acceptance requires two independent comparisons.** Brandon confirmed both. Compare the implementation with the approved Radar prototype for appearance. Compare it with the pre-change app for behaviour. A screenshot cannot prove an action works, and passing functional tests cannot establish a visual match.

### One primary test surface

Exercise the running app in demo mode through its rendered screens with Playwright. Use the existing House and Net worth browser checks as examples of navigation through accessible controls, real interactions, responsive layouts, saved-state checks and overflow detection. Retain the existing pure logic tests for day selection, events, Tasks, brief actions, Briefings, tabs, More, research, Orders, House, Net worth and AWS. Retain the dedicated real-browser check for the isolated HTML reader and content security policy. No new backend test interface or component-internal test hooks are needed.

Use a repeatable sample day with a fixed local clock, timezone, font, viewport, appearance and fixture data. The reference shows Friday, December 11, 2026 at 9:41 AM in America/New_York. Use the same inputs for each pair being compared. For visual matching, reproduce the reference's example content in demo fixtures where needed. For behaviour, start both versions with the same demo records and saved preferences. Test visible output, accessible names and states, destinations, persisted results, links and observable side effects. Avoid assertions about class names, component trees or animation implementation.

### Visual acceptance

- [x] Capture Today, Calendar, Tasks, Briefings, More, Notes, House, Orders, Net worth, AWS, Settings and calendar sync in both appearances at phone and desktop sizes. Compare the corresponding controls in place where the real app uses a sheet, row or direct destination. Also inspect Search, details, create/edit sheets, confirmations, empty and populated lists, loading, error and all-clear states.
- [x] Compare side by side or overlay matching states at the reference sizes. Inspect order, alignment, typography, line breaks, density, icon artwork, colour, selected states, borders, gradients and elevation. Use reduced motion for deterministic stills. Exclude only the external preview controls, decorative device surround and genuine system chrome. Record each necessary difference caused by an existing capability. Reject unexplained differences.
- [x] Check 375 px and 430 px phones, either side of 900 px and a wider desktop. Verify keyboard and touch access, increased text size, visible focus, readable contrast, at least 44 px touch targets, reachable last rows and no unintended horizontal scrolling. Exercise both Chromium and WebKit.
- [x] With motion enabled, observe a full turn in each theme and size. Check a fixed centre, constant clockwise sweep, one pulse per contact on contact, no jump when changing state, and no movement with Reduce Motion. Change the system preference while open.

### Behaviour acceptance

Replay each workflow on the current and restyled app. Compare the same records, order, counts, selected dates, action outcomes, confirmations, errors and return destinations. Preserve each client's current differences.

| Workflow | Required comparison |
| --- | --- |
| Today and brief | Simulate an arriving item, an item with links, a previous day's snooze returning, one remaining and none remaining. Clear, convert, snooze, cancel and undo, including the last item. Verify source and copied links, deadlines, counts, reappearance and the absence of duplicate Tasks. An HTML edition never enters the brief. |
| Meetings and dates | Try Now, upcoming, overlapping, merged, all-day, out-of-office, no meeting link and no remaining events. Compare details versus Join. Step and swipe away from today, add a Task, follow the Calendar link, return and cross midnight. |
| Tasks and Calendar | Exercise row swipes versus day swipes, desktop controls, reordering shared across screens, notes, filters, overdue rescue, repeats, reminders, waiting follow-ups, booking restrictions, undo and completed-work actions. Compare day/week controls, filter visibility, event merge choices, copy and external links. |
| Briefings | Try zero, one, three, four and twelve editions with mixed categories and read states. Scroll to and open the last edition. Compare filtering, featured selection, active reader, mark-read timing, badges, Mark all read, delete/cancel, missing content and retry. Verify the full interactive HTML remains isolated. |
| Navigation and research | Open every More tile and desktop destination. Test return paths, Settings, Search, keyboard shortcuts, a single research update and several, and existing notification entry points. Verify that opening or dismissing overlays affects only the intended screen. |
| Notes, House and Orders | Capture a note, read findings, ask a follow-up and convert it. Open the same Job through House and Tasks, schedule, book, postpone and inspect history. Filter an Order, follow tracking, edit a delivery window, mark arrived and cancel a deletion. |
| Net worth and AWS | Compare identical totals, chart periods, masking, history, corrections, Closed Accounts and synthetic Fidelity imports. Check dashboard disclosures, refresh behaviour, eligibility, confirmation and cancellation using simulated resources only. Opening More must not trigger an AWS refresh. |
| Shared UI and clients | Compare System, Light, Dark, reload, blocked storage, open forms, focus, scroll and validation. Check offline and saved-copy states, failed saves, sync, notification settings, sign-out and client-specific update surfaces. Use existing isolated fixtures for behaviours unavailable in demo mode. Never exercise live accounts or services for visual evidence. |

Run the repository's normal tests, lint, Web app and iPhone app builds, backend type-check and browser security checks. Include paired screenshots, motion evidence and the workflow results with the implementation review. Record missing coverage explicitly. The UI is ready only when visual differences are accounted for and existing behaviour is preserved.

## Out of Scope

- Any new capability, changed business rule, changed default or removed action. No sample counts, dates, contacts, financial figures, status switches, fake calls or demonstration-only routes in the product.
- Daybreak, Agenda, layout selection, preview device switches, simulated handset controls and Reset. No replacement of the existing System preference or new appearance storage.
- Changes to schemas, APIs, agent tools, permissions, authentication, native bridge, notifications, deep links, calendar integrations, sync, caches, polling, data retention, deployment or billing.
- Changes to the HTML agents publish, reader isolation, network permissions, financial calculations, Fidelity data handling or AWS authorizations. No new image service or external fonts.

## Further Notes

The linked HTML is the frozen visual reference and works offline. Only the Radar selection is approved. The screenshots contain fictional data. Follow ADR 0004 for all future evidence and use only demo records. Keep the prototype outside the shipped app and use the production UI's existing controls and data flows for implementation.

This spec records the design and acceptance criteria. It does not implement or deploy the redesign.

## Comments

2026-12-11 · [PR #109](https://github.com/BrandonTRamos/Personal-Command-Center/pull/109) · Local implementation and verification complete. See the [visual comparison](./evidence/08/README.md#original-integrated-visual-comparisons), [motion evidence](./evidence/08/README.md#integrated-motion), [workflow comparisons](./evidence/08/README.md#original-workflow-results) and [review fixes, updated captures and checks](./evidence/08/README.md#review-follow-up). The [device and live-service limits](./evidence/08/README.md#not-run) still apply. Merge and deployment are separate.
