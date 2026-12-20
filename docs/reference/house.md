# House / home maintenance

See [maintenance Jobs](house-jobs.md) for the agenda, filters, import, recurrence, status, postponement, agent tools and Job settings. See [House MCP](../house-mcp.md) for the agent fields.

## Home facts

- See `homeFactGroups` for alphabetical groups and `src/components/HomeFactSheet.tsx` for fields and area suggestions. Show agent attribution and confirm removal (`ConfirmDeleteSheet`).
- Rules in `src/lib/homeFacts.ts` (pure, shared with the agent tools): label (max 200), value (max 1000) and area (max 200) required; an area that differs from a Job area (or another fact's area) only by case takes that spelling (`matchArea`; a new area is fine); a second fact with the same label and area, ignoring case, is refused with the existing fact's id (`checkHomeFact`).
- A Job's details (phone sheet and desktop drawer) list the facts for its area under "Home facts", nothing when there are none (`factsForArea`).
- `useHomeFacts` (`src/lib/useHomeFacts.ts`) runs once in `App.tsx` and is passed to House, the desktop layout and the job sheet opened from Today/Tasks: a live list saved on the device (`dataCache` part `homeFacts`), changes shown at once and undone with the red message if saving fails (`useOptimisticList`).
- Demo facts: `mockHomeFacts`.
- Not in search.
- Kept until removed.
- [Home profile](../house-mcp.md#home-profile) covers `get_home_profile` and `save_home_fact`, each separately scoped. See `readHomeProfile` and `saveHomeFact` in `amplify/functions/mcp/homeProfile.ts` (MCP `Store.homeFacts`). Agent adds set source. Partial edits preserve attribution.
- Unknown arguments and ids are refused; a duplicate names the existing id ("… (id X). Use save_home_fact with id X to change it.").
- `get_home_profile` also returns `vendors` (see Vendors).

## Vendors

- Vendors (Home view, under the facts): the companies and people Brandon hires, by name (`sortVendors`), each row the name, what they do, notes (3 lines) and "Added by <agent>", with call and email icons beside it (`phoneHref`: digits and a leading +, an extension as `,<ext>`; `emailHref`).
- See `src/components/VendorSheet.tsx` for fields. Confirm removal (`ConfirmDeleteSheet`).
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
- See [Vendors](../house-mcp.md#vendors) for agent fields. Existing `get_house` keys see `usualVendor` through `usualVendorOf`. A removed Vendor resolves to null even if the raw ID remains.
- `save_vendor` has its own permission (`saveVendor` in `amplify/functions/mcp/homeProfile.ts`, MCP `Store.vendors`). Use `checkVendor` and `removeVendor`. Agent adds set source. Partial edits preserve attribution and empty strings or null clear optional fields. Removal must be the only action.
- `usual_for` / `clear_usual_for` (job ids or any of their occurrence ids) set or clear it as those Jobs' usual Vendor in the same call through `setUsualVendor`; every listed Job is checked first (an unknown, archived or pending Job is refused and named, nothing written), and clearing skips a Job using a different Vendor.
- Duplicate names return the existing id. For Vendor and linked Job listings see `vendorView` and `readHomeProfile` in the same module.

## Service details

- Service details (on a completed occurrence; rules in `src/lib/serviceDetails.ts`, pure, for the agent tools to reuse): who did it (`serviceBy`, the name as text at the time, unset = Brandon, plus `serviceVendorId` when a Vendor was picked; removing the Vendor never changes it), cost (`serviceCost`, dollars 0 to 1,000,000 with at most 2 decimal places, `checkServiceCost`/`parseServiceCost`) and visit notes (`serviceNotes`, max 5000), separate from the Job's notes.
- `checkServiceDetails(details, vendors)` turns a `ServiceDetails` change (`who`: `{ vendorId }`, `{ name }` or null for Brandon; `cost`; `notes`; left out = unchanged, null = clear) into those fields, refusing an unknown Vendor, an empty or over-200 name, a bad cost or long notes with a plain message.
- `ServiceDetailsFields` feeds `api.maintenance.complete`. Validate before completion and write details with `done` in one version-checked write (`completeMaintenance` in `src/lib/maintenanceStore.ts`).
- Who did it left out (a swipe on Today, `house_action`) takes `defaultServiceWho(task, vendors)`: the usual Vendor when the Job is Pro (`maintenanceWhoChoice`, so mixed labels aren't), else Brandon; a Booked occurrence's booking Vendor comes first.
- The form starts on that default and follows the DIY / Pro and Usual vendor picks above it until changed (`serviceForm`/`serviceFormDetails`).
- `maintenanceActions` takes a `vendors` getter for this (`useTasks(vendors)`; App passes `useVendors`' list).
- Later: `recordMaintenanceService(store, id, details, vendors)` (`api.maintenance.recordService`) on any completed entry, including an initial last-done entry and one on an archived Job, changes only the given fields, version-checked; it refuses an open occurrence, and never touches the open occurrence or its due date.
- Only Service details are editable on completed entries. See `serviceSummary` for History and the details sheet.
- `maintenanceSuccessor` and the last-done snapshot start with none (the snapshot also with no booking or waiting).
- Undo leaves them on the reopened row (only completed entries show them), so completing again keeps them unless changed.
- See [Service details](../house-mcp.md#service-details) and `SERVICE_FIELDS` in `amplify/functions/mcp/house.ts`. Existing `house_action` keys can supply details only on complete. Apply `checkServiceDetails` and `defaultServiceWho` with the Vendor list. Null clears.
- `record_house_service` (its own key permission; `id` of a completed entry, archived Jobs and last-done entries included, plus at least one of those fields) runs `recordMaintenanceService`, refusing an open occurrence or an unknown id, and returns `{ job, entry }`.
- `historyEntry` adds the service view alongside raw fields. Unset performer reads as "user".

## Booking

- Booking (docs/adr/0001: no appointment field; the appointment is the due date and time).
- Rules in `src/lib/booking.ts` (pure, for the agent tools to reuse): `bookingPatch(task, change, { today, now, by, vendors })` turns a `BookingChange` (`to_book` with optional `booker`/`vendorId`; `booked` with `date` today or later, `time` "HH:MM", optional `booker`/`vendorId`; `clear`) into fields.
- A Vendor left out keeps the booked one, else the usual one (null = none; an unknown id is refused); a Booker left out is the agent when `by` (the agent's name) is given, and for an app change keeps the current one, else Brandon.
- Every change stamps `bookingAt` and sets `bookingBy` to `by`, so an app change clears it (like Orders' `statusBy`).
- To book leaves the due date alone.
- Booked sets `due` and `dueTime` to the appointment, clears any reminder and the Waiting on fields, and clears `sortOrder` when the day changes, so the Job isn't overdue while booked and shows on Today that day with its time.
- Clear removes the booking fields and the due time (`UNBOOKED`), keeping the date.
- `bookMaintenance(store, jobOrOccurrenceId, change, today, { by, vendors, now })` (`maintenanceStore.ts`, `api.maintenance.book`) writes it to the open occurrence, version-checked; refused on an archived Job or one waiting on a retry.
- Any other change to a Booked occurrence's date or time clears the booking and the time (`UNBOOKED`): [Postpone](house-jobs.md#status-and-postponement), a new Next due in the job sheet (`saveMaintenance`) and Next day / the Later button (`movedFields` in `reschedule`, `useTasks`).
- Postpone, Save schedule or Mark done with a new date, Next day and Later on a Booked Job ask first (`rebookWarning` in a "Clear the booking?" sheet; Postpone's Pick a date stays open until it's answered; App wraps `reschedule` as `moveTask` for Today, Tasks and desktop).
- Completing a Booked occurrence ends the booking: the completed row keeps its fields (an Undo gets the booking back) and `maintenanceSuccessor` starts the next one with none (`NO_BOOKING`, plus no due time or reminder after a Booked one, both branches); who did it defaults to the booked Vendor (`defaultServiceWho`).
- See `src/components/MaintenanceBooking.tsx` for controls on the current open, non-archived Occurrence and `agendaRow` in `src/lib/houseView.ts` for labels. Distinguish agent arrangements and show appointment time.
- Demo: `applyBookings` in `maintenanceStore.ts` applies `mockBookings` after import, skipping completed, already booked or refused rows.
- `book_house` has its own permission. See `bookHouse` in `amplify/functions/mcp/house.ts` for state-specific fields. Reject unrelated fields, unknown Vendors, archived and pending Jobs. Follow-up requires a waiting name.
- `book_house` runs `bookMaintenance` with `by` = the agent's name, so the Booker defaults to the agent and `bookingBy`/`bookingAt` record it; `to_book` with waiting passes `waiting` to `bookMaintenance` (`BookingOptions.waiting`, To book only), which merges `checkWaiting` into `bookingPatch`'s fields for one version-checked write.
- Mark To book only after Brandon has said yes (see the `book_house` description in `amplify/functions/mcp/server.ts`).
- Existing `get_house` keys see open booking and waiting only (`bookingView`, `waitingView`, `isBooked`, `isToBook` in the MCP flow).
- For agent Booked pushes see `bookingNote` in `notify/plan.ts`. Omit missing Vendor and include the year only outside the app's year.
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
- See `src/components/MaintenanceWaiting.tsx` and shared `WaitingFields` for open, non-archived current Occurrences. Booked Jobs show status only. Use `waitingLabel` and follow-up in details and rows.
- A waiting Job behaves like any waiting task: `regularTasks` keeps its open occurrence (even with no due date), so it's off Today and Tasks' Upcoming, on the Waiting tab, back on Today on its follow-up day tagged Follow up with the follow-up push (notify sees open non-archived maintenance rows); it stays in House’s Maintenance view under its due date.
- Booked ends it (`bookingPatch`); completing keeps it on the completed entry, and `maintenanceSuccessor` starts the next occurrence open in both branches.

## Demo mode

- `VITE_DEMO=1 npm run dev` forces development-only demo mode without moving backend outputs.
- Install Playwright Chromium first. Run `node scripts/maintenance-browser-check.mjs` against that server for scenarios and assertions. Expect 10 seasonal Jobs scheduled and 17 to set up. Check the grid across 899px/900px and both themes. On phone keep More selected and Back to More available after a booked push.
