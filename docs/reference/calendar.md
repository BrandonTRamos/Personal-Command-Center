# Calendar

Read-only Google and work Outlook events. Phone day view in `src/screens/Calendar.tsx`, desktop week in `src/desktop/CalendarDesktop.tsx`. Both display stored `Event` rows.

## Phone header and calendar filters

- The pinned header in `src/screens/Calendar.tsx` includes the sync pill (`syncPillLabel` in `src/lib/events.ts`, `useSyncNow`). Tap a day or swipe for another week.
- Phone filters are single-select, horizontally scrollable and session-only. Apply `matchesCalendarFilter` to week dots, all-day events and timed blocks without resetting scroll. Offer Show all on an empty filtered day.
- See `CALENDAR_NAMES` and `CALENDAR_COLORS` in `src/lib/calendars.ts`. Limit header height to 60% of available content and scroll it internally on short screens or zoom.

## Phone timeline, focus gaps, meeting Join and scrolling

- Show 24 hours at 56px per hour. `src/lib/timeline.ts` shares labels, columns, current-time position, scroll targets and gaps with the desktop week and Today.
- Place overlapping `.cal-ev-wrap` blocks side by side. Put time beside the title below 50 minutes. Only full-width blocks lasting at least 50 minutes show extras. Join takes precedence over `.cal-ev-merged` (`mergedLabel` in `src/lib/calendars.ts`).
- Keep `.cal-ev-join` beside `.cal-ev` to avoid opening `EventSheet`. Use `linkAttrs(e.meetingUrl, isAppleMobile())`, enlarge the tap area with `::after` and reserve title space via `data-has-join`.
- `freeGaps` and `gapLabel` find gaps of 60+ minutes strictly between merged busy intervals using visible timed events. Recompute on filter change. Use dashed boxes inset 4px vertically with `aria-hidden` and `pointer-events: none`.
- Put today's time in the gutter behind blocks. Outside the band from `.cal-head` to `--tabbar-clear` offer directional Back to now above the bar with smooth scrolling. Tap events for details.
- `scrollTarget` opens one hour before now today (or just before an earlier event), otherwise half an hour before the first event or 8 AM. Re-aim only on day change or first event arrival. Swipe the timeline with `DaySwipe` for adjacent days.

## Desktop week, bars, scrolling and Tasks

- `src/desktop/CalendarDesktop.tsx` opens the current week or `initialDay` from Today. The full-width header includes dates, Today, arrows and independent calendar checkboxes. Filters leave Tasks unchanged.
- `layoutWeek` in `src/lib/weekLayout.ts` separates all-day and multi-day bars above hours from timed blocks. An end at exactly midnight contributes nothing to the next day.
- Join bars across adjacent days sharing any stored event copy. Cut at week edges. Keep distinct daily repeats separate. Show actual start/end for timed bars, using dates for spans of a week or longer.
- Clicking a bar chooses the day merged from the most calendars, otherwise its first day that week. Open the shared `EventSheet` as a dialog and return focus to the event on close.
- Hours start at 7 AM–7 PM and expand for early/late blocks independent of filters. Scroll `.wk-scroll` beneath pinned `.wk-top`. Give more than three rows of bars their own scroll.
- `weekScrollTarget` uses `scrollTarget` near now this week or the earliest event otherwise. Move only for week change or first data arrival. Preserve visible time when later sync adds earlier hours. Use `scroll-margin-top` on events. Scroll padding makes pinned clicks move the hours.
- `weekColumns` in `src/lib/timeline.ts` allows 48px per timed event plus gutters, counting short blocks in overlaps. Align headings, bars and hours. Allow internal horizontal scroll in crowded weeks.
- Pin Tasks below the bars. `weekTasks` in `src/lib/weekTasks.ts` uses `tasksOn` including follow-ups, leaving empty days blank. Today separates late work in red from due counts. Past days count still-open work as due. Click through to `useToday` on that day.

## Merging events and EventLink choices

- `useEvents` applies `mergeEvents` in `src/lib/mergeEvents.ts` only for display. Push still uses each stored copy. Filters keep a merge if any calendar matches.
- Auto-merge requires different calendars, same day, matching start minute or both all-day, and equal titles or a meaningful shared word. See `sameTitle`, `similarTitles` and `COMMON` for case, apostrophes and excluded terms including out-of-office.
- `CALENDAR_PRIORITY` in `src/lib/calendars.ts` selects title, place and notes, favouring personal over birthdays and holidays. Span earliest start to latest end, preserve meeting and Google links and all `copies`. Split edge colour between first two calendars (`eventColors` and `mergedAttr`).
- List each calendar and differing titles/times in details. `src/components/EventMerge.tsx` offers Same as… for another calendar that day and Not the same event to split.
- Store whole-series choices as `EventLink`. `seriesKey` drops only the final per-day `#<date>` suffix because calendar IDs can contain #. Strip Google repeats' `_<start>` and Outlook's `:<start>`. Contacts birthdays span years.
- Google holiday IDs vary yearly. Use `seriesKey({ id, title })` with `<calendar>:holiday:<title>` ignoring case, spacing and apostrophe style. A same choice merges occurrences overlapping on a day.
- For a desktop multi-day bar, `mergeChoices` offers overlapping events on any of its days that week, once per series with weekday. `sameRules` saves for each day's leading copy.
- Show choices immediately. On failure `src/lib/useEventLinks.ts` restores state with a red message.

