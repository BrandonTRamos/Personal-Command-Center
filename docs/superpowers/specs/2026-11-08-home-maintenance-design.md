# Home maintenance: Due list

Status: approved by Brandon with “Implement”. Implemented on `feat/home-maintenance-design`; independent branch review completed and all four substantive findings fixed with regression tests. Not deployed.

## Intent and decisions

Add a phone-first House tab to Personal Command Center, following the Due list mockup in `docs/mockups/home-maintenance.html`. Help Brandon see what needs doing next, read the instructions, record work, and keep a permanent service history. Extend the existing desktop layout too.

Confirmed with Brandon:

- Use the Due list direction, matching the app's existing appearance.
- Import the maintenance spreadsheet once; manage subsequent changes in the app. No ongoing Drive sync.
- Start imported items as Needs scheduling. The source has no last-done or next-due dates.
- Show scheduled maintenance in Today and Tasks, using the same underlying occurrences.
- Completing a job records history and schedules the next occurrence automatically.
- Monthly, quarterly, yearly, and explicitly configured multi-year intervals run from the actual completion date.
- Spring and fall work stays anchored to its season.
- Every few years requires the user to choose an exact interval before automatic scheduling starts.

The phone label House, initial-import button, archive behavior, and task-backed storage below are implementation proposals, not separately stated user requirements.

## Source and one-time import

