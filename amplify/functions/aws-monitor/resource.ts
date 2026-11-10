import { defineFunction } from '@aws-amplify/backend'

/**
 * The AWS page: EC2 instances (start, stop and reboot for tagged ones), Amplify apps and their deploys (read-only), and
 * the account's costs. Runs on five triggers: the app's `checkAws` mutation (a live EC2 and Amplify check every 30 s
 * while the page is open, every 5 s while an instance is changing; Refresh also fetches costs), the app's `controlEc2`
 * mutation (start, stop, reboot), EC2 state changes and Amplify deploy status changes from EventBridge (backend.ts),
 * and this daily schedule at 6 AM New York time (costs, plus EC2 and Amplify sweeps). Grouped with `data` because the
 * schema grants it access to the Ec2Instance, AmplifyApp and AwsCost models.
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
