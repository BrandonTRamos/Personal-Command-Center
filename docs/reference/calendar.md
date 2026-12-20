# Calendar

## Screens

Radar day view in `src/screens/Calendar.tsx`, week grid in `src/desktop/CalendarDesktop.tsx`

- The phone pins Calendar, month and year, Today when another day is shown, both week arrows and Search above the timeline.
  - Inside the card, the selected date and compact sync pill (`syncPillLabel` in `src/lib/events.ts`, using `useSyncNow`) sit above a seven-day strip.
  - Tap a day or swipe for another week.
  - The selected weekday and number share a green fill, with a dot on each day with matching events.
  - Below that is a single horizontally scrollable calendar filter strip (`All` + `CALENDAR_NAMES` with `CALENDAR_COLORS` dots, in-memory for the session; tapping isolates one calendar and filters week-strip dots, the all-day row and timed blocks via `matchesCalendarFilter` in `src/lib/calendars.ts` without re-scrolling the timeline, showing `"No <Calendar> events this day · Show all"` when the filter hides every event on that day); and its filtered all-day events in an "All day" row.
  - The sticky header scrolls internally above 60% of the available content height so the timeline stays usable on short screens and at increased zoom.
- Below it, a 24-hour timeline (56px an hour, labels in a left gutter): each timed event sits in a positioned `.cal-ev-wrap` holding the full-bleed `<button className="cal-ev">` (tinted and edged in its calendar's colour: Work = the Outlook calendar blue, Family = the shared calendar green, Personal = the private one purple-blue, Birthdays rose, Holidays teal; `CALENDAR_COLORS` in `src/lib/calendars.ts`), with title, time and place; overlapping events sit side by side; short ones (`< 50 min`) put the time beside the title.
  - Full-width blocks of at least 50 minutes show an overlaid sibling `Join ↗` link (`.cal-ev-join`, `linkAttrs(e.meetingUrl, isAppleMobile())`, `::after` tap-area expansion, reserving right space via `data-has-join` so titles truncate cleanly) when `meetingUrl` is set without opening `EventSheet`, or a subtle merged-calendar pill (`.cal-ev-merged`, `mergedLabel` in `src/lib/calendars.ts`, e.g. `"Work + Family"` or `"Work + 2"`) beside the title when merged across calendars (`Join ↗` wins when both apply); both hide on short (`< 50 min`) or overlapping narrow blocks.
  - Quiet dashed focus-gap boxes (`freeGaps`/`gapLabel` in `src/lib/timeline.ts`, `aria-hidden`, `pointer-events: none`, inset 4px vertically) label open stretches of 60+ minutes strictly between consecutive merged busy intervals of the day's visible timed events and update live with the calendar filter.
  - A line with a dot marks the current time on today; when scrolled above or below the visible band between `.cal-head` and `--tabbar-clear`, a floating `↑ Back to now` / `↓ Back to now` pill centered above `--tabbar-clear` scrolls smoothly back to it.
  - Tapping an event opens its details sheet
- The current time appears in the phone gutter, with a dot and line behind timed blocks.
  - The desktop card has a week heading and arrows, paired weekdays and dates, a tinted today column, coloured event blocks and an accent fill on the selected event.
  - The range still expands for early, late and multi-day events.
  - `weekColumns` in `src/lib/timeline.ts` allows 48px per timed event plus gutters, accounting for short blocks in overlap checks.
  - The headings and both event grids share the same widths.
  - An exceptionally crowded week can scroll sideways inside its card.
  - Event details and independent calendar checkboxes stay beside the week, or below it on narrow desktops.
- Opens near what matters: an hour before now on today (or just before an earlier event), else half an hour before the day's first event, else 8 AM (`scrollTarget`); it re-aims only when the day changes or its events arrive.
  - Swipe the timeline left/right for the next/previous day (`DaySwipe`)
- Layout logic (hour labels, side-by-side columns, current-time position, where to open, focus gaps) is in `src/lib/timeline.ts`, shared with the desktop week grid and Today card
- Same event on several calendars (e.g. a work invite also on the Family calendar, or a Personal + Family pair): shown as one, everywhere events appear (phone and desktop), display only.
  - `mergeEvents` in `src/lib/mergeEvents.ts`, applied in `useEvents`: on the same day and different calendars, events merge automatically when they start at the same minute (or are both all-day) and their titles match apart from case or share a meaningful word (common words like meeting, sync, team, day, birthday and "brandon", small filler words like out, off and all, and out-of-office words like office, OOO and PTO don't count; curly and straight apostrophes are the same, `sameTitle`).
  - The merged event takes the title, place and notes of the highest-priority copy (Work > Personal > Family > Birthdays > Holidays, so your own copy of a birthday or holiday wins), spans the earliest start to the latest end, keeps any meeting link and Google link, and lists every copy in `copies`.
  - Its colour edge splits between the first two calendars (`eventColors`/`mergedAttr` in `src/lib/calendars.ts`; CSS under "Merged events").
  - The event sheet (and desktop details panel) lists each calendar with that copy's title/time where different, and `EventMerge` (`src/components/EventMerge.tsx`) offers "Same as…" (pick an event on another calendar that day to merge with) and "Not the same event" (split a merge).
  - Both are saved as `EventLink` rows for the whole series (`seriesKey`: the per-day `#<date>` suffix at the very end of a display id is dropped, never more, since holiday and contacts calendar ids contain `#` themselves;
    - Google repeats drop their `_<start>` suffix, so a contacts' birthday is one series across years, Outlook's their `:<start>`;
    - Google makes each year's holiday a separate event with a date-prefixed id, so events on a holiday calendar are keyed by calendar and title instead (`<calendar>:holiday:<title>`, case, spacing and apostrophe style ignored), each holiday its own series that carries over to next year; it takes the event, `seriesKey({ id, title })`), so they apply to every occurrence;
    - a "same" choice merges occurrences that overlap on a day.
  - Choices show at once and are undone with the red message if saving fails (`src/lib/useEventLinks.ts`).
  - Desktop and phone calendar filters show a merged event while any of its calendars matches (`matchesCalendarFilter`).
  - Push reminders (notify) still see each calendar's copy
- At the bottom: an "Open in Google Calendar" link.
  - An event's details sheet has the same link, except for Outlook events (the feed has no per-event link)
- In the event details sheet and desktop panel, Copy beside the notes puts their full text on the clipboard, including line breaks.
  - It says Copied on success.
  - Events with no notes have no Copy button (`src/components/EventDetails.tsx`).

## Sync (Google and work Outlook)

- Read-only.
- A scheduled Lambda (`amplify/functions/calendar-sync`, every 10 min) copies events from all of one Google account's calendars (owned or editable, plus its holiday calendars and contacts' birthdays), and from Brandon's work Outlook calendar, into the `Event` model; the app reads `Event` and never talks to Google or Outlook.
- `CalendarSync` has one row per source (`google`, and `outlook` while the feed is set) with the last sync time or error; `toSyncState` in `src/lib/events.ts` combines them for the status line (an error from either wins; otherwise the older sync time).
- Sync now: the compact sync pill in the phone Calendar header and the refresh icon with a status dot and full status on hover or focus in the desktop rail (`src/components/SyncStatus.tsx`) call the `syncCalendars` mutation, which invokes calendar-sync asynchronously (`a.handler.function(calendarSync).async()`, so it returns at once).
  - The button says Syncing until the CalendarSync rows record a newer run (`lastRun` = the oldest row's `syncedAt`; `useSyncNow` in `src/lib/useEvents.ts`), at most 90 s; demo mode just pretends.
  - calendar-sync has reserved concurrency 1 (`amplify/backend.ts`) so the timer and the button never run it twice at once; a run that has to wait is retried by Lambda.
- Credentials: Amplify secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`.
  - Get the refresh token with `scripts/google-auth.mjs`.
  - Setup guide: `docs/connect-google-calendar.txt`.
- Calendars map to Work/Family/Personal by name; override with `CALENDAR_MAP` in the function's `resource.ts` (many calendars can share a name).
- Birthdays and holidays (`pickCalendars`/`toStoredEvent` in `google.ts`): every subscribed holiday calendar (id ending `#holiday@group.v.calendar.google.com`) syncs as Holidays, and contacts' birthdays as Birthdays, even when `CALENDAR_MAP` is set (it can still rename one).
  - Birthdays come as `eventType: 'birthday'` events on the primary calendar (moved to Birthdays whichever calendar holds them) or from the older contacts calendar (`#contacts@group.v.calendar.google.com`); `dropDuplicateBirthdays` keeps one per title and day, preferring the primary calendar's.
  - Titles always say whose birthday it is (`birthdayTitle`: "Mom" → "Mom’s birthday"; anniversaries likewise).
  - A holiday keeps only Google's first description line ("Public holiday" or "Observance") as its note, so observances can be filtered later.
  - Desktop calendar filters have both; the phone has no filters.
- Sync logic with no AWS imports is in `google.ts`; `handler.ts` does the network and data calls.
  - `src/lib/events.ts` turns stored events into per-day display events (`toCalendarEvents`): all-day events are expanded per day and kept out of the hourly timelines; a timed event that runs past midnight shows on every day it covers (start to midnight, whole days between, midnight to its end; an end at exactly midnight adds nothing to the next day), up to 31 days for either kind.
  - Those parts get ids `<stored id>#<date>` (so `seriesKey` keeps them one series), their own labels ("10:00 PM – Wed 2:00 AM", "Until Wed 2:00 AM", "Until 2:00 AM") and the whole `span`:
    - the details show it (`spanLabel`),
    - Up next counts down to its real end (a trip's middle day is on now all day, "Now · ends in 21h", unless a later-started event is on; it stays on Calendar),
    - list rows show "Until 2 AM" or "All day" instead of "12 AM" (`listTime` in `timeline.ts`),
    - automatic merging compares later days' parts by the minute they really started,
    - a merged event spans the earliest start to the latest end of its copies (each day's part and label from that whole span, `spanPart`; title, place and notes still by calendar priority),
    - the desktop grids show each part from midnight (widening to fit it, like any event),
    - and the rest of an earlier day's event (`carriedOver`) doesn't pull the phone timeline's opening spot back to midnight.
  - Push reminders use the stored rows, so they go out once.
- Work Outlook calendar: read from its published .ics link in the Amplify secret `OUTLOOK_ICS_URL` (setup: `docs/connect-outlook-calendar.txt`).
  - The link is effectively a password to the work calendar: never put it in code, commits, logs, error messages or chat.
  - No secret set = no Outlook events (any already stored are removed).
  - Parsing is in `outlook.ts` (pure, tested in `outlook.test.ts`): folded lines, Windows time zone names (mapped to IANA, falling back to `APP_TIMEZONE`), RRULE/EXDATE expanded with `rrule` in local wall-clock time, RECURRENCE-ID moves and cancellations, Outlook's midnight-to-midnight all-day events, Teams links (as `meetingUrl`, with Outlook's "Join on your computer…" block dropped from the description).
  - Cancelled events and "Canceled:" meetings are skipped.
  - Everything maps to Work.
  - Ids are `outlook:<UID>` or `outlook:<UID>:<original start>` per occurrence, so a moved occurrence updates in place.
- Each source is diffed only against its own stored events (Outlook's by the `outlook:` prefix), so one failing leaves the other's events alone, and a failed fetch keeps that source's old events.
  - Errors never include the feed link.
  - The sandbox can't reach outlook.office365.com, so tests use Outlook-shaped sample data.
- Without a backend the app shows generated demo events (Work ones carry `outlook:` ids, so the demo behaves like the real thing).
- Calendar sync failing for over an hour posts one brief item (source "Command Center") per failure streak and source, naming Google Calendar or the Outlook calendar (`failingSince`/`alertedAt` on that source's `CalendarSync` row).
