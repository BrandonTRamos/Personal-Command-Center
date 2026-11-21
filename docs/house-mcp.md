# House maintenance for agents

The MCP connector exposes `get_house`, `add_house`, `update_house` and `house_action`. Each is a separate agent-key permission. Existing scoped keys do not gain new permissions automatically: create a replacement under Settings > Agent keys with the permissions needed, configure the connector with that key, verify it, then revoke the old key. New keys include the House permissions by default.

- `get_house` returns maintenance families, their current occurrence, retained history, archive state and any pending recurrence. Each job carries a `status` from its current occurrence's due date and today in the user's timezone:
  - `overdue`: due before today; `daysOverdue` says by how many days.
  - `due_today`: `daysUntilDue` is 0.
  - `due_soon`: due 1 to 14 days ahead (always 14, whatever `within_days` is).
  - `later`: due more than 14 days ahead.
  - `needs_scheduling`: no due date yet. This is not overdue: ask Brandon for a date rather than reminding him to do the job.
  - `null` with `pending: true`: the job was completed and its next occurrence is waiting on a `retry`.

  `daysUntilDue` is set for dated jobs not overdue, `daysOverdue` for overdue ones; the other is `null`. The status goes by the due date alone. `update_house` and `house_action` return the job with the same fields.
- `get_house` with `within_days` (a whole number from 0 to 365) returns only jobs that need attention: not archived, and overdue, due today, due within that many days, in `needs_scheduling`, or pending a retry. `within_days: 14` suits a weekly check. Without it every job is returned, archived ones included. Any other argument, or a value outside 0 to 365, is refused. Keys that already have `get_house` can use it; no new key is needed.
- `add_house` creates a job with a title, area, who performs it and one of the app's frequency labels. Optional instructions, notes, due date, interval, seasonal anchor and last-done date follow the app's scheduling rules. Read first to avoid duplicates; if a create response is lost, read again before retrying. If recording last-done fails after creation, the error includes the new job ID.
- `update_house` changes supplied title, instructions, notes, due date, interval, seasonal anchor, initial last-done date or `who` (exactly `DIY` or `Pro`; anything else, including null, is refused). Service history is retained; last-done is only available when there is no history. A `who` change applies to the current occurrence and every one after it; completed occurrences keep the label they had. Two imported jobs carry a mixed label ("DIY or Pro", "DIY check; Pro if problems") until someone picks DIY or Pro, and count as neither. It works with any key that already has `update_house`. Area and frequency are set at creation and can't be changed. Archived jobs must be restored before any edit.
- `house_action` completes a job using its **current occurrence ID**, undoes a completion using its **completed occurrence ID**, archives or restores a family, or retries a pending successor. Completion accepts a past or current date, defaults to today and schedules a successor. Undo is refused if the successor has been changed. Archive retains history; restore resumes tracking.

Dates are `YYYY-MM-DD`. Intervals are months for Monthly and Every 3 months, years for yearly and multi-year jobs. Spring and Fall use an anchor date in the relevant season. All writes use the same conditional maintenance operations as the app; some actions require multiple writes, so read the job after an error to check what was saved.
