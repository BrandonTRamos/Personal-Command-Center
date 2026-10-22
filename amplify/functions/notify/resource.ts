import { defineFunction, secret } from '@aws-amplify/backend'

/**
 * Push notifications: the morning brief and a reminder 15 minutes before each event. Runs every 5 minutes.
 * Setup: docs/push-notifications.txt.
 */
export const notify = defineFunction({
  name: 'notify',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 60,
  memoryMB: 256,
  schedule: 'every 5m',
  resourceGroupName: 'data',
  environment: {
    VAPID_PRIVATE_KEY: secret('VAPID_PRIVATE_KEY'),
    APP_TIMEZONE: 'America/New_York',
    // Local time of the morning brief notification.
    BRIEF_TIME: '07:30',
    // Opened when a notification is tapped; also identifies the sender to push services.
    APP_URL: 'https://main.d2bie18ezxg8tg.amplifyapp.com',
  },
})