## Event details, links and copying notes

- Include Open in Google Calendar at bottom and in event details. Outlook has no per-event link.
- `src/components/EventDetails.tsx` handles Copy on both layouts. Preserve full notes and line breaks, confirm success and hide Copy without notes.

## Sync status, refresh and failures

- `amplify/functions/calendar-sync` copies Google owned/editable calendars, holidays, birthdays and the optional Outlook feed every ten minutes. Only Lambda talks to providers.
- One `CalendarSync` row per source (`google` and configured `outlook`). `toSyncState` in `src/lib/events.ts` prioritizes either error, otherwise the older timestamp.
- Phone pill and desktop `src/components/SyncStatus.tsx` invoke `syncCalendars` asynchronously (`calendarSync` in `amplify/data/resource.ts`). Wide rail shows short status, narrow rail a dot. Both expose full status on hover/focus.
- `useSyncNow` in `src/lib/useEvents.ts` shows Syncing until `lastRun` (oldest `syncedAt`) advances or 90 seconds elapse. Demo simulates sync. Reserved concurrency 1 in `amplify/backend.ts` prevents timer and button overlap. Lambda retries queued work.
- Diff each source separately using the `outlook:` prefix. Failed fetches preserve that source's events. Never include the feed URL in errors.
- One brief item per source and failure streak after an hour, attributed to Command Center and naming Google Calendar or Outlook (`failingSince` and `alertedAt`).
- Sandbox cannot reach Outlook. Use fictional samples. Demo Work IDs carry the same prefix.

## Google sync, birthdays and holidays

- Amplify secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`. See `scripts/google-auth.mjs` and `docs/connect-google-calendar.txt` for setup.
- `google.ts` handles selection and mapping without AWS imports. `handler.ts` does network and storage. Override Work/Family/Personal name mapping with `CALENDAR_MAP` in `resource.ts`. Many calendars can share a name.
- `pickCalendars` and `toStoredEvent` always include `#holiday@group.v.calendar.google.com` subscriptions and contacts' birthdays, even with overrides. Renaming remains possible.
- Map `eventType: 'birthday'` from any calendar and legacy `#contacts@group.v.calendar.google.com` events to Birthdays. `dropDuplicateBirthdays` keeps one per title/day, preferring primary.
- `birthdayTitle` names the person and occasion, including anniversaries. Keep only the first holiday description line (Public holiday or Observance) for future filtering. Both layouts offer both calendars.

## Multi-day events and merging across midnight

- `toCalendarEvents` in `src/lib/events.ts` splits all-day and overnight events into at most 31 daily parts. Keep all-day events off hourly timelines. Split timed ones at midnight, with no extra part for an exact midnight end.
- Use `<stored id>#<date>` within one `seriesKey`, with per-day label and full `span` via `spanPart`. Details use `spanLabel`. `listTime` in `timeline.ts` shows Until or All day instead of 12 AM.
- Up next counts to the actual end, including middle days, unless a later event is in progress. Schedule names whole middle days beside its heading. Desktop week renders one bar.
- Merge using actual start minute even on later days. Derive parts from the combined full span. `carriedOver` events cannot pull phone opening time back to midnight.
- Remind once per stored event.

## Outlook sync and recurrence

- Read the published .ics feed from Amplify secret `OUTLOOK_ICS_URL` (`docs/connect-outlook-calendar.txt`). Treat the URL as a password. Never include it in code, history, logs, errors or chat. Removing the secret removes stored Outlook events.
- `outlook.ts` and `outlook.test.ts` cover folded lines, Windows-to-IANA zones (fallback `APP_TIMEZONE`), local wall-clock RRULE/EXDATE expansion via `rrule`, RECURRENCE-ID moves and cancellations, midnight-to-midnight all-day events and Teams links.
- Keep Teams `meetingUrl` and remove the Join on your computer block. Skip cancellations and “Canceled:” meetings. Map everything to Work.
- Use `outlook:<UID>` or `outlook:<UID>:<original start>` so moved occurrences update in place.
