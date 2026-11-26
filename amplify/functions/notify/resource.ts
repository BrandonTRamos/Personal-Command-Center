import { defineFunction, secret } from '@aws-amplify/backend'

/**
 * Push notifications: the morning brief, event reminders, task reminders and follow-ups, new briefings, agents' order
 * updates, House bookings, research, and failed Amplify builds. Runs every 5 minutes. What to send and when is set in
 * the app (Settings > Notifications), stored in the NotificationSettings model.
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
    // Opened when a notification is tapped; also identifies the sender to push services.
    APP_URL: 'https://main.d2bie18ezxg8tg.amplifyapp.com',
  },
})
