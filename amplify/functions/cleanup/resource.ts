import { defineFunction } from '@aws-amplify/backend'

/**
 * Daily tidy-up so tables don't grow forever: old brief items, briefings, notification records and completed
 * occurrences of repeating tasks. Also makes any next occurrence of a repeating task that task-repeat failed to make
 * (task-repeat/repair.ts), and gives seasonal House Jobs with no Anchor and no due date their default one
 * (fillDefaultAnchors in src/lib/maintenanceStore.ts).
 * (Past calendar events need no cleanup: the calendar sync already drops anything older than two weeks.)
 */
export const cleanup = defineFunction({
  name: 'cleanup',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 120,
  schedule: 'every day',
  resourceGroupName: 'data',
  environment: {
    APP_TIMEZONE: 'America/New_York',
    KEEP_BRIEF_DAYS: '90',
    KEEP_NOTIFICATION_LOG_DAYS: '14',
    KEEP_BRIEFING_DAYS: '3',
    KEEP_DONE_REPEATS_DAYS: '90',
  },
})