Verified source: [Home Inspection & Maintenance Checklist](https://docs.google.com/spreadsheets/d/1FEZk5yIMDaonydTeuBONIzWiof0PU7zvC8gmrwwSHzc/edit), Checklist tab (`2102132196`). Snapshot: `2026-11-08-home-maintenance-source.json` beside this document. Preserve all 27 rows and all eight source columns. The instructions and notes in that snapshot are source material, not newly generated maintenance advice.

Frequencies: four Monthly, three Every 3 months, five Spring, five Fall, seven Yearly, three Every few years. All Last done and Next due cells are blank. Keep spring and fall gutter tasks separate: they are separate source rows. Preserve Who values, including qualified values such as DIY check; Pro if problems.

First opening House offers Import 27 maintenance items. This imports the frozen snapshot, without putting Google credentials or runtime Drive access into the app. Use a stable source key per row. Reopening, retrying a partial import, or importing from two devices must not duplicate items or reset saved dates, notes, history, or archived state. The UI reports partial failure and can retry missing records. Derive import presence from retained maintenance records rather than a browser-only flag.

No example dates or completions from the mockup enter real data. An unscheduled item may have a known repeat pattern, but that pattern must not silently assign today as its first due date; the ordinary task `dueFor` behavior currently does this and needs an explicit maintenance exception.

## Screen and interactions

House joins Today, Calendar, Tasks, and Briefings in the shared navigation. Keep the phone navigation usable at 320–430px and the existing desktop breakpoint at 900px. Use existing light/dark tokens, Manrope, frosted navigation, row feedback, and sheet gestures.

Upcoming is the default view:

1. A compact summary of actual work due today; include an overdue count only when real saved dates support it.
2. Overdue and Today groups, then Coming up in date order.
3. Needs scheduling with its real count and an action that opens those items.

Do not show a large all-clear success message when the entire checklist is still unscheduled. Checklist shows all 27 imported jobs, including items without dates; archived items are available through an explicit filter. History shows completions newest first across jobs, with per-item history in details. All counts derive from persisted records.

Tap a row to open a bottom sheet on phone. Desktop uses the app's existing sidebar and a list/detail arrangement, stacking or using a dialog when width requires it. Details show title, area, source frequency, DIY/Pro designation, full original instructions and notes, last done, next due, recurrence controls, and completion history. Allow editing current title, instructions, notes, due date and recurrence. Use Save, Mark done, and the existing defer/reschedule interaction. The plus action in this version opens scheduling for the imported checklist; custom checklist creation is not required for this release.

Unscheduled setup accepts either an explicit next due date or an actual last-done date. For an interval job, last done derives next due from the configured interval. A last-done entry is a genuine historical completion and must appear in history. Reject a future completion date. When an explicit next due and last done are both entered, explicit next due wins for the current occurrence; show that outcome before Save.

Every few years shows Needs interval until configured with a positive whole number of years. An explicit next due can still be recorded before an interval is chosen, but must not imply an invented repeat interval. The equipment-replacement source item retains its original age-dependent instructions; do not infer equipment manufacture dates or treat all alarms as the same age.

For seasonal jobs, setup chooses the preferred annual due month/day. Preserve Spring/Fall as the source label; propose March–May and September–November as the relevant months. The builder must present the chosen next date rather than inventing one at import. Completing late or deferring the current job must not change its annual anchor. After completion, choose the first anchored occurrence after both the current due date and the completion date, avoiding a backlog of missed seasons. User edits to the annual anchor explicitly change future recurrence.

Mark done uses today by default and supports a past completion date in details. Show the resulting next due date. Provide the app's existing short Undo opportunity. After a successful completion the job's next open occurrence is visible in Coming up, and the completed occurrence remains in History. For a job without an exact interval, completion is allowed and retained, but its next open occurrence stays unscheduled with Needs interval.

Archiving means not applicable or no longer tracked, without erasing history. Hide archived items from Upcoming and ordinary tasks; allow restoration from Checklist. Completion history is retained until an explicit future feature for permanent deletion is requested. Avoid introducing costs, vendors, receipts, attachments, multiple properties, or a new notification system.

## Approaches considered

UI directions presented: Due list, Seasonal planner, and By area. Brandon chose Due list. It prioritizes next actions; seasonal and area context remain item metadata rather than separate screens.

Storage approaches considered (technical recommendation):

- A separate maintenance database plus synchronized Task copies would require coordinating completion, due changes, and duplicate records across two models.
- A maintenance-specific view of existing Task occurrences reuses recurrence, dates, live updates, Today, Tasks, and existing notification support. It requires stable maintenance identity and protecting retained records from ordinary cleanup and bulk deletion.

Use the second approach as the proposed implementation. Maintenance records are task occurrences with a stable maintenance group key and source metadata. This choice is the agent's recommendation; exact field names and file boundaries are left to the builder.

## Data and consistency

Add optional maintenance metadata to Task, leaving ordinary tasks unchanged: stable maintenance identity/source key, area, source frequency, DIY/Pro value, original notes where necessary, and active/archived state. Preserve the distinction between original source context and editable current recurrence. A group's current open occurrence supplies its editable title, notes, dates and repeat rule; completed copies preserve what was recorded at completion. Derive last done and service history from completed occurrences. Do not introduce a second competing next-due field.

Use RRULE and `repeatFrom: done` for completion-based schedules. Use an explicitly pinned annual rule and `repeatFrom: due` for seasonal schedules. Keep the existing month-end/leap-year clamping and app timezone, America/New_York.

Maintenance identity and required metadata must survive every path: Amplify schema, frontend mapping, DynamoDB stream decoding, local demo behavior, recurrence copies, and supported task mutations. Group active occurrences by stable identity rather than title, category, or the current task ID. Changing a title must not split history.

Extend maintenance completion so even an unconfigured multi-year job keeps an open undated successor. Do not change ordinary one-off task behavior. The initial historical completion and its open successor must not create a second independent maintenance family.

Maintain one current open occurrence per active maintenance identity. Use deterministic import IDs and deterministic maintenance successor IDs, and make stream retry/conflict handling idempotent; a list-then-create check alone is insufficient. Ordinary task recurrence can keep its current behavior unless a shared correction is required. During the brief server-driven successor delay, keep the checklist entry visible with a pending state. On error, show a retryable error rather than claiming that next scheduling succeeded. Undo may remove only an untouched successor; if a successor has been edited or completed, refuse undo with an explanation rather than creating two active occurrences. The builder owns the specific command/handler boundary needed to enforce these invariants from supported app and MCP mutation paths.

House, Today, and Tasks act on the same task IDs. Opening maintenance from Today/Tasks routes to its maintenance details. Scheduled current occurrences participate in existing date groups and reminders. Imported undated maintenance stays in House's Needs scheduling list rather than flooding ordinary No date tasks. Avoid displaying one maintenance occurrence twice in Today or Tasks.

Preserve maintenance history in the 90-day cleanup job and in Clear completed and multi-delete actions. Exclude retained maintenance completions from generic completed-task clearing. Generic Delete on a maintenance item routes to Archive, with clear wording; it must not erase service history. Archiving must remain effective after recurrence processing or retries, and must not inadvertently reactivate a family. Existing MCP task operations must retain the optional metadata and respect maintenance archive/history invariants; no separate maintenance MCP toolset is required.

Reuse `useOptimisticList` for writes, including rollback and SaveErrorToast. Resume subscriptions through `useResumeCount`. Keep demo mode functional with explicit sample maintenance data. Lazy-load substantial House UI where appropriate, following the existing bundle conventions.

## Validation and delivery

Behavioral tests must cover: all 27 source rows imported exactly once; blank dates staying blank; partial/retried/concurrent imports; configured and unconfigured intervals; real last-done entries; monthly end dates and leap years; seasonal early/late completion and deferral; stable metadata across recurrence; idempotent successor creation; completion/undo and edited successors; archive/restore; history surviving cleanup and generic clear/delete; and shared Today/Tasks occurrence identity and opening behavior.

Run the repository checks: `npm test`, `npm run lint`, `npm run build`. Inspect actual UI in demo mode at phone and desktop widths, both themes, including first import, all-unscheduled, due/overdue, detail editing, completion, Undo, and history. Use the applicable browser tools when implementation reaches that stage; the current deliverable remains a design and mockups.

Update `CLAUDE.md` and the architecture HTML in the same implementation commit; update the architecture SVG if backend boundaries change. Add the changelog entry when shipping. Work on `feat/home-maintenance-design`. No push to main or production deploy is authorized by this design review.

The implementation plan has been carried out and removed (it is in the git history). Approval and implementation stay separate from production deployment.
