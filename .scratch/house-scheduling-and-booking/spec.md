# House: due dates, records and booking

**Status:** ready-for-agent

Terms in capitals (Job, Occurrence, Service history, Service details, Anchor, Needs scheduling, Due soon, Postpone, Home profile, Home fact, Vendor, To book, Booked, Booker, DIY / Pro) are defined in `GLOSSARY.md`. The booking design follows `docs/adr/0001-house-booking-reuses-due-date-and-waiting.md`.

## Problem Statement

Brandon's House section holds 27 Jobs, and an agent checks them for him. Today the agent can't do that well:

- All 27 Jobs sit under Needs scheduling. The app can already work out a due date from the frequency and a last-done date, but no dates were ever entered, and the 10 Spring and Fall Jobs also need an Anchor before they can be scheduled.
- The agent has to read every Job and work out for itself which ones are overdue or coming up. There is no status and no way to ask for only what needs attention.
- Service history says a Job was done and when, but not who did it, what it cost or what happened.
- The app has nowhere to keep who Brandon hires for a Job or how to reach them.
- There is no way to follow a Job from "yes, get someone in" through to "booked for Tuesday at 9".
- Facts about the house that Jobs depend on (the furnace filter size, the water heater's age) aren't recorded, so the agent has to guess or ask each time.
- The House screen has no quick way to push a Job back a week or two without marking it done.
- The DIY / Pro label can't be changed, and a DIY Job can't be handed to a Vendor.

## Solution

House gains scheduling that fills itself in, records worth keeping, and a booking flow shared between Brandon and his agent.

- **Due dates.** Spring and Fall Jobs get a default Anchor (April 1 and October 1) and first come due on the next one, so they are always scheduled. Every Job reports one status: overdue, due today, Due soon (within 14 days), later, or Needs scheduling. The agent can ask for only the Jobs that need attention within a number of days.
- **Postpone.** A Job can be moved a week, two weeks or to a picked date without recording it as done.
- **Service details.** Each completed Occurrence can record who did it, what it cost and notes on the visit, when it's completed or any time after.
- **Vendors.** A shared list of the companies and people Brandon hires. A Job names the Vendor it usually uses.
- **Home profile.** A free-form list of Home facts, grouped by Job area, that Brandon or the agent can add to.
- **Booking.** Any Job can be marked To book and then Booked, by Brandon or the agent, with a Booker and a Vendor. The appointment becomes the Job's due date and time. Waiting for a Vendor to reply uses the existing Waiting on state.
- **A Home view** in the House screen holds the Home profile and the Vendor list. A Job's details show its usual Vendor with a number to tap, and the Home facts for its area.
- **Agent tools.** Six new MCP tools, plus additions to the existing House tools.

## User Stories

### Due dates and statuses

1. As Brandon, I want Spring and Fall Jobs to get a default Anchor, so that seasonal Jobs are scheduled without me choosing a date for each one.
2. As Brandon, I want a never-done seasonal Job to first come due on the next April 1 or October 1 from today, so that a default date never puts a Job on my overdue list.
3. As Brandon, I want the 10 seasonal Jobs I already imported to pick up the default Anchor, so that I don't have to edit each one.
4. As Brandon, I want to still choose my own Anchor or due date for a seasonal Job, so that the default never overrides a date I picked.
5. As Brandon, I want a never-done Job that isn't seasonal to stay under Needs scheduling, so that the app never invents a date the agent would treat as real.
6. As Brandon, I want the three "Every few years" Jobs to stay under Needs scheduling until I give a number of years, so that their schedule is one I chose.
7. As an agent, I want every Job in `get_house` to carry one status, so that I don't have to work out what's overdue myself.
8. As an agent, I want Needs scheduling to be its own status, separate from overdue, so that I ask Brandon for a date and don't remind him to do the Job.
9. As an agent, I want Due soon to always mean the next 14 days, so that the status means the same thing in every call.
10. As an agent, I want to ask `get_house` for only the Jobs that are overdue, due within N days, or in Needs scheduling, so that my weekly check is one small call.
11. As an agent, I want `get_house` with no options to return everything as it does now, so that my existing key and habits keep working.
12. As an agent, I want each Job to say how many days until it is due or how many days overdue it is, so that I can word reminders without date arithmetic.

### Postpone

13. As Brandon, I want to Postpone a Job by one week, two weeks or to a date I pick from its job sheet, so that I can push it back without faking a completion.
14. As Brandon, I want the next Occurrence after a postponed one to be worked out as before (from when I actually do it, or from the Anchor for seasonal Jobs), so that postponing doesn't shift the schedule for good.
15. As Brandon, I want to be warned before postponing a Booked Job that the booking will be cleared, so that I don't lose an appointment by accident.
16. As Brandon, I want the same warning when I move a Booked Job a day later from Today or Tasks, so that every way of moving it behaves the same.
17. As an agent, I want a `postpone_house` tool that takes a number of days or a date, so that I can push a Job back when Brandon asks.
18. As an agent, I want `postpone_house` to tell me when it cleared a booking, so that I know the appointment needs rearranging.
19. As an agent, I want `postpone_house` to refuse a Job with no due date and tell me to set one, so that Postpone always means "later than it was".

### DIY / Pro

20. As Brandon, I want to change a Job's DIY / Pro label in its job sheet, so that the label follows who usually does the Job now.
21. As Brandon, I want completed Occurrences to keep the label they had, so that history shows how the Job was done at the time.
22. As an agent, I want to change a Job's DIY / Pro label through `update_house`, so that I can record it when Brandon tells me he's hiring it out from now on.

### Service details

23. As Brandon, I want to record who did a Job, what it cost and notes on the visit when I mark it done, so that Service history is useful later.
24. As Brandon, I want to add or change those Service details on any completed Occurrence at any time, so that a bill that arrives days later still gets recorded.
25. As Brandon, I want a Job I completed with a swipe on Today to be editable afterwards, so that a quick completion doesn't lose the details.
26. As Brandon, I want "who did it" to default to the booked Vendor, else the Job's usual Vendor for a Pro Job, else me, so that I rarely have to fill it in.
27. As Brandon, I want to type a name for who did it without adding them to my Vendors, so that a one-off hire is still recorded.
28. As Brandon, I want a completed Occurrence's date, title and instructions to stay fixed, so that history remains a true record.
29. As Brandon, I want History and a Job's details to show who did each visit and what it cost, so that I can see what a Job has cost me over time.
30. As an agent, I want to pass who did it, the cost and notes when I complete a Job, so that one call records everything and can't leave a completion without its details.
31. As an agent, I want a `record_house_service` tool to set those details on a completed Occurrence later, so that I can add the cost when the invoice email arrives.
32. As an agent, I want `get_house` to return the Service details with the Service history, so that I can answer "what did the last service cost".

### Vendors

33. As Brandon, I want a list of Vendors with name, phone, email, what they do and notes, so that I know who to call.
34. As Brandon, I want to add, edit and remove Vendors in the House screen, so that the list stays current.
35. As Brandon, I want a Job to name the Vendor it usually uses, so that the right company comes up when it's due.
36. As Brandon, I want a Job's details to show its usual Vendor with a phone number I can tap to call, so that booking is one tap away.
37. As Brandon, I want each Vendor to show which Jobs use it, so that I can see what a company does for me.
38. As Brandon, I want Service history to keep a Vendor's name after I remove the Vendor, so that old entries still read correctly in five years.
39. As Brandon, I want Jobs that used a removed Vendor to go back to having no usual Vendor, so that nothing points at a company I've dropped.
40. As Brandon, I want a second Vendor with the same name refused, so that the list has no duplicates.
41. As an agent, I want a `save_vendor` tool to add, edit or remove a Vendor and to set which Jobs usually use it, so that I can record a company when Brandon mentions one.
42. As an agent, I want to read the Vendor list in one call, so that I know who to contact for a Job.

### Home profile

43. As Brandon, I want to keep Home facts such as the furnace filter size, the water heater's model and install year, and whether I have a fireplace, so that reminders can be specific.
44. As Brandon, I want each Home fact filed under a Job area, so that the facts for Heating & cooling sit together.
45. As Brandon, I want to add, edit and remove Home facts in the House screen, so that I can correct them.
46. As Brandon, I want a Job's details to show the Home facts for its area, so that the filter size is in front of me when I'm changing the filter.
47. As Brandon, I want to see which Home facts an agent added, so that I can check what it recorded.
48. As an agent, I want a `get_home_profile` tool that returns the Home facts and the Vendors, so that I never guess at equipment details.
49. As an agent, I want a `save_home_fact` tool to add, edit or remove a Home fact, so that I can record a fact when Brandon tells me one.
50. As an agent, I want a duplicate Home fact (same label and area) refused with the existing fact's id, so that I update it and don't add a second.

### Booking

51. As Brandon, I want to mark any Job To book from its job sheet, choosing the Booker (me or the agent) and the Vendor, so that it's recorded that someone needs to arrange it.
52. As Brandon, I want the agent to be able to mark a Job To book once I've said yes in chat, so that my approval counts wherever I give it.
53. As Brandon, I want to mark a Job Booked with a date and time, so that the appointment I arranged by phone is recorded.
54. As Brandon, I want to mark a Job Booked without marking it To book first, so that booking on the spot takes one step.
55. As Brandon, I want a booked appointment to become the Job's due date and time, so that it isn't overdue while booked and it shows on Today that day.
56. As Brandon, I want to book a DIY Job with a Vendor without changing its label, so that a one-off hire is simple.
57. As Brandon, I want to record that a Job is waiting on a Vendor, with a follow-up date, from the House job sheet, so that I'm reminded to chase them.
58. As Brandon, I want a waiting House Job to show "Waiting on Lawn Doctor · 3 days" in House, so that I can see where each booking stands.
59. As Brandon, I want marking a Job Booked to end its Waiting on state, so that a booked Job isn't still listed as waiting.
60. As Brandon, I want to clear a booking, so that a cancelled appointment goes back to an ordinary due Job.
61. As Brandon, I want House rows and job details to show To book and Booked, with the Vendor, the Booker and the appointment, so that I can see what's in hand.
62. As Brandon, I want completing a Booked Job to end the booking, and the next Occurrence to start without one, so that each visit is booked separately.
63. As Brandon, I want a push notification when an agent marks a Job Booked, saying the Job, the Vendor and the appointment, so that I know something is on my schedule.
64. As Brandon, I want no push when I mark a Job Booked myself, so that I'm not told what I just did.
65. As Brandon, I want a Settings switch for those booking pushes, on by default, so that I can turn them off.
66. As Brandon, I want tapping the push to open that Job in House, so that I can check the details.
67. As an agent, I want a `book_house` tool to mark a Job To book, mark it Booked or clear its booking, so that I can track "you said yes" through to "booked for Tue 9 AM".
68. As an agent, I want `book_house` to record that a Job is waiting on a Vendor with a follow-up date, so that Brandon and I both see a reply is pending.
69. As an agent, I want `get_house` to return each Job's booking state, Booker, Vendor, appointment and Waiting on details, so that I can find the Jobs that are mine to book.

### Keys, demo and offline

70. As Brandon, I want the agent's current key to keep working with the existing House tools throughout, so that I replace the key only once, after everything is built.
71. As Brandon, I want Settings to list the new tool permissions on a key, so that I can see what a replacement key allows.
72. As Brandon, I want Vendors and Home facts to show at once when I open the app, including offline, so that House feels as fast as the rest.
73. As Brandon, I want demo mode to include Vendors, Home facts, a Job To book and a Booked Job, so that the feature can be checked without a backend.

## Implementation Decisions

### Build order

Three stages, each deployable and useful without the next. Brandon replaces the agent's key once, after stage 3; new tools added in stages 1 and 2 are simply unavailable to the existing key until then.

1. **Due dates:** default Anchors, statuses, `within_days`, Postpone, editable DIY / Pro.
2. **Records:** Vendors, Home profile, the Home view, Service details.
3. **Booking:** To book, Booked, Booker, Waiting on in House, the booked push.

### Scheduling

- **Default Anchor.** A Spring Job with no Anchor gets April 1; a Fall Job gets October 1. A seasonal Job with no due date takes the next Anchor date on or after today as its first due date. The schedule rule itself applies the default, so new Jobs from the app or `add_house`, and seasonal Jobs saved with the due date left blank, all get it.
- **Backfill.** One idempotent operation in the maintenance store module gives the default to existing seasonal open Occurrences that have no Anchor and no due date. Its writes are version-checked, so it never overwrites an edit. It runs with the app's first-use import path and in the daily cleanup function, so agents see the dates even if the app isn't opened. It never touches a Job that already has an Anchor or a due date.
- **Status.** A pure function of a Job and today's date (app timezone) returns exactly one of `overdue` (due before today), `due_today`, `due_soon` (due 1 to 14 days ahead), `later`, `needs_scheduling` (open Occurrence with no due date). It goes by the due date alone; booking and Waiting on are reported beside it, not folded in. The 14 days is one named constant. Jobs with no open Occurrence keep the existing pending state, and archived Jobs stay marked archived.
- **House screen.** The Upcoming view keeps its sections (Overdue, Today, Coming up, Needs scheduling). Rows gain tags for To book, Booked and Waiting on.

### Postpone

- Moves the open Occurrence's due date later: by a number of days (1 to 365) or to a date. The new date must be after the current due date.
- Refused when the Occurrence has no due date (set one by editing the Job) and when the Job is archived.
- Leaves the Anchor and repeat rule alone, as moving a due date does today.
- On a Booked Occurrence it clears the booking and the due time. The job sheet warns first; the tool reports it in its result.
- The same rule covers every path: any change to a Booked Occurrence's due date or time that doesn't come from a booking clears the booking. The "Next day" swipe and the Later button on a Booked House Job ask for confirmation first.
- Job sheet: Postpone with 1 week, 2 weeks, Pick a date.

### DIY / Pro

- Editable on the open Occurrence in the job sheet (DIY or Pro) and through `update_house` (`who`). It carries to the next Occurrence. Completed Occurrences keep what they had.

### Service details

- New optional fields on a completed Occurrence: who did it (a name, with an optional link to a Vendor), cost (dollars, 0 to 1,000,000, two decimal places) and visit notes (up to 5000 characters). They are separate from the Job's own notes, which keep their meaning.
- "Who did it" stores the name as text at the time, so removing a Vendor never changes history. Unset means Brandon did it.
- Default when completing: the booking's Vendor if Booked, else the usual Vendor when the Job is Pro, else unset.
- Completion may carry the details in the same write as the completion. A separate operation edits them later on any completed Occurrence, including the initial last-done entries. That operation changes only those fields and is allowed on completed entries, which otherwise stay read-only.
- The next Occurrence never inherits Service details.

### Vendors

- New data model `Vendor`: name (required, up to 200), phone, email, services (what they do), notes, source (the agent that added it; unset = Brandon).
- Names are unique ignoring case; a duplicate is refused with the existing Vendor's id.
- A Job's usual Vendor is a link on its open Occurrence, carried to the next Occurrence. One usual Vendor per Job.
- Removing a Vendor deletes its record and clears the link from open Occurrences (usual Vendor and any booking Vendor). Service history keeps the stored name.
- Rules live in a pure module shared by the app and the MCP tools, like the notes and orders rules.

### Home profile

- New data model `HomeFact`: label (required, up to 200), value (required, up to 1000), area (required), source (the agent that added it; unset = Brandon).
- The area matches an existing Job area's spelling when it differs only by case, as task categories do; a new area is allowed.
- A fact with the same label and area (ignoring case) is refused as a duplicate, with the existing fact's id.
- Yes/no facts are ordinary facts with the value "Yes" or "No".

### Booking

- New optional fields on the open Occurrence: booking state (`to_book` or `booked`; unset = none), Booker (`brandon` or `agent`), booking Vendor (a link, defaulting to the usual Vendor), and who last changed the booking and when (the agent's name for a tool call; cleared when Brandon changes it in the app). The last two mirror how orders record `statusBy` and `statusAt`.
- Booked needs a date (today or later) and a time ("HH:MM"). It sets the Occurrence's due date and due time to the appointment and clears any Waiting on state. No reminder is set.
- To book is not required before Booked. To book doesn't change the due date.
- Clearing a booking removes the booking fields and the due time; the due date stays where it is.
- Completing a Booked Occurrence ends the booking. The next Occurrence never inherits booking fields.
- Waiting on a Vendor uses the existing waiting fields (who, since when, follow-up day). The House job sheet shows the shared waiting fields, and House rows show the waiting line. A waiting House Job leaves Today and Tasks and returns on its follow-up day, as any waiting task does; it stays visible in House.
- Archived Jobs can't be booked.

### House screen

- A fourth view, **Home**, beside Upcoming, Checklist and History: Home facts grouped by area, then the Vendor list. Each has add, edit and remove (remove confirmed). A Vendor's entry lists the Jobs that use it.
- Job details (phone sheet and desktop panel) gain: status, usual Vendor with tap-to-call and tap-to-email, the Home facts for the Job's area, booking controls (Book a pro, Mark booked, Clear booking), the waiting fields, Postpone, and the DIY / Pro control.
- History entries open to show and edit their Service details.
- Vendors and Home facts are live lists with instant changes, saved on the device like notes and orders (the saved-copy version is bumped). Demo mode has sample Vendors, Home facts, a To book Job and a Booked Job.

### Notifications

- The notify function sends "Booked: <Job>" with "<Vendor> · <day, date, time>" when an agent marks an Occurrence Booked: only when the booking was last changed by an agent, within the last hour, once per booking change. Tapping opens House with that Job's details. A newer booking of the same Job replaces the old notification.
- New setting "Bookings" in Settings > Notifications, on by default.
- No push for To book, waiting, Postpone or clearing, and none for Brandon's own changes.

### MCP tools

Existing tools (work with the current key):

- **`get_house`**: accepts an optional `within_days` (0 to 365). With it, returns only non-archived Jobs that are overdue, due today, due within that many days, in Needs scheduling, or pending a retry. Without it, returns everything as now. Every Job gains `status`, days until due or days overdue, its usual Vendor (id, name, phone), its booking (state, Booker, Vendor, appointment), its Waiting on details, and Service details on each history entry.
- **`update_house`**: also accepts `who` (DIY or Pro).
- **`house_action`**: `complete` also accepts who did it (a name or a Vendor id), cost and notes.

New tools (each a separate key permission):

- **`get_home_profile`**: Home facts grouped by area, and the Vendors with the Jobs that use each.
- **`save_home_fact`**: add (label, value, area), edit by id (only given fields change), or remove by id.
- **`save_vendor`**: add, edit by id, or remove by id; optionally a list of Jobs to make this their usual Vendor and a list to clear.
- **`book_house`**: for a Job's open Occurrence: `to_book` (Booker, Vendor, optional waiting-on and follow-up day), `booked` (date, time, optional Vendor and Booker), or `clear`. A Booker left out defaults to the agent. A `booked` call is pushed to Brandon.
- **`postpone_house`**: a Job plus either days or a date; the result says whether a booking was cleared.
- **`record_house_service`**: a completed Occurrence's id plus any of who did it, cost and notes; only given fields change, and null clears one.

All House tools keep the existing conventions: unknown fields are refused, dates are `YYYY-MM-DD`, writes go through the same conditional maintenance operations as the app, and an error after a multi-write action tells the agent to read the Job again.

### Schema and infrastructure

- Two new data models, `Vendor` and `HomeFact` (two small DynamoDB tables), readable and writable by the signed-in user and by the MCP function; `Vendor` readable by the notify function.
- New optional fields on `Task`: usual Vendor, booking state, Booker, booking Vendor, who last changed the booking and when, and the three Service details.
- One new optional field on `NotificationSettings` for the Bookings switch.
- Six new entries in the agent-key tool permissions. Existing keys don't gain them.
- No new functions, schedules or outside services. Cost: effectively zero at this size (a few dozen small rows; no new requests beyond what the agent makes).

### Docs

- `AGENTS.md`, `docs/house-mcp.md`, `docs/architecture.html` (features, components for the two tables), `docs/architecture.svg` and `CHANGELOG.md` are updated in the same change as each stage.

## Testing Decisions

A good test here states behaviour a user or agent can observe (what a Job's status is, what a tool returns or refuses, what a completed entry holds afterwards) and never how the code is arranged. Each rule is tested through the highest existing seam that reaches it.

- **House operations over an in-memory store** (the main seam). Default Anchor backfill, Postpone, DIY / Pro edits, completing with Service details, editing them later, booking transitions, a booking cleared by Postpone or completion, and the next Occurrence starting clean are all driven through the House tool operations and maintenance store operations against the in-memory maintenance store. Prior art: the House MCP operation tests and the maintenance store tests, which already use this store.
- **Pure scheduling rules.** Status boundaries (yesterday, today, day 14, day 15, no due date), the default Anchor and first due date around the Anchor day itself, and the `within_days` filter. Prior art: the maintenance tests.
- **Vendor and Home fact rules.** Required fields, limits, duplicate detection, area matching, and what removing a Vendor does to Jobs and history. Prior art: the notes and orders rule tests.
- **MCP protocol.** Each new tool is listed, refused without its permission, refuses unknown fields and bad values, and returns the documented shape, through the request handler with the fake store. Prior art: the server tests for the order and House tools.
- **Notification planning.** A booking by an agent is pushed once, within the hour, with the right wording and day in the app's timezone; Brandon's own booking and the Bookings switch being off send nothing. Prior art: the order-update cases in the notify plan tests.
- **Agent-key policy.** New keys include the six permissions; existing scoped keys don't gain them. Prior art: the policy tests.
- **Browser check.** The House browser check script is extended in demo mode: the Home view (add and remove a fact and a Vendor), Postpone, mark To book then Booked, and editing Service details on a history entry, in both themes and at phone and desktop widths.

Before each stage is called done: `npm test`, `npm run lint`, `npm run build`, and a look at the House screen in demo mode.

## Out of Scope

- What the agent itself does: its weekly check, contacting Vendors, and adding Google Calendar events for the bookings it makes.
- The app writing to Google Calendar, and tracking whether a calendar event exists for a booking.
- Reminders from the app for appointments.
- A count of how many times a Job has been postponed, or keeping the date it was due before booking.
- A "needs approval" state: before Brandon says yes, nothing is recorded.
- Cost totals, charts or reports across Jobs or Vendors.
- Structured equipment records (make, model, serial per appliance); Home facts are free-form.
- More than one usual Vendor per Job.
- Vendors and Home facts in global search.
- Agents removing Jobs, or any change to archive, Undo or repeat behaviour beyond what's listed.

## Further Notes

- The grilling session that produced these decisions settled each one with Brandon; the terms are in `GLOSSARY.md` and the booking trade-off in ADR 0001.
- A correction made during that session: new options on the four existing House tools work with the agent's current key. Only the six new tools need a replacement key, which Brandon will make once after stage 3.
- All 27 imported Jobs currently have no dates. After stage 1 the 10 seasonal Jobs are scheduled (5 for April 1, 2027 and 5 for October 1, 2027, as of November 2026); the other 17 stay in Needs scheduling until Brandon or the agent enters a last-done or due date, and the agent's first job is to ask him for those.
- This fall's seasonal Jobs are deliberately not shown as overdue. If Brandon still wants one done this year, he sets its due date by hand and it carries on yearly from its Anchor.
