# House / home maintenance

## Agenda and filters

- `src/screens/House.tsx` shows one agenda column in `src/house.css`.
- Phones reach it through More and keep Back to More, Search and the segmented switch.
- Desktop uses the House rail item and underlined tabs.
- Order is Home, Maintenance (default) and History.
- Maintenance opens on Active.
- It groups overdue jobs and those due today under Needs attention, followed by Next 14 days in date order, any pending next occurrences with retry, Later and Needs dates.
- Later and Needs dates start collapsed and expand independently.
- Schedule a job from its details.
- Needs dates and Archived filters show just those jobs alphabetically.
- `src/lib/houseView.ts` derives the agenda on the device.
- `futureAgenda` uses the same `maintenanceStatus` cutoff as job details (`DUE_SOON_DAYS`).
- Later groups jobs by due month and year, earliest first.
- `agendaRow` shows days late, Today, a date with the year if needed, or Set date / Set interval.
- Booking and waiting details including follow-ups appear under the title, in place of the phone’s area label.
- DIY/Pro stays visible.
- A separate Call link uses `rowCallVendor` (booked Vendor first, then usual Vendor, never while an agent arranges the booking or on archived or pending jobs).
- `maintenanceFilterChips` counts Active, Needs dates and Archived.
- `historyMonths` groups permanent service history by completion month, newest first, retaining undated records.
- Each agenda group uses `MaintenanceAgenda` with one column list and shared grid tracks for Description (the job title), Tags, DIY/Pro and Due date.
- In the phone layout (`.screen.house`, below 900px), the Tags and DIY/Pro headers stay accessible and the values have inline labels.
- The compact grid follows the shell because its width is capped at 430px.
- The title button opens the row and the Call link has its own target.
- Tags are separate from area and DIY/Pro.
- In Schedule & job settings, `MaintenanceTags` offers free text, removal and reuse from saved maintenance occurrences.
- Enter or Add tag adds a chip.
- Save schedule and Mark done also include any unfinished tag.
- `maintenanceTags` trims and collapses whitespace and keeps the first spelling of case-insensitive duplicates.
- `saveMaintenance` writes tags only when supplied (an empty array clears them).
- `maintenanceSuccessor` carries them to dated and undated jobs.
- Completed records retain their own tags.
- A selection, vendor job link or notification opens `MaintenanceSheet` with `agenda` (bottom sheet on phone, right drawer on desktop).
- `MaintenanceDetails` keeps forms mounted in collapsible sections for instructions, booking and waiting, schedule and job settings, service details, history and archiving.
- Undated jobs open with schedule settings expanded.
- Reschedule opens the settings and Mark done uses the existing completion flow.
- Today and Tasks keep the expanded form.

## Import and recurring Jobs

