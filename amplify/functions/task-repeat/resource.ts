import { defineFunction } from '@aws-amplify/backend'

/**
 * Creates the next occurrence when a repeating task is completed, and takes it back if the task is unchecked.
 * Triggered by the Task table's stream (backend.ts), so it works whichever device, app version or agent ticks the box.
 * Grouped with `data` because the data schema grants it access to Task.
 */
export const taskRepeat = defineFunction({
  name: 'task-repeat',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 30,
  resourceGroupName: 'data',
  environment: {
    // "Today" for a completion that didn't record its date.
    APP_TIMEZONE: 'America/New_York',
  },
})
