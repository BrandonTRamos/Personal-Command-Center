# Home maintenance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Implement the approved Due list House tab and import all 27 maintenance items with persistent history.

**Architecture:** Maintenance jobs are existing Task occurrences linked by a stable `maintenanceId`. The initial occurrence is the retained family root and owns archive state; recurrence creates deterministic successors. Shared pure helpers and a storage adapter keep demo, frontend, and stream behavior consistent.

**Tech Stack:** Existing React, TypeScript, Amplify Gen 2, AppSync/DynamoDB, RRULE, Vitest, Vite. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-08-home-maintenance-design.md` (approved by “Implement”).

## Global Constraints

- Phone first; shared House navigation; desktop breakpoint 900px; support 320–430px phones and both existing themes.
- Import source snapshot once, preserve 27 rows and all instructions/notes, start dates blank, never sync Drive at runtime.
- Completion-based intervals; annual seasonal anchors; exact multi-year interval required for automatic scheduling.
- Keep maintenance completions permanently, and use the same occurrence IDs in House, Today and Tasks.
- Optimistic writes with rollback/error toast; resume subscriptions; keep demo mode usable.
- Work in `feat/home-maintenance-design`; user authorized implementation in place. No production deployment requested.

## Review Focus

- Two devices/retries import or finish the same item: deterministic IDs must prevent duplicates (Tasks 1–2).
- A late completion, month end, or deferred seasonal job: the next date must follow the approved recurrence rules (Task 1).
- Archive during a pending successor, or undo after editing it: no reactivation or duplicate active job (Task 2).
- Recording a historical last-done date with explicit next due: retain history and respect the explicit date (Tasks 1–2).
- All dates initially blank: House offers setup; Today/Tasks do not become a 27-item undated backlog (Tasks 1 and 3).

---

### Task 1: Maintenance domain, source, and data shape

**Files:** Create `src/lib/maintenance.ts`, `src/lib/maintenance.test.ts`, `src/data/maintenance.json`. Modify `src/data/types.ts`, `src/lib/tasks.ts`, `amplify/data/resource.ts`.

**Interfaces:**
- `maintenanceSeed(): Task[]`: deterministic initial rows, blank dates, original source content.
- `maintenanceGroups(tasks: Task[]): MaintenanceGroup[]`: root, current occurrence, history, archived/pending state.
- `regularTasks(tasks: Task[]): Task[]`: ordinary tasks plus active scheduled maintenance occurrences.
- `maintenanceSchedule(task, input, today)`: validates dates/intervals/anchor and returns due/repeat/repeatFrom.
- `maintenanceSuccessor(task, completionDate)`: deterministic open successor, including an undated successor for unknown intervals.
- Optional Task fields: maintenanceId, maintenanceArea, maintenanceWho, maintenanceFrequency, maintenanceArchived, maintenanceError; root ID equals maintenanceId.

- [x] Write behavior tests for 27 unique source rows; duplicate-title seasonal gutters remain separate; empty dates; incomplete import; group identity; archive visibility; interval and seasonal schedules; exact multi-year interval validation; future last-done rejection; explicit due precedence; clamping; metadata carryover; deterministic successors.
- [x] Run `npx vitest run src/lib/maintenance.test.ts`; confirm RED because helpers do not exist.
- [x] Implement helpers and optional schema/types. Preserve existing task recurrence behavior while carrying maintenance metadata through occurrence copies.
- [x] Run `npx vitest run src/lib/maintenance.test.ts src/lib/tasks.test.ts src/lib/repeat.test.ts`; expect all pass.
- [x] Commit domain and tests.

### Task 2: Persistence, recurrence, and retention

**Files:** Create `src/lib/maintenanceStore.ts`, `src/lib/maintenanceStore.test.ts`, `amplify/functions/cleanup/tasks.ts`, its tests. Modify `src/lib/useTasks.ts`, task-repeat `decide.ts`, `handler.ts` and tests, cleanup handler; filter archived maintenance from MCP/notification reads as applicable.

**Interfaces:**
- Storage adapter `MaintenanceStore` supplies async `get`, `list`, `create`, `update`, `remove` for Task records, throwing on provider failure.
- Commands import missing source records, save current metadata/schedule plus optional historical entry, complete/reopen with successor guard, ensure deterministic successor, archive/restore a root and current occurrence.
- Extend `TaskApi` with Promise-returning maintenance import/save/archive/retry operations; allow optional completion date in toggle. All app writes use the existing optimistic adapter.
- Backend reconciliation uses the same deterministic IDs and current root state; parent/child bookkeeping is retry-safe. Stream path preserves ordinary repeats.

- [x] Write adapter-level tests with an in-memory store: concurrent import/create conflict adoption; partial import retry without reset; concurrent completion/retry; missing interval open successor; explicit historical completion; failed writes; archive/restore including pending successors; edited-successor undo refusal; metadata stream decoding; retention excludes maintenance.
- [x] Run focused tests, confirm RED for missing behavior.
- [x] Implement adapter commands, wire demo/live TaskApi and schema mapping, reconcile stream changes, protect generic deletion/clearing and cleanup. Use retained root archive state as authority, with occurrence archive projection for backend readers.
- [x] Run `npx vitest run src/lib/maintenance.test.ts src/lib/maintenanceStore.test.ts amplify/functions/task-repeat amplify/functions/cleanup`; expect all pass.
- [x] Commit persistence and retention changes.

### Task 3: House UI and shared navigation/actions

**Files:** Create `src/screens/House.tsx`, `src/components/MaintenanceSheet.tsx`, `src/components/MaintenanceDetails.tsx`, `src/house.css`. Modify shared tabs/icons, `src/App.tsx`, `src/desktop/DesktopApp.tsx`, and completed-list controls where needed.

**Interfaces:** House consumes `TaskApi`, date, and optional desktop flag. MaintenanceSheet consumes current task/family, TaskApi and onClose; shares details with desktop panel. Existing Today/Tasks receive `regularTasks(allTasks)`; maintenance item opening routes to MaintenanceSheet.

- [x] Extend pure selection tests for date groups, due counts, all-unscheduled setup, history ordering, archived checklist, shared occurrence identity and protected generic clear/delete selections. Watch missing behavior fail before implementing it.
- [x] Implement Upcoming/Checklist/History; first import and partial retry; needs scheduling list; full source instructions; editable title/instructions/notes/date/interval/season anchor; last-done recording; complete with past date; Undo; archive/restore; pending/retry/error states.
- [x] Match the approved Due list mockup and existing app tokens, gestures and accessibility. Lazy-load House and maintenance sheets. Integrate fifth tab on phone/desktop and task opening/filtering.
- [x] Run `npm test`, `npm run lint`, `npm run build`; expect all pass.
- [x] Inspect demo behavior in a browser at 320/390px and desktop in both themes. Verify imports, schedule, history, complete/undo, shared Today/Tasks rows and navigation. Capture review screenshots as useful; no mockup-only success claims.
- [x] Commit UI integration.

### Task 4: Documentation and final branch validation

**Files:** Update `CLAUDE.md`, `README.md`, `docs/architecture.html`, architecture SVG if backend boundaries change; update design status and plan progress.

**Interfaces:** Documents describe shipped branch behavior and data retention, not the earlier throwaway mockup.

- [x] Update feature/model/stream/retention documentation and architecture paths.
- [x] Run all three repository checks and browser verification; record exact results.
- [x] Request one fresh whole-branch review against spec/plan; fix substantive findings with reproducing tests and rerun affected checks.
- [x] Commit fixes/docs; finish with clean branch and concise implementation/check status. Leave deployment for an explicit request.

### Final validation

- `npm test`: 369 tests passed across 37 files. `npm run lint` and `npm run build` passed; existing bundle-size warning remains.
- Backend handler TypeScript check passed against generated Amplify environment declarations.
- Demo browser checks passed at 320, 390, 1000 and 1440px in both themes: 27-row import, scheduling, shared Today/Tasks details, completion/Undo, historical last-done protection, history, archive/restore. No browser page errors. Architecture feature selection highlights its six components.
- Independent review found four substantive issues. Each reproduced RED, then passed GREEN: historical snapshots cannot reopen or repeat; Undo reconciles a concurrent re-completion without losing its successor; stale archive projections recheck root authority; stale saves reject instead of mutating completed history or creating an extra historical snapshot. No minor findings deferred.
- Execution decisions: native implementation with one final independent review; dev-only `VITE_DEMO=1` for isolated browser checks; AWS deployment and live AppSync behavior remain unverified because deployment was not requested. Keep the requested feature branch locally.

## Execution note

User explicitly instructed “Implement” after design review. Execute natively now; do not introduce another plan-approval pause. One final independent reviewer is required by the execution skill.
