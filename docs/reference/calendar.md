# Calendar

## Screens

Radar day view in `src/screens/Calendar.tsx`, week grid in `src/desktop/CalendarDesktop.tsx`

- See `src/screens/Calendar.tsx` for the pinned header and sync pill (`syncPillLabel` in `src/lib/events.ts`, `useSyncNow`).
  Tap a day or swipe for another week.
  - Phone filters are single-select, horizontally scrollable and session-only.
    Apply `matchesCalendarFilter` to week dots, all-day events and timed blocks without resetting scroll.
    Offer Show all when filtering hides every event that day.
    See `CALENDAR_NAMES` and `CALENDAR_COLORS` in `src/lib/calendars.ts`.
  - The sticky header scrolls internally above 60% of the available content height so the timeline stays usable on short screens and at increased zoom.
- Phone timeline spans 24 hours at 56px per hour.
  See `CALENDAR_COLORS` in `src/lib/calendars.ts` and `.cal-ev-wrap` in `src/screens/Calendar.tsx`.
  Overlaps sit side by side.
  Events under 50 minutes put time beside title.
  - Only full-width blocks lasting at least 50 minutes show extras.
    Join wins over `.cal-ev-merged` (`mergedLabel` in `src/lib/calendars.ts`).
    Keep `.cal-ev-join` a sibling of `.cal-ev` to avoid opening `EventSheet`.
    Use `linkAttrs(e.meetingUrl, isAppleMobile())`, `::after` for tap area and `data-has-join` to reserve title space.
  - Quiet dashed focus-gap boxes (`freeGaps`/`gapLabel` in `src/lib/timeline.ts`, `aria-hidden`, `pointer-events: none`, inset 4px vertically) label open stretches of 60+ minutes strictly between consecutive merged busy intervals of the day's visible timed events and update live with the calendar filter.
  - Today’s time sits in the gutter behind event blocks.
    When outside the band between `.cal-head` and `--tabbar-clear`, offer directional Back to now above the tab bar with smooth scrolling.
    Tap events for details.
- See `src/desktop/CalendarDesktop.tsx` for the week, which fills the page width.
  - It opens on this week, or on the week of the day Today was showing when its Calendar link was used (`initialDay`).
  - The header holds the week's dates, Today and arrows, and the calendar checkboxes.
    The checkboxes are independent and never change the tasks row.
  - `layoutWeek` in `src/lib/weekLayout.ts` splits the week.
    All-day events and timed events covering more than one day are bars above the hours, all others are blocks.
    An event ending at exactly midnight covers one day.
  - A bar joins neighbouring days that share a stored event in any merged copy, and is cut at the edges of the week.
    Separate events that repeat daily stay separate.
    Timed bars show their real start and end, with dates instead of weekdays once they run a week or more.
    Clicking one shows the day merged from the most calendars, else its first day in the week.
  - Hours run 7 AM to 7 PM and grow only for early or late blocks, whatever the calendar switches show.
  - The hours scroll inside the card (`.wk-scroll`) under the pinned days and bars (`.wk-top`).
    More than three rows of bars scroll on their own.
  - It opens near now in this week, else near the week's earliest event (`weekScrollTarget`, on the shared `scrollTarget`).
    It moves again only when the week changes or its events first arrive.
    Earlier hours added by a later sync keep the same time in view.
    Use `scroll-margin-top` on events, not `scroll-padding`, which makes a click on a pinned bar scroll the hours.
  - `weekColumns` in `src/lib/timeline.ts` allows 48px per timed event plus gutters, accounting for short blocks in overlap checks.
  - The headings, bars and hours share the same widths.
  - An exceptionally crowded week can scroll sideways inside its card.
  - A Tasks row under the bars stays in view and shows each day's count, empty with none (`weekTasks` in `src/lib/weekTasks.ts`).
    It uses Today's own rule (`tasksOn`), so a day's follow-ups count.
    Today splits off every late task in red ("3 due · 2 late"), and they don't overlap.
    A past day counts what is still open from it as due.
    Clicking a day opens Today on it (`initialDay` in `useToday`).
  - Clicking an event opens the same `EventSheet` as the phone, as a dialog.
    Closing it returns focus to the event.
- The phone day view opens near what matters: an hour before now on today (or just before an earlier event), else half an hour before the day's first event, else 8 AM (`scrollTarget`); it re-aims only when the day changes or its events arrive.
  - Swipe the timeline left/right for the next/previous day (`DaySwipe`)
- Layout logic (hour labels, side-by-side columns, current-time position, where to open, focus gaps) is in `src/lib/timeline.ts`, shared with the desktop week grid and Today's Schedule.
  Bars and blocks for the desktop week are in `src/lib/weekLayout.ts`.
