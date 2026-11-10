import { defineFunction, secret } from '@aws-amplify/backend'

/**
 * Copies Google Calendar events, and the work Outlook calendar's published feed, into the Event model every 10 minutes
 * (read-only). Setup: docs/connect-google-calendar.txt and docs/connect-outlook-calendar.txt. Grouped with `data` because the schema grants it access to the models.
 */
export const calendarSync = defineFunction({
  name: 'calendar-sync',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 120,
  memoryMB: 256,
  schedule: 'every 10m',
  resourceGroupName: 'data',
  environment: {
    // Used to date the brief item posted when syncing keeps failing.
    APP_TIMEZONE: 'America/New_York',
    GOOGLE_CLIENT_ID: secret('GOOGLE_CLIENT_ID'),
    GOOGLE_CLIENT_SECRET: secret('GOOGLE_CLIENT_SECRET'),
    GOOGLE_REFRESH_TOKEN: secret('GOOGLE_REFRESH_TOKEN'),
    // The work Outlook calendar's published .ics link; its events show as Work. Optional: unset = no Outlook events.
    OUTLOOK_ICS_URL: secret('OUTLOOK_ICS_URL'),
    // Which calendars to sync and what the app calls them (by calendar id, or name). When set, only these are synced.
    // Many calendars can share a name. Empty = every calendar you can edit, named automatically. Either way, every
    // subscribed holiday calendar syncs as Holidays and birthdays (contacts' birthdays) as Birthdays.
    CALENDAR_MAP: JSON.stringify({
      'brandontramos@gmail.com': 'Personal',
      // "Shared Calendar". The id keeps working if the calendar is renamed.
      'e2f09fa02d8ddd4964099c6bed4f5e50b8e18969446cb8ed3b1060e58d411d65@group.calendar.google.com': 'Family',
    }),
  },
})
