import { defineFunction } from '@aws-amplify/backend'

/**
 * The AWS page (read-only): EC2 instances and the account's costs. Runs on three triggers: the app's `checkAws`
 * mutation (a live EC2 check every 30 s while the page is open; Refresh also fetches costs), EC2 state changes from
 * EventBridge (backend.ts), and this daily schedule at 6 AM New York time (costs, plus an EC2 sweep). Grouped with
 * `data` because the schema grants it access to the Ec2Instance and AwsCost models.
 */
export const awsMonitor = defineFunction({
  name: 'aws-monitor',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 60,
  memoryMB: 256,
  // Once a day: two Cost Explorer requests ($0.01 each), plus two for each Refresh that fetches costs.
  schedule: { cron: '0 6 * * ?', timezone: 'America/New_York' },
  resourceGroupName: 'data',
})