- First-use import reads the frozen 27-row `src/data/maintenance.json`, preserving original instructions, notes, frequencies and DIY/Pro labels.
- Source provenance is in `docs/superpowers/specs/2026-11-08-home-maintenance-source.json`.
- Deterministic root IDs make partial/concurrent retries safe; import never resets saved work.
- Only seasonal Jobs start with a date (see default Anchors below); the rest start blank (`maintenanceSeed(today)`).
- Google Drive is not contacted at runtime.
- `src/lib/maintenance.ts` groups Task occurrences by stable `maintenanceId`, derives the due list and history, validates dates/intervals, and filters ordinary Today/Tasks views.
- Scheduled active occurrences appear there under their original task IDs; undated/archived maintenance and retained completions stay in House.
- Historical entries preserve their recorded title/instructions/notes.
- `maintenanceStore.ts` owns import, save, recording past work, complete/Undo, archive/restore and retry.
- Monthly/quarterly/yearly intervals run from actual completion; multi-year jobs need an exact interval.
- Spring/Fall use an annual Anchor (stored as the `repeat` rule), retained across deferrals.
- A seasonal Job comes due once per season: a completed Occurrence belongs to the season of the next Anchor date on or after its due date when that is at most 90 days ahead (`SEASON_LEAD_DAYS`: Booked or moved earlier), otherwise of the latest Anchor date on or before it (postponed, however far; `seasonAnchor`),
  - and the next one is due on the first Anchor date after both that Anchor and the completion day (`maintenanceNext` behind `maintenanceSuccessor`, so the app, task-repeat's reconciliation and `house_action` agree), so one Booked or moved before the Anchor day still comes back next year, one postponed even past half a year comes back on the next Anchor still ahead (Spring postponed to Oct 2 and done then: the next April 1), and one done over a year late comes due on the next Anchor still ahead;
  - with no due date, the next Anchor after the completion day.
- Default Anchors: with none chosen, Spring gets April 1 and Fall October 1 (`DEFAULT_ANCHORS` in `maintenance.ts`), and a seasonal Job with no due date (new, from `add_house`, or saved with the due date cleared) comes due on the next Anchor date on or after today (`maintenanceSchedule`), so a default is never overdue.
- Other never-done Jobs stay in Needs scheduling.
- Recording Last done can derive a first due date; an explicitly entered Next due wins.
- Future completions are rejected.
- The initial retained Task root owns archive state, including after it is completed.
- Open occurrences project that state for notifications and MCP reads.
- `maintenanceSuccessor` has a deterministic ID; app and task-repeat can reconcile the same completion safely.
- Even an unconfigured interval gets an undated open successor.
- `maintenanceMutation.ts` uses AppSync model mutation conditions for first-completion wins and version-checked Undo deletion, returning full subscription fields.

## Status and postponement

- Status (`maintenanceStatus`/`maintenanceStatusLabel` in `maintenance.ts`): every Job has one, from its open Occurrence's due date and today alone: `overdue`, `due_today`, `due_soon` (1 to `DUE_SOON_DAYS` = 14 days ahead), `later` or `needs_scheduling` (no due date), with `daysUntilDue` / `daysOverdue`; none (null) while its next Occurrence waits on a retry (`pending`).
- The details show it as a tag ("Overdue · 3 days", red; "Due soon · tomorrow").
- `maintenanceDueWithin(groups, today, days)` keeps non-archived Jobs that are overdue, due within `days`, need scheduling or are pending.
- Postpone (job details on phone and desktop, `src/components/MaintenancePostpone.tsx`): 1 week, 2 weeks or Pick a date moves the open Occurrence's due date later without recording it as done.
- Offered only on a non-archived Job with an open, dated Occurrence.
- Rules in `postponedDue` (`src/lib/maintenance.ts`: 1 to 365 days counted from the current due date, or a date after it; no due date and completed entries refused) and `postponeMaintenance` (`maintenanceStore.ts`: refuses archived Jobs, one version-checked write of `due`, clears `sortOrder`; on a Booked occurrence the same write clears the booking and due time, and `bookingCleared` says so).
- The Anchor and repeat rule are untouched, so the next Occurrence is worked out as before (a postponed seasonal Job still comes back on its Anchor).
- The postponed Job shows on Today and Tasks on its new date and adds nothing to Service history.

## Agent tools and Job settings

- Agents use scoped `get_house`, `add_house`, `update_house` (incl. `who`: DIY or Pro), `house_action` and `postpone_house` MCP tools to read/create/edit jobs, complete, undo, archive, restore or retry them, and postpone them (`postpone_house`: `id` plus `days` 1–365 or `date`, not both; refuses no due date with a pointer to `update_house`, and archived Jobs with a pointer to `house_action` restore; result `{ job, booking_cleared }`).
- Only keys missing a required scope need replacement.
- Completion requires the current occurrence ID; Undo requires its completed ID.
- `add_house` returns the new occurrence as `job`.
- Each job returned by `get_house`, `update_house`, `house_action` or `postpone_house` carries `status`, `daysUntilDue`, `daysOverdue`, `usualVendor` (see Usual Vendor), `booking` and `waiting` (see Booking), and each of its history entries a `service` object (see Service details) but none of the row's booking or waiting fields (`historyEntry`, `mcp/house.ts`: those were the open occurrence's, kept on the row for Undo);
- `get_house` takes an optional `within_days` (whole number 0 to 365, `readHouse` in `mcp/house.ts`) for only what needs attention, and works with existing keys that have `get_house`.
- See `docs/house-mcp.md` for fields, scheduling and multi-write behavior.
- House tags use the existing tool scopes.
- `get_house` returns saved tags at `jobs[].current.maintenanceTags` and `jobs[].history[].maintenanceTags` (missing or empty means untagged).
- `add_house` and `update_house` accept an optional `tags` array of strings and reject malformed values before writing.
- On edit, omit `tags` to keep the current list, send the full list to replace it, or send `[]` to clear it.
- Completed entries keep their recorded tags.
- DIY / Pro (`maintenanceWho`): a DIY / Pro switch in the job sheet's form (saved with Save schedule or Mark done; `who` on `MaintenancePatch`, left out = unchanged) or `update_house` `who` (exactly `DIY` or `Pro`, else refused) changes it on the open occurrence; the successor copies it, and completed occurrences keep theirs (History rows and the sheet's Service history show each one's label).
- Two imported Jobs have mixed labels ("DIY or Pro", "DIY check; Pro if problems"): shown as-is with neither button selected (`maintenanceWhoChoice` returns null, so they count as neither DIY nor Pro) until one is picked.
- `saveMaintenance` refuses any edit while the Job's root is archived.
- Generic deletion archives maintenance; bulk completed clearing and daily cleanup retain its history.
- Undo is refused once the successor has changed.
- Reconciliation failure leaves a recorded completion and a retry action; multi-write errors do not claim all saved steps were undone.
- Current implementation/design: `docs/superpowers/specs/2026-11-08-home-maintenance-design.md`.

