# Future improvements

Ideas we've discussed but not built yet, roughly by value. Pick from here when planning the next round.

## Reliability and safety
- **GitHub connection expiry.** Amplify builds use a personal access token that expires about 90 days after Oct 20, 2026. After that, pushes stop deploying with no warning. Either migrate the app to the Amplify GitHub App (console banner) or create a new token and run `aws amplify update-app --app-id d2bie18ezxg8tg --access-token ...`. A reminder (calendar entry or brief item) a week before would help.
- **Two-factor sign-in.** Turn on TOTP (authenticator app) MFA for the Cognito user pool. The app holds calendar details and agent-written notes.
- **Backups.** Enable point-in-time recovery on the Task (and Summary) tables, so a mistaken "Delete all completed" or a misbehaving agent can be rolled back.
- **Real tests.** Move the scratch checks used during development into the repo (Vitest): MCP protocol (`server.ts`), calendar sync (`google.ts`), notification planning (`notify/plan.ts`), event mapping (`src/lib/events.ts`) and task grouping (`src/lib/tasks.ts`).

## App
- **Brief history.** A "Yesterday's brief" or past-days view. Items are stored for 90 days but never shown after their day.
- **Hide an event.** Hide a calendar event in Command Center only, without declining it in Google (removing an invite in Google tells the organizer you declined).
- **Google Tasks on the calendar.** Show Google Tasks as all-day calendar items via the Google Tasks API (read-only). Needs the Tasks API enabled and a new refresh token with the `tasks.readonly` scope. The API only gives due dates, not times. Open question: show them under an existing calendar colour or as their own "Tasks" calendar.
- **Recurring tasks.** For example "Pay water bill" monthly.
- **Month view and search.** A month view for the desktop calendar, and search across tasks.
- **Weather.** A short forecast line in the brief header.
- **Creating events.** Add events from the app (the old inert "New event" button was removed). Needs write access to Google Calendar.
- **Brief action buttons.** Act on a brief item directly (still read-only apart from checking it off).
- **Notification settings.** Choose the brief time and reminder lead time in the app instead of in `amplify/functions/notify/resource.ts`, and turn each kind on or off separately.

## Agents (MCP)
- **More tools.** `complete_task`, `list_tasks`, and calendar events in `get_today`, so agents can plan around the schedule instead of only adding to it.
- **Duplicate guard.** Have `add_summary` refuse text matching an item the user already checked off that day, even if the agent skipped `get_today`.
- **Key management.** List and revoke agent keys from the app instead of with the AWS CLI.
