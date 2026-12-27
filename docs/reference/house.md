# House

See [maintenance Jobs](house-jobs.md) for agenda, scheduling, import, recurrence, status and postponement. [House MCP](../house-mcp.md) defines agent fields. Preserve version checks when updating an occurrence from any screen or tool.

## Home facts

- `src/components/HomeFactSheet.tsx` handles fields and areas. Show agent attribution, confirm removal (`ConfirmDeleteSheet`) and group alphabetically via `homeFactGroups`.
- `src/lib/homeFacts.ts` requires label (max 200), value (1000) and area (200). `matchArea` reuses existing Job or fact spelling ignoring case. Allow new areas. `checkHomeFact` rejects duplicate label plus area ignoring case and returns the existing ID.
- Job details list matching `factsForArea` under Home facts. Hide the section if none.
- `useHomeFacts` in `src/lib/useHomeFacts.ts` runs once in `App.tsx` for House, desktop and Job details opened from Today or Tasks. Cache the live list as `homeFacts` in `dataCache`. `useOptimisticList` rolls back on failure with a red message.
- Use `mockHomeFacts` in demo. Exclude from search and retain until removed.
- [Home profile](../house-mcp.md#home-profile) covers separately scoped `get_home_profile` and `save_home_fact`. See `readHomeProfile` and `saveHomeFact` in `amplify/functions/mcp/homeProfile.ts` (`Store.homeFacts`).
- Agent adds set source. Partial edits preserve attribution. Reject unknown arguments and IDs. Duplicates name the existing ID for editing. The profile includes Vendors.

## Vendors

- Under facts in Home, list by name (`sortVendors`). Include services, up to three lines of notes, “Added by” attribution and call/email icons. `phoneHref` retains digits, leading + and extension as comma plus digits. See `emailHref` for mail.
- `src/components/VendorSheet.tsx` owns the form. Confirm deletion via `ConfirmDeleteSheet`.
- `checkVendor` in `src/lib/vendors.ts` requires a unique name ignoring case (200 characters). Duplicate errors include the existing ID.
- Optional fields are phone (40, digits and standard punctuation, optional extension), email (254, `name@example.com`), services (500) and notes (5000). Omit empty values on creation. Write cleared fields as null on edit.
- `useVendors` in `src/lib/useVendors.ts` runs once in `App.tsx` for both layouts. Cache live `vendors` on device, update immediately and roll back failures with a red message.
- `jobsUsingVendor` lists linked Jobs as buttons under Usual vendor for. Include and mark archived Jobs. Open details on tap.
- Use `mockVendors` in demo. Exclude from search and retain until removed.

## Usual Vendor and removal

- Store one `Task.usualVendorId` on the open occurrence. Offer None or Vendors by name. Save schedule and Mark done send `usualVendorId` on `MaintenancePatch` only if changed so loading cannot clear it. Null means none.
- Agent tools use version-checked `setUsualVendor` in `maintenanceStore.ts` with Job or occurrence ID. Both paths reject archived Jobs. `maintenanceSuccessor` inherits the Vendor even for undated successors. Completed entries keep theirs.
- `usualVendorOf` resolves missing links as none. Otherwise show services, call and email pills in the sheet or drawer.
- Confirm with the Job count from `vendorRemovalMessage`. `api.maintenance.removeVendor` calls `removeVendor` in `maintenanceStore.ts`. Delete the Vendor before `clearVendorLinks`.
- Clear matching `VENDOR_LINKS` (`usualVendorId` and `bookingVendorId`) only on open occurrences including archived ones. Preserve booking state. Version-check and reread changed rows. Continue after failed rows, report cleared/failed counts and show errors in red.

## Vendor tools and permissions

- [Vendor fields](../house-mcp.md#vendors) apply to `get_house`, which exposes `usualVendor` for existing keys. Removed Vendors resolve to null even with a lingering ID.
- `save_vendor` requires its own scope. `saveVendor` in `amplify/functions/mcp/homeProfile.ts` uses `Store.vendors`, `checkVendor` and `removeVendor`. Adds set source. Partial edits preserve it. Clear optional fields with empty string or null. Removal must be the only action.
- `usual_for` and `clear_usual_for` accept Job or occurrence IDs. Use `setUsualVendor` in the same call. Before writing, reject and name any unknown, archived or pending Job. Clearing skips Jobs using a different Vendor.
- Return existing ID on duplicate. See `vendorView` and `readHomeProfile` for linked Jobs.

## Service details

- `src/lib/serviceDetails.ts` handles completed occurrences only. Store `serviceBy` as the name at service time (unset means Brandon) and `serviceVendorId` when chosen. Vendor deletion preserves history.
- `serviceCost` is 0–1,000,000 dollars with up to two decimals (`checkServiceCost` and `parseServiceCost`). `serviceNotes` allows 5000 characters separate from Job notes.
- `checkServiceDetails` converts `ServiceDetails` (who as vendorId, name or null for Brandon, plus cost and notes). Omission preserves, null clears. Reject unknown Vendors, empty or over-200 names, invalid costs and long notes.
- `ServiceDetailsFields` feeds `api.maintenance.complete`. Validate before completion and save with `done` in one version-checked write (`completeMaintenance` in `src/lib/maintenanceStore.ts`).
- `defaultServiceWho` also applies to swipes and `house_action`. Prefer the Booked Vendor, then usual Vendor for Pro, else Brandon. Mixed labels do not qualify (`maintenanceWhoChoice`).
- `serviceForm` and `serviceFormDetails` follow DIY/Pro and usual Vendor until manually changed. `maintenanceActions` receives a Vendors getter via `useTasks(vendors)` and App's `useVendors`.
- `recordMaintenanceService` (`api.maintenance.recordService`) version-checks partial edits even on archived Jobs and initial last-done entries. Refuse open occurrences. Never change the open row or its due date. Only Service details are editable on completed rows.
- `serviceSummary` renders history and details. `maintenanceSuccessor` and last-done snapshots start without details. Snapshots also lack booking and waiting. Undo retains details on the reopened row, hidden until completed again.

## Service details in MCP

- See [Service details](../house-mcp.md#service-details) and `SERVICE_FIELDS` in `amplify/functions/mcp/house.ts`. Existing `house_action` keys may supply details only at completion.
- Use `checkServiceDetails` and `defaultServiceWho` with Vendors. Null clears. `historyEntry` includes the service view and raw fields. An unset performer reads “user”.
- `record_house_service` needs its own permission, completed entry ID and at least one field. Allow archived Jobs and last-done entries. `recordMaintenanceService` rejects open or unknown IDs. Return job and entry.

## Booking

- The appointment is the due date and time (ADR 0001). `bookingPatch` in `src/lib/booking.ts` maps `BookingChange` using today, now, by and Vendors.
- `to_book` preserves the date. `booked` requires today or later and HH:MM. Both accept optional booker and vendorId. `clear` removes booking fields and time (`UNBOOKED`), retaining date.
- Omitted Vendor keeps booked then usual Vendor. Null means none. Reject unknown IDs. Omitted Booker defaults to agent for agent changes, otherwise current Booker or Brandon.
- Every change stamps `bookingAt` and sets `bookingBy` from agent name, cleared by app changes. Booked sets `due` and `dueTime`, clears reminders and waiting, and clears `sortOrder` on day change. Show it on Today on the appointment day.
- `bookMaintenance` in `maintenanceStore.ts` (`api.maintenance.book`) version-checks the open occurrence by Job or occurrence ID. Reject archived and pending Jobs.
- Other date or time changes clear booking and time via `UNBOOKED`. Confirm with `rebookWarning` before [Postpone](house-jobs.md#status-and-postponement), Save schedule or Mark done with a new date, Next day or Later. Keep Pick a date open pending confirmation.
- See `saveMaintenance` and `movedFields` in `reschedule` in `useTasks`. App wraps rescheduling as `moveTask`.
- Completion retains booking on the completed row for Undo. `defaultServiceWho` prefers booked Vendor. Both `maintenanceSuccessor` paths use `NO_BOOKING` and remove due time and reminder after booking.
- `src/components/MaintenanceBooking.tsx` controls open non-archived Jobs. `agendaRow` in `src/lib/houseView.ts` distinguishes agent arrangements and shows time.
- Demo `applyBookings` in `maintenanceStore.ts` applies `mockBookings` after import, skipping completed, booked and refused entries.

## Booking in MCP and book_house

- Mark To book only with Brandon's agreement (tool description in `amplify/functions/mcp/server.ts`).
- `book_house` requires its own permission. `bookHouse` in `amplify/functions/mcp/house.ts` checks state-specific fields and rejects unrelated fields, unknown Vendors and archived or pending Jobs.
- Pass agent name as `by` to `bookMaintenance` for Booker default, `bookingBy` and `bookingAt`. Only `to_book` accepts `BookingOptions.waiting`. Require a name for follow-up. Combine `checkWaiting` with `bookingPatch` in one version-checked write.
- Existing `get_house` keys see only open booking and waiting (`bookingView`, `waitingView`, `isBooked`, `isToBook`).

## Booking notifications

- `bookingNote` in `notify/plan.ts` covers open, non-archived Booked occurrences with agent `bookingBy` and `bookingAt` in the last hour (`BOOKING_WINDOW`). App changes, To book, waiting, Postpone and Clear send nothing.
- Log once per `booked:<occurrence id>:<bookingAt>`. Tag `booked:<Job id>` replaces earlier pushes. Omit missing Vendor names. Include the year only outside the current app year. The notify function reads Vendor names through its schema-wide grant.
- `/?house=<Job id>` opens House details on cold or live taps. `targetFromUrl` and `targetIn` in `src/lib/openFromNotification.ts` set `houseJobId` in `App.tsx`. House uses `openJobId`, `onOpened` and `maintenanceOpenTarget` in `maintenance.ts` once loaded. Other navigation forgets the target.
- `NotificationSettings.bookingsEnabled` defaults on.

## Waiting on

- Use normal `waitingSince`, `waitingOn` and `followUp` on the open occurrence (see `tasks.md`).
- `setMaintenanceWaiting` in `maintenanceStore.ts` (`api.maintenance.wait`) accepts Job or occurrence ID. `checkWaiting` in `src/lib/waiting.ts` validates follow-up day and writes `waitingFields` with a version check. Preserve start while waiting. Null reopens.
- Refuse archived, pending and Booked Jobs. Booked Jobs show status only. `src/components/MaintenanceWaiting.tsx` and `WaitingFields` use `waitingLabel` and follow-up in details and rows.
- Job details call `api.maintenance.wait` directly. For stopwatch, Waiting swipe and Today’s Later, `setWaiting` in `src/lib/useTasks.ts` delegates to the same action via `waitAsJob`. Hide stopwatch on Booked via `canMoveToWaiting`. `book_house` can combine waiting and `to_book` in `bookMaintenance`.
- `regularTasks` retains even undated waiting Jobs. Keep them on Waiting and under their due date in House. Remove from Upcoming and Today until follow-up, then show Follow up on Today and send a push.
- Booked ends waiting. Completion retains it for Undo. Both successor paths start open.

## Demo mode

- Start `VITE_DEMO=1 npm run dev` with Playwright Chromium installed. Run `node scripts/maintenance-browser-check.mjs` against that server.
- Expect 10 seasonal Jobs scheduled and 17 needing dates. Check both themes across 899px/900px and verify More stays selected with Back to More after a booked push.
