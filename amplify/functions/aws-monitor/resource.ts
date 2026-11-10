import { defineFunction } from '@aws-amplify/backend'

/**
 * The AWS page (read-only): EC2 instances and the account's costs. Runs on three triggers: the app's `checkAws`
 * mutation (a live EC2 check every 30 s while the page is open; Refresh also fetches costs), EC2 state changes from
 * EventBridge (backend.ts), and this 6-hour schedule (costs, plus an EC2 sweep). Grouped with `data` because the schema
 * grants it access to the Ec2Instance and AwsCost models.
 */
export const awsMonitor = defineFunction({
  name: 'aws-monitor',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 60,
  memoryMB: 256,
  schedule: 'every 6h',
  resourceGroupName: 'data',
})