## Home facts

- Home view (Home profile): Home facts grouped by Job area (areas, then labels, alphabetical; `homeFactGroups`), each row the label and area beside its value, plus "Added by <agent>" for an agent's fact.
- Add fact or a tap opens `HomeFactSheet` (`src/components/HomeFactSheet.tsx`: Label, Value, Area with the Job areas suggested); Remove asks first (`ConfirmDeleteSheet`).
- Rules in `src/lib/homeFacts.ts` (pure, shared with the agent tools): label (max 200), value (max 1000) and area (max 200) required; an area that differs from a Job area (or another fact's area) only by case takes that spelling (`matchArea`; a new area is fine); a second fact with the same label and area, ignoring case, is refused with the existing fact's id (`checkHomeFact`).
- A Job's details (phone sheet and desktop drawer) list the facts for its area under "Home facts", nothing when there are none (`factsForArea`).
- `useHomeFacts` (`src/lib/useHomeFacts.ts`) runs once in `App.tsx` and is passed to House, the desktop layout and the job sheet opened from Today/Tasks: a live list saved on the device (`dataCache` part `homeFacts`), changes shown at once and undone with the red message if saving fails (`useOptimisticList`).
- Demo facts: `mockHomeFacts`.
- Not in search.
- Kept until removed.
- Agents: `get_home_profile` (no arguments; `{ areas: [{ area, facts: [{ id, label, value, area, addedBy }] }] }`, `addedBy` the agent or "user") and `save_home_fact` (no `id` = add `label`, `value`, `area`, tagged with the agent as `source`; `id` + any of those = edit, only given fields change, who added it stays; `id` + `remove: true` = remove), each its own key permission, in `amplify/functions/mcp/homeProfile.ts` over the `homeFacts` member of the MCP `Store`.
- Unknown arguments and ids are refused; a duplicate names the existing id ("… (id X). Use save_home_fact with id X to change it.").
- `get_home_profile` also returns `vendors` (see Vendors).
- See `docs/house-mcp.md`.

## Vendors

- Vendors (Home view, under the facts): the companies and people Brandon hires, by name (`sortVendors`), each row the name, what they do, notes (3 lines) and "Added by <agent>", with call and email icons beside it (`phoneHref`: digits and a leading +, an extension as `,<ext>`; `emailHref`).
- Add vendor or a tap on the row opens `VendorSheet` (`src/components/VendorSheet.tsx`: Name, Phone, Email, What they do, Notes); Remove asks first (`ConfirmDeleteSheet`).
- Rules in `src/lib/vendors.ts` (pure, shared with `save_vendor`; `checkVendor`): name required (max 200), phone (max 40, a phone number: digits and the usual punctuation, an optional extension), email (max 254, `name@example.com` shape), services (max 500) and notes (max 5000) optional, empty ones left out; a second Vendor with the same name ignoring case is refused with the existing Vendor's id.
- `useVendors` (`src/lib/useVendors.ts`) runs once in `App.tsx` and is passed to House (phone and desktop): a live list saved on the device (`dataCache` part `vendors`), changes shown at once and undone with the red message if saving fails; an edit writes cleared fields as null.
- Demo Vendors: `mockVendors`.
- Not in search.
- Kept until removed.
- Each Vendor lists the Jobs that use it as buttons under its row ("Usual vendor for"; tapping one opens that Job's details; `jobsUsingVendor`, archived Jobs included and marked).

## Usual Vendor

- Usual Vendor (`Task.usualVendorId`, on a Job's open occurrence; one per Job): picked in the job sheet's form ("Usual vendor" select: None and the Vendors by name; saved with Save schedule or Mark done; sent as `usualVendorId` on `MaintenancePatch` only when the pick changes, so a list still loading never clears it, null = none) or set by `setUsualVendor(store, jobOrOccurrenceId, vendorId | null)` (`maintenanceStore.ts`, version-checked, for agent tools).
- Both refuse an archived Job until it's restored.
- `maintenanceSuccessor` copies it to the next occurrence (with or without a repeat rule); completed occurrences keep theirs.
- The details (phone sheet and desktop drawer) show it under "Usual vendor" with what they do and tap-to-call / tap-to-email pills (`usualVendorOf(group, vendors)`: a link to a Vendor no longer in the list shows as none).
- Removing a Vendor: the confirmation says how many Jobs use it (`vendorRemovalMessage`), then `api.maintenance.removeVendor(id, vendors.remove)` runs `removeVendor` (`maintenanceStore.ts`): deletes the Vendor, and only once that succeeded `clearVendorLinks` clears every `VENDOR_LINKS` field (`usualVendorId`, `bookingVendorId`; a booking keeps its state) naming it on open occurrences, archived ones too, version-checked with a re-read when a row changed, one failed row not stopping the rest (`{ cleared, failed }`; failures show the red message).
- Agents: `get_house` (and the job `update_house` / `house_action` return) carries `usualVendor` `{ id, name, phone }` or null (`usualVendorOf`, so a removed Vendor shows null; occurrences still carry the raw `usualVendorId`), with existing `get_house` keys.
- `save_vendor` (its own key permission, `saveVendor` in `amplify/functions/mcp/homeProfile.ts` over the `vendors` member of the MCP `Store`): no `id` = add (`name` required, plus `phone`, `email`, `services`, `notes`; checked with `checkVendor`, tagged with the agent as `source`); `id` + any fields = edit, only given fields change, "" or null clears an optional one, who added it stays; `id` + `remove: true` (nothing else) = remove through `removeVendor`, returning `{ removed, jobs_cleared }`.
- `usual_for` / `clear_usual_for` (job ids or any of their occurrence ids) set or clear it as those Jobs' usual Vendor in the same call through `setUsualVendor`; every listed Job is checked first (an unknown, archived or pending Job is refused and named, nothing written), and clearing skips a Job using a different Vendor.
- A duplicate name is refused with the existing id ("Lawn Doctor is already in your Vendors (id X). Use save_vendor with id X to change it.").
- `get_home_profile` lists every Vendor by name with id, name, phone, email, services, notes (empty = null), `addedBy` and `jobs` (`{ id, title, archived }` by title, `jobsUsingVendor`).
- See `docs/house-mcp.md`.

## Service details

- Service details (on a completed occurrence; rules in `src/lib/serviceDetails.ts`, pure, for the agent tools to reuse): who did it (`serviceBy`, the name as text at the time, unset = Brandon, plus `serviceVendorId` when a Vendor was picked; removing the Vendor never changes it), cost (`serviceCost`, dollars 0 to 1,000,000 with at most 2 decimal places, `checkServiceCost`/`parseServiceCost`) and visit notes (`serviceNotes`, max 5000), separate from the Job's notes.
- `checkServiceDetails(details, vendors)` turns a `ServiceDetails` change (`who`: `{ vendorId }`, `{ name }` or null for Brandon; `cost`; `notes`; left out = unchanged, null = clear) into those fields, refusing an unknown Vendor, an empty or over-200 name, a bad cost or long notes with a plain message.
- Completing: the job sheet's completion form has Who did it (You, the Vendors by name, Someone else… with a Name box), Cost and Visit notes (`ServiceDetailsFields`), sent with `api.maintenance.complete(id, date, details)`; `completeMaintenance(store, id, date, today, { details, vendors })` writes them in the same version-checked write as `done` and checks them first (a bad value refuses the completion).
- Who did it left out (a swipe on Today, `house_action`) takes `defaultServiceWho(task, vendors)`: the usual Vendor when the Job is Pro (`maintenanceWhoChoice`, so mixed labels aren't), else Brandon; a Booked occurrence's booking Vendor comes first.
- The form starts on that default and follows the DIY / Pro and Usual vendor picks above it until changed (`serviceForm`/`serviceFormDetails`).
- `maintenanceActions` takes a `vendors` getter for this (`useTasks(vendors)`; App passes `useVendors`' list).
- Later: `recordMaintenanceService(store, id, details, vendors)` (`api.maintenance.recordService`) on any completed entry, including an initial last-done entry and one on an archived Job, changes only the given fields, version-checked; it refuses an open occurrence, and never touches the open occurrence or its due date.
- Completed entries (opened from History or by tapping a row of the details' Service history) show Done by, Cost and Visit notes and a Service details form with Save service details; nothing else on them is editable.
- History rows and the details' Service history show who and the cost (`serviceSummary`: "Lawn Doctor · $85.50", "You").
- `maintenanceSuccessor` and the last-done snapshot start with none (the snapshot also with no booking or waiting).
- Undo leaves them on the reopened row (only completed entries show them), so completing again keeps them unless changed.
- Agents (`mcp/house.ts`, same rules through `checkServiceDetails`, agent arguments `SERVICE_FIELDS`: `vendor_id` (its name is stored; an unknown id refused) or `done_by` (a name; null = Brandon), `cost`, `visit_notes`, null clears): `house_action` `complete` takes them with the existing key, saved in the completion's write, and left out who did it takes `defaultServiceWho` (it gets the Vendor list); with undo, archive, restore or retry they're refused.
- `record_house_service` (its own key permission; `id` of a completed entry, archived Jobs and last-done entries included, plus at least one of those fields) runs `recordMaintenanceService`, refusing an open occurrence or an unknown id, and returns `{ job, entry }`.
- `get_house` (and every returned job) adds `service: { doneBy, vendorId, cost, visitNotes }` to each history entry (`historyEntry`; `doneBy` the stored name or `"user"`, empty ones null); the raw `service*` fields stay on the rows.

## Booking

- Booking (docs/adr/0001: no appointment field; the appointment is the due date and time).
- Rules in `src/lib/booking.ts` (pure, for the agent tools to reuse): `bookingPatch(task, change, { today, now, by, vendors })` turns a `BookingChange` (`to_book` with optional `booker`/`vendorId`; `booked` with `date` today or later, `time` "HH:MM", optional `booker`/`vendorId`; `clear`) into fields.
- A Vendor left out keeps the booked one, else the usual one (null = none; an unknown id is refused); a Booker left out is the agent when `by` (the agent's name) is given, and for an app change keeps the current one, else Brandon.
- Every change stamps `bookingAt` and sets `bookingBy` to `by`, so an app change clears it (like Orders' `statusBy`).
- To book leaves the due date alone.
- Booked sets `due` and `dueTime` to the appointment, clears any reminder and the Waiting on fields, and clears `sortOrder` when the day changes, so the Job isn't overdue while booked and shows on Today that day with its time.
- Clear removes the booking fields and the due time (`UNBOOKED`), keeping the date.
- `bookMaintenance(store, jobOrOccurrenceId, change, today, { by, vendors, now })` (`maintenanceStore.ts`, `api.maintenance.book`) writes it to the open occurrence, version-checked; refused on an archived Job or one waiting on a retry.
- Any other change to a Booked occurrence's date or time clears the booking and the time (`UNBOOKED`): Postpone (above), a new Next due in the job sheet (`saveMaintenance`) and Next day / the Later button (`movedFields` in `reschedule`, `useTasks`).
- Postpone, Save schedule or Mark done with a new date, Next day and Later on a Booked Job ask first (`rebookWarning` in a "Clear the booking?" sheet; Postpone's Pick a date stays open until it's answered; App wraps `reschedule` as `moveTask` for Today, Tasks and desktop).
- Completing a Booked occurrence ends the booking: the completed row keeps its fields (an Undo gets the booking back) and `maintenanceSuccessor` starts the next one with none (`NO_BOOKING`, plus no due time or reminder after a Booked one, both branches); who did it defaults to the booked Vendor (`defaultServiceWho`).
- UI: `src/components/MaintenanceBooking.tsx` in the job details (open, non-archived current occurrence only): Status, Appointment, Vendor and Booker, with Book a pro / Change, Mark booked / Change appointment and Clear booking, and a form with Appointment date and Time (Booked), Vendor and Booker (You / Agent).
- The details' tags add "To book" or "Booked · Tue, Nov 24 · 9 AM"; House rows show "Booked · 9 AM", "House agent booking" or "To book" alongside the date.
- Demo mode (`mockBookings`, applied after the demo import by `applyBookings` in `maintenanceStore.ts`, which skips done or already-booked rows and refused ones): the AC service To book by the agent with Pine State, the chimney check Booked with Chimney Sweeps 3 days out at 9 AM.
- Agents: `book_house` (its own key permission; `bookHouse` in `mcp/house.ts`): `id` (job or current occurrence) and `state` `to_book` (optional `booker` `agent`/`user`, `vendor_id` (null = none), `waiting_on` (null = back to open) and `follow_up`, a follow-up day without a `waiting_on` name refused at the tool), `booked` (`date` and `time` required, optional `booker`, `vendor_id`) or `clear` (nothing else); fields not for that state, an unknown Vendor (pointing to `get_home_profile`), an archived Job (pointing to `house_action` restore) and a pending one are refused.
- It runs `bookMaintenance` with `by` = the agent's name, so the Booker defaults to the agent and `bookingBy`/`bookingAt` record it; `to_book` with waiting passes `waiting` to `bookMaintenance` (`BookingOptions.waiting`, To book only), which merges `checkWaiting` into `bookingPatch`'s fields for one version-checked write.
- The description says to mark To book only after Brandon has said yes.
- `get_house` (existing keys) adds per job `booking` (`{ state, booker: agent|user, vendor: { id, name, phone } | null, appointment: { date, time } | null, changedBy: agent name | "user", changedAt }` or null; from the open occurrence only, `isBooked`/`isToBook`) and `waiting` (`{ on, since, followUp }` or null).
- Booked push: when an agent marks a Job Booked, the notify function pushes "Booked: Clean the gutters" / "Lawn Doctor · Tue, Nov 24, 9:00 AM" (appointment alone with no Vendor; the year only when it isn't the app's; `bookingNote` in `notify/plan.ts`).
- Only open, non-archived maintenance occurrences that are Booked (`isBooked`) with `bookingBy` set (an agent's change; an app change clears it) and `bookingAt` in the last hour (`BOOKING_WINDOW`), once per booking change (log key `booked:<occurrence id>:<bookingAt>`, so a rebooking pushes again); tag `booked:<Job id>`, so a newer booking replaces the old notification.
- To book, waiting, Postpone and Clear send nothing.
- Vendor names come from the `Vendor` table (the notify function reads it through the schema-wide grant).
- Tapping opens `/?house=<Job id>`: House with that Job's details (phone sheet or desktop drawer) once it's loaded, cold launch or app open (`houseFromUrl`/`targetIn` in `openFromNotification.ts`, `houseJobId` in `App.tsx`, `openJobId`/`onOpened` on `House`, `maintenanceOpenTarget` in `maintenance.ts`; any other navigation forgets it).
- Setting: Bookings (`NotificationSettings.bookingsEnabled`, null = on).

## Waiting on

- Waiting on (House): a Job uses the ordinary Waiting on state (`waitingSince`/`waitingOn`/`followUp` on its open occurrence; see Waiting on in `tasks.md`).
- `setMaintenanceWaiting(store, jobOrOccurrenceId, waiting | null, { now })` (`maintenanceStore.ts`, `api.maintenance.wait`) writes `checkWaiting` (`src/lib/waiting.ts`: `waitingFields` as a write, refusing a follow-up day that isn't a real date) to the open occurrence, version-checked: staying in waiting keeps its start, null goes back to open.
- Refused on an archived Job, one waiting on a retry and a Booked one ("Clear the booking first").
- Every route goes through it: the job details, and a Job's task row (the desktop stopwatch, which isn't offered on a Booked Job, `canMoveToWaiting`; the Waiting tab's swipe back to open; Today's Later on a waiting Job), via `setWaiting` in `useTasks` (`waitAsJob` in `maintenanceStore.ts`).
- `book_house` `to_book` with waiting-on and a follow-up day reuses it through `bookMaintenance`'s `waiting` option (one write).
- UI: `src/components/MaintenanceWaiting.tsx` in the job details (open, non-archived current occurrence; phone sheet and desktop drawer), under Booking: the waiting line and follow-up, a Status switch (Open / Waiting on someone) and the task sheet's `WaitingFields`, with Move to Waiting / Save; on a Booked Job it only says it isn't waiting.
- The details' tags and House rows add `waitingLabel` and follow-up text.
- A waiting Job behaves like any waiting task: `regularTasks` keeps its open occurrence (even with no due date), so it's off Today and Tasks' Upcoming, on the Waiting tab, back on Today on its follow-up day tagged Follow up with the follow-up push (notify sees open non-archived maintenance rows); it stays in House’s Maintenance view under its due date.
- Booked ends it (`bookingPatch`); completing keeps it on the completed entry, and `maintenanceSuccessor` starts the next occurrence open in both branches.

## Demo mode

- `VITE_DEMO=1 npm run dev` forces development-only demo mode without moving backend outputs.
- Run `node scripts/maintenance-browser-check.mjs` against that server for import (10 seasonal Jobs scheduled, 17 to set up, Next 14 days, Later by month, the collapsible Needs dates list and the Maintenance filters; the demo's To book and Booked Jobs),
  - job rows (aligned column headings and readable job titles through the 899px/900px layout switch, tag creation, reuse, removal, wrapping and recurrence, dates, booking status, a mixed DIY / Pro label, the Call link beside, never inside, the row button and none while an agent arranges it, Home facts in details),
  - waiting on someone (the job sheet's fields, row and details, off Tasks' Upcoming onto Waiting, Booked ending it),
  - booking (To book then Booked with a past date refused, rows and details, Tasks with its time, the booked-vendor default, Postpone and the desktop Later button asking first, Postpone clearing it, Clear booking keeping the date),
  - Home facts (add, edit, refuse, area spelling, remove; job details), Vendors (list order, call and email links, add, refuse, edit, clear a field, remove),
  - the usual Vendor (pick, details, listed under the Vendor, kept by the next occurrence, locked while archived, cleared with the Vendor),
  - Service details (DIY and Pro defaults, a typed name, editing a History entry with cost refusals, not carried on, the desktop drawer in both themes),
  - scheduling, shared Today/Tasks details, Postpone, completion/Undo, archive/restore, a booked push opening the Job (app open on desktop and phone, cold launch) and responsive theme checks (adding and removing a fact and a Vendor at phone and desktop widths in both themes).
- On the phone it opens House through More (checking More stays selected, and Back to More after a booked push).
- Install Playwright Chromium first.
