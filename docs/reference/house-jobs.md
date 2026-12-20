# House maintenance Jobs

See [House](house.md) for Home facts, Vendors, Service details, Booking and Waiting on. See [Demo mode](house.md#demo-mode) for the browser check.

## Agenda and filters

- `src/screens/House.tsx` shows one agenda column in `src/house.css`.
- See `House` for navigation, filters and group order. Phone uses More, desktop the rail. Default to Maintenance and Active. Later and Needs dates start collapsed and expand independently. Schedule from details. Keep retry available for pending successors.
- `src/lib/houseView.ts` derives the agenda on the device.
- `futureAgenda` uses the same `maintenanceStatus` cutoff as job details (`DUE_SOON_DAYS`).
- Later groups jobs by due month and year, earliest first.
- See `agendaRow` for date and missing schedule labels. Include the year when needed.
- Booking and waiting details including follow-ups appear under the title, in place of the phone’s area label.
- DIY/Pro stays visible.
- A separate Call link uses `rowCallVendor` (booked Vendor first, then usual Vendor, never while an agent arranges the booking or on archived or pending jobs).
- `maintenanceFilterChips` counts Active, Needs dates and Archived.
- `historyMonths` groups permanent service history by completion month, newest first, retaining undated records.
- See `src/components/MaintenanceAgenda.tsx` for columns. Align all rows on shared grid tracks.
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
- `MaintenanceDetails` keeps forms mounted when sections collapse.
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
  - and the next one is due on the first Anchor date after both that Anchor and the completion day (`maintenanceNext` behind `maintenanceSuccessor`, so the app, task-repeat's reconciliation and `house_action` agree), so one Booked or moved before the Anchor day still comes back next year, one postponed even past half a year comes back on the next Anchor still ahead (Spring postponed to Oct 2 and done then: the next April 1), and one done over a year late comes due on the next Anchor still ahead; with no due date, the next Anchor after the completion day.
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
- See `maintenanceStatusLabel` for details tag text.
- `maintenanceDueWithin(groups, today, days)` keeps non-archived Jobs that are overdue, due within `days`, need scheduling or are pending.
- Postpone (job details on phone and desktop, `src/components/MaintenancePostpone.tsx`): 1 week, 2 weeks or Pick a date moves the open Occurrence's due date later without recording it as done.
- Offered only on a non-archived Job with an open, dated Occurrence.
- Rules in `postponedDue` (`src/lib/maintenance.ts`: 1 to 365 days counted from the current due date, or a date after it; no due date and completed entries refused) and `postponeMaintenance` (`maintenanceStore.ts`: refuses archived Jobs, one version-checked write of `due`, clears `sortOrder`; on a Booked occurrence the same write clears the booking and due time, and `bookingCleared` says so).
- The Anchor and repeat rule are untouched, so the next Occurrence is worked out as before (a postponed seasonal Job still comes back on its Anchor).
- The postponed Job shows on Today and Tasks on its new date and adds nothing to Service history.

## Agent tools and Job settings

- See [House MCP](../house-mcp.md) for request and response fields, scheduling and partial writes. Scoped tools: `get_house`, `add_house`, `update_house`, `house_action` and `postpone_house` (`amplify/functions/mcp/house.ts`). Postpone takes either 1–365 days or a date. Set missing dates via update and restore archived Jobs before postponing.
- Only keys missing a required scope need replacement.
- Completion requires the current occurrence ID; Undo requires its completed ID.
- `add_house` returns the new occurrence as `job`.
- `historyEntry` in `amplify/functions/mcp/house.ts` excludes booking and waiting fields retained for Undo. Only the open Occurrence supplies live booking and waiting details.
- `get_house` takes an optional `within_days` (whole number 0 to 365, `readHouse` in `mcp/house.ts`) for only what needs attention, and works with existing keys that have `get_house`.
- See [Job tags](../house-mcp.md#job-tags) for agent fields. Existing scopes apply. Validate before writing. On edit omit to preserve, replace in full or send `[]` to clear. History keeps its tags.
- DIY / Pro (`maintenanceWho`): a DIY / Pro switch in the job sheet's form (saved with Save schedule or Mark done; `who` on `MaintenancePatch`, left out = unchanged) or `update_house` `who` (exactly `DIY` or `Pro`, else refused) changes it on the open occurrence; the successor copies it, and completed occurrences keep theirs (History rows and the sheet's Service history show each one's label).
- Two imported Jobs have mixed labels ("DIY or Pro", "DIY check; Pro if problems"): shown as-is with neither button selected (`maintenanceWhoChoice` returns null, so they count as neither DIY nor Pro) until one is picked.
- `saveMaintenance` refuses any edit while the Job's root is archived.
- Generic deletion archives maintenance; bulk completed clearing and daily cleanup retain its history.
- Undo is refused once the successor has changed.
- Reconciliation failure leaves a recorded completion and a retry action; multi-write errors do not claim all saved steps were undone.
- Current implementation/design: `docs/superpowers/specs/2026-11-08-home-maintenance-design.md`.
