# House maintenance Jobs

See [House](house.md) for Home facts, Vendors, Service details, booking and waiting. [Demo mode](house.md#demo-mode) covers browser checks. Keep completed records permanently.

## Agenda and filters

- `src/screens/House.tsx` and `src/house.css` render one column from More or the desktop rail. Default to Maintenance and Active. Collapse Later and Needs dates independently. Schedule in details. Retain Retry for pending successors.
- `src/lib/houseView.ts` builds the local agenda. `futureAgenda` shares the `maintenanceStatus` cutoff (`DUE_SOON_DAYS`). Group Later by due month and year, earliest first.
- `agendaRow` labels dates with year where needed and missing schedules. Booking, waiting and follow-up replace the phone area label under the title. Keep DIY/Pro visible.
- `rowCallVendor` prefers booked then usual Vendor. Hide during agent arrangements, archive or pending retry. Give Call a separate target from the title.
- `maintenanceFilterChips` counts Active, Needs dates and Archived. `historyMonths` groups by completion month newest first, retaining undated records.
- `src/components/MaintenanceAgenda.tsx` aligns columns across rows. Below 900px (`.screen.house`), keep Tags and DIY/Pro headers accessible with inline labels. The compact grid follows the shell's 430px cap.

## Job tags

- Keep tags separate from area and DIY/Pro. `src/components/MaintenanceTags.tsx` offers free text, removal and reuse from saved occurrences.
- Enter or Add tag makes a removable button. Elsewhere show plain words separated by dots. Save schedule and Mark done include unfinished input.
- `maintenanceTags` in `src/lib/maintenance.ts` normalizes whitespace and keeps the first spelling of case-insensitive duplicates.
- `saveMaintenance` in `src/lib/maintenanceStore.ts` preserves omitted tags and clears on an empty list. `maintenanceSuccessor` carries tags to dated and undated Jobs. Completed records keep their own.

## Job details and forms

- Selection, Vendor link or notification opens `src/components/MaintenanceSheet.tsx` with `agenda` (bottom sheet on phone, right drawer on desktop). Today and Tasks keep the expanded form.
- `src/components/MaintenanceDetails.tsx` keeps collapsed forms mounted. Initially expand schedule for undated Jobs. Reschedule opens settings. Mark done follows normal completion.

## Import and recurring Jobs

- Import the frozen 27 rows in `src/data/maintenance.json` once, retaining instructions, notes, frequencies and DIY/Pro labels. See `docs/superpowers/specs/2026-11-08-home-maintenance-source.json` for provenance. No runtime Google Drive access.
- Deterministic root IDs allow concurrent or partial retry without resetting saved work. `maintenanceSeed(today)` in `src/lib/maintenanceSeed.ts` initially dates seasonal Jobs only.
- `src/lib/maintenance.ts` groups Task occurrences by stable `maintenanceId`, derives due list and history and validates dates and intervals. Only scheduled active Jobs appear as ordinary due tasks under their original IDs. See Waiting on in `house.md` for follow-ups.
- Undated and archived Jobs and retained completions stay in House. Preserve historical titles, instructions and notes.
- `maintenanceStore.ts` owns import, save, past work, completion, Undo, archive, restore and retry.

## Recurring Jobs, seasonal anchors and due dates

- Monthly, quarterly and yearly intervals run from actual completion. Multi-year Jobs require an exact interval.
- Spring and Fall store annual Anchors as `repeat` and retain them across deferrals. Default April 1 and October 1 (`DEFAULT_ANCHORS` in `maintenance.ts`).
- Seasonal Jobs come due once per season. For an undated Job (new, `add_house` or cleared), `maintenanceSchedule` suggests the next Anchor on or after today.
- `seasonAnchor` assigns completion to the next Anchor on or after due date if within 90 days (`SEASON_LEAD_DAYS`), otherwise to the last Anchor on or before due date even after a long postponement.
- `maintenanceNext` in `maintenanceSuccessor` picks the first Anchor after both that season's Anchor and completion for app, task-repeat and `house_action`. Early booking still returns next year. A Spring Job postponed to October 2 and completed then returns April 1. Even a year late, use the next future Anchor.
- Without a due date take the first Anchor after completion. Other never-completed Jobs need scheduling. Last done can derive first due date. Explicit Next due wins. Reject future completions.

## Successors, archive and Undo

- The retained root Task owns archive state even after completion. Project onto open occurrences for notifications and MCP. Refuse edits on archived roots via `saveMaintenance`. Generic deletion archives. Bulk clearing and daily cleanup preserve history.
- `maintenanceSuccessor` uses a deterministic ID so app and task-repeat can reconcile the same completion. Even an unconfigured interval gets an undated open successor.
- `maintenanceMutation.ts` uses AppSync mutation conditions for first-completion wins and version-checked Undo deletion. Return full subscription fields. Reject Undo after successor edits.
- On reconciliation failure preserve completion, offer Retry and report partial success accurately. See `docs/superpowers/specs/2026-11-08-home-maintenance-design.md`.

## Status and postponement

- `maintenanceStatus` in `maintenance.ts` compares today with open due date. Return `overdue`, `due_today`, `due_soon` (1 through 14 days), `later` or `needs_scheduling` with `daysUntilDue` or `daysOverdue`. While `pending` use null status.
- `maintenanceStatusLabel` supplies detail wording. `maintenanceDueWithin` includes active Jobs overdue, due inside the window, undated or pending.
- `src/components/MaintenancePostpone.tsx` offers one week, two weeks or Pick a date only on open dated occurrences of active Jobs.
- `postponedDue` accepts 1–365 days from the current due date or a later date. Reject undated or completed rows. `postponeMaintenance` in `maintenanceStore.ts` rejects archived Jobs.
- One version-checked write updates `due` and clears `sortOrder`. Also clear booking and time on Booked rows (`bookingCleared`). Keep Anchor and repeat. Show on Today and Tasks on the new date. Leave Service history unchanged.

## Agent tools and Job tags

- [House MCP](../house-mcp.md) defines fields, partial writes and scheduling for `get_house`, `add_house`, `update_house`, `house_action` and `postpone_house` in `amplify/functions/mcp/house.ts`. Replace only keys missing required scopes.
- `add_house` returns the occurrence as `job`. Postpone by 1–365 days or date. Set missing dates via update and restore archived Jobs before postponing.
- Complete by current occurrence ID and undo by completed ID. `historyEntry` excludes booking and waiting retained for Undo. Only open occurrences supply live state.
- Existing `get_house` keys accept `within_days`, integer 0–365 (`readHouse` in `mcp/house.ts`).
- [Job tags](../house-mcp.md#job-tags) use existing permissions. Validate before writing. Omit to preserve, replace in full or clear with `[]`. Keep historical tags.

## Job settings and DIY or Pro

- `src/components/MaintenanceDetails.tsx` saves `maintenanceWho` on Save schedule or Mark done. Preserve omitted `who` on `MaintenancePatch`. `update_house` accepts DIY or Pro only.
- The successor inherits the choice. Preserve labels in History and Service history.
- For the two mixed imports (“DIY or Pro”, “DIY check; Pro if problems”), display the original label with neither option selected. `maintenanceWhoChoice` returns null until a choice is made.
