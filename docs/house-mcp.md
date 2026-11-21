# House maintenance for agents

The MCP connector exposes `get_house`, `add_house`, `update_house`, `house_action` and `postpone_house`, and for the Home profile `get_home_profile` and `save_home_fact`. Each is a separate agent-key permission. Existing scoped keys do not gain new permissions automatically: create a replacement under Settings > Agent keys with the permissions needed, configure the connector with that key, verify it, then revoke the old key. New keys include the House permissions by default.

- `get_house` returns maintenance families, their current occurrence, retained history, archive state and any pending recurrence. Each job carries a `status` from its current occurrence's due date and today in the user's timezone:
  - `overdue`: due before today; `daysOverdue` says by how many days.
  - `due_today`: `daysUntilDue` is 0.
  - `due_soon`: due 1 to 14 days ahead (always 14, whatever `within_days` is).
  - `later`: due more than 14 days ahead.
  - `needs_scheduling`: no due date yet. This is not overdue: ask Brandon for a date rather than reminding him to do the job.
  - `null` with `pending: true`: the job was completed and its next occurrence is waiting on a `retry`.

  An occurrence may carry `usualVendorId`, the id of the Vendor the job usually uses (Brandon picks it in the app). It carries on to the next occurrence and is cleared when that Vendor is removed; `update_house` leaves it unchanged.

  `daysUntilDue` is set for dated jobs not overdue, `daysOverdue` for overdue ones; the other is `null`. The status goes by the due date alone. `update_house` and `house_action` return the job with the same fields.
- `get_house` with `within_days` (a whole number from 0 to 365) returns only jobs that need attention: not archived, and overdue, due today, due within that many days, in `needs_scheduling`, or pending a retry. `within_days: 14` suits a weekly check. Without it every job is returned, archived ones included. Any other argument, or a value outside 0 to 365, is refused. Keys that already have `get_house` can use it; no new key is needed.
- `add_house` creates a job with a title, area, who performs it and one of the app's frequency labels. Optional instructions, notes, due date, interval, seasonal anchor and last-done date follow the app's scheduling rules. Read first to avoid duplicates; if a create response is lost, read again before retrying. If recording last-done fails after creation, the error includes the new job ID.
- `update_house` changes supplied title, instructions, notes, due date, interval, seasonal anchor, initial last-done date or `who` (exactly `DIY` or `Pro`; anything else, including null, is refused). Service history is retained; last-done is only available when there is no history. A `who` change applies to the current occurrence and every one after it; completed occurrences keep the label they had. Two imported jobs carry a mixed label ("DIY or Pro", "DIY check; Pro if problems") until someone picks DIY or Pro, and count as neither. It works with any key that already has `update_house`. Area and frequency are set at creation and can't be changed. Archived jobs must be restored before any edit.
- `house_action` completes a job using its **current occurrence ID**, undoes a completion using its **completed occurrence ID**, archives or restores a family, or retries a pending successor. Completion accepts a past or current date, defaults to today and schedules a successor. Undo is refused if the successor has been changed. Archive retains history; restore resumes tracking.
- `postpone_house` moves a job's current occurrence to a later due date without recording it as done. Give `id` (the job ID or its current occurrence ID) and exactly one of `days` (whole number 1 to 365, counted from the current due date) or `date` (`YYYY-MM-DD`, after the current due date). The anchor and repeat rule are unchanged, so the occurrence after it is scheduled as before. A job with no due date is refused (set one with `update_house` `due`), and so is an archived job (restore it with `house_action` first). Returns `{ job, booking_cleared }`; `booking_cleared` says whether a booking was cleared. Keys made before this tool existed don't have its permission.

## Home profile

Facts about the house that jobs depend on (furnace filter size, water heater model and install year, whether there's a fireplace), each filed under an area. They show in the app under House > Home and in a job's details for its area. Read the profile before guessing any equipment detail, and save a fact whenever the user states one.

- `get_home_profile` takes no arguments and returns `{ areas: [{ area, facts: [{ id, label, value, area, addedBy }] }] }`: areas and labels alphabetical, `addedBy` the agent that added the fact or `"user"`.
- `save_home_fact` does one of three things:
  - add: no `id`; `label` (max 200 characters), `value` (max 1000) and `area` (max 200) all required. The fact is tagged with the agent's name, which the app shows as "Added by …".
  - edit: `id` plus any of `label`, `value`, `area`. Only the given fields change; who added it stays. A field can't be cleared.
  - remove: `id` and `remove: true`, nothing else. Returns `{ removed: { id, label, area } }`.
  Add and edit return `{ fact }`. Values are trimmed; an area that differs from a job's area or another fact's area only by case takes that spelling (a new area is fine, but use a job area from `get_house` when one fits). A second fact with the same label and area (ignoring case) is refused with the existing fact's id, e.g. `Heating & cooling already has “Furnace filter size” (id …). Use save_home_fact with id … to change it.` Unknown arguments, an unknown `id` and missing or over-long fields are refused with a message saying which.
- Keys made before these tools existed don't have their permissions.

Dates are `YYYY-MM-DD`. Intervals are months for Monthly and Every 3 months, years for yearly and multi-year jobs. Spring and Fall use an anchor date in the relevant season. When none is given, a Spring job gets April 1 and a Fall job October 1, and a seasonal job with no due date (new, or saved with `due` set to null) comes due on the next anchor date on or after today, so the default never makes a job overdue. A due date or anchor you supply is always kept. Other jobs with no dates stay in Needs scheduling (`due: null`), and Every few years jobs still need an `interval`. All writes use the same conditional maintenance operations as the app; some actions require multiple writes, so read the job after an error to check what was saved.