- Merging is display-only across both layouts.
  `useEvents` applies `mergeEvents` in `src/lib/mergeEvents.ts`.
  Automatic matches require different calendars, the same day, the same start minute or two all-day events, and equal titles or a meaningful shared word.
  See `sameTitle`, `similarTitles` and `COMMON` for case, apostrophes and excluded words including out-of-office terms.
  - `CALENDAR_PRIORITY` in `src/lib/calendars.ts` chooses title, place and notes so personal copies outrank Google birthdays and holidays.
    Span earliest start to latest end, keep meeting and Google links and retain all `copies`.
  - Its colour edge splits between the first two calendars (`eventColors`/`mergedAttr` in `src/lib/calendars.ts`; CSS under "Merged events").
  - The event sheet lists each calendar with that copy's title/time where different, and `EventMerge` (`src/components/EventMerge.tsx`) offers "Same as…" (pick an event on another calendar that day to merge with) and "Not the same event" (split a merge).
  - Both are saved as `EventLink` rows for the whole series (`seriesKey`: the per-day `#<date>` suffix at the very end of a display id is dropped, never more, since holiday and contacts calendar ids contain `#` themselves;
    - Google repeats drop their `_<start>` suffix, so a contacts' birthday is one series across years, Outlook's their `:<start>`;
    - Google makes each year's holiday a separate event with a date-prefixed id, so events on a holiday calendar are keyed by calendar and title instead (`<calendar>:holiday:<title>`, case, spacing and apostrophe style ignored), each holiday its own series that carries over to next year; it takes the event, `seriesKey({ id, title })`), so they apply to every occurrence;
    - a "same" choice merges occurrences that overlap on a day.
  - From a desktop bar over several days, "Same as…" offers events it runs through on any of its days in the week, once per series and with the weekday (`mergeChoices`).
    The choice is saved for whichever copy leads on each day (`sameRules`), so it holds across the whole bar.
  - Choices show at once and are undone with the red message if saving fails (`src/lib/useEventLinks.ts`).
  - Desktop and phone calendar filters show a merged event while any of its calendars matches (`matchesCalendarFilter`).
  - Push reminders (notify) still see each calendar's copy
- At the bottom: an "Open in Google Calendar" link.
  - An event's details sheet has the same link, except for Outlook events (the feed has no per-event link)
- `src/components/EventDetails.tsx` handles Copy on both layouts.
  Preserve full notes including line breaks, confirm success and hide Copy without notes.

## Sync (Google and work Outlook)

- Read-only.
- A scheduled Lambda (`amplify/functions/calendar-sync`, every 10 min) copies events from all of one Google account's calendars (owned or editable, plus its holiday calendars and contacts' birthdays), and from Brandon's work Outlook calendar, into the `Event` model; the app reads `Event` and never talks to Google or Outlook.
- `CalendarSync` has one row per source (`google`, and `outlook` while the feed is set) with the last sync time or error; `toSyncState` in `src/lib/events.ts` combines them for the status line (an error from either wins; otherwise the older sync time).
- Sync now: the compact sync pill in the phone Calendar header and the refresh button in the desktop rail (`src/components/SyncStatus.tsx`: a short status in the wide rail, a dot in the icon rail, the full status on hover or focus in both) call the `syncCalendars` mutation, which invokes calendar-sync asynchronously (`a.handler.function(calendarSync).async()`, so it returns at once).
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
  - Both layouts offer Birthdays and Holidays.
    Phone selects one calendar at a time, desktop uses independent checkboxes.
- Sync logic with no AWS imports is in `google.ts`; `handler.ts` does the network and data calls.
  - `src/lib/events.ts` turns stored events into per-day display events (`toCalendarEvents`): all-day events are expanded per day and kept out of the hourly timelines; a timed event that runs past midnight shows on every day it covers (start to midnight, whole days between, midnight to its end; an end at exactly midnight adds nothing to the next day), up to 31 days for either kind.
  - Each part gets a `<stored id>#<date>` id (one series via `seriesKey`), a part-specific label and the whole `span` (`spanPart` in `src/lib/events.ts`).
    - the details show it (`spanLabel`),
    - Up next counts down to its real end (a trip's middle day is on now all day, "Now · ends in 21h", unless a later-started event is on; it stays on Calendar),
    - list rows show "Until 2 AM" or "All day" instead of "12 AM" (`listTime` in `timeline.ts`),
    - automatic merging compares later days' parts by the minute they really started,
    - a merged event spans the earliest start to the latest end of its copies (each day's part and label from that whole span, `spanPart`; title, place and notes still by calendar priority),
    - desktop Today's Schedule lists each day's part (a whole day in the middle is named beside the Schedule heading), and the desktop week draws one bar,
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
