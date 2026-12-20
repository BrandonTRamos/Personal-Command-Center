import { defineBackend } from '@aws-amplify/backend'
import { RemovalPolicy, Stack, Tags } from 'aws-cdk-lib'
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb'
import { Effect, Policy, PolicyStatement } from 'aws-cdk-lib/aws-iam'
import { Rule } from 'aws-cdk-lib/aws-events'
import { LambdaFunction } from 'aws-cdk-lib/aws-events-targets'
import {
  EventSourceMapping,
  FilterCriteria,
  FilterRule,
  FunctionUrlAuthType,
  StartingPosition,
} from 'aws-cdk-lib/aws-lambda'
import { auth } from './auth/resource'
import { data } from './data/resource'
import { agentKeys as agentKeysFn } from './functions/agent-keys/resource'
import { awsMonitor } from './functions/aws-monitor/resource'
import { CONTROL_TAG } from './functions/aws-monitor/ec2'
import { DEPLOY_CHANGE } from './functions/aws-monitor/amplify'
import { calendarSync } from './functions/calendar-sync/resource'
import { decision } from './functions/decision/resource'
import { cleanup } from './functions/cleanup/resource'
import { mcp } from './functions/mcp/resource'
import { notify } from './functions/notify/resource'
import { taskRepeat } from './functions/task-repeat/resource'
import { raiseNodeVersion } from './runtime/runtime'

const backend = defineBackend({
  auth,
  data,
  mcp,
  calendarSync,
  notify,
  cleanup,
  decision,
  agentKeysFn,
  taskRepeat,
  awsMonitor,
})

// Functions' Node version: see amplify/runtime/runtime.ts.
raiseNodeVersion(backend.stack)

// One tag on everything the backend creates, for Billing > Cost allocation tags and Cost Explorer. The Amplify Hosting
// app isn't created here; it carries the same tag, set by hand (docs/reference/deploy.md, Cost tracking).
Tags.of(backend.stack).add('project', 'command-center')

// Single user: only an admin can create accounts (no public sign-up).
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
}

// Sign-in tokens last a day, the most Cognito allows, instead of the default hour, so opening the app more than an
// hour after the last time doesn't wait on a token refresh before fresh data loads. The trade-off (a copied token
// works for up to a day) is in docs/security.md. The refresh token keeps its default 30 days.
const userPoolClient = backend.auth.resources.cfnResources.cfnUserPoolClient
userPoolClient.accessTokenValidity = 24
userPoolClient.idTokenValidity = 24
userPoolClient.tokenValidityUnits = { accessToken: 'hours', idToken: 'hours' }

// The signed-in resolver checks uncertain responses and makes conditional writes on the Decision table.
const decisions = backend.data.resources.tables['Decision']
decisions.grant(backend.decision.resources.lambda, 'dynamodb:UpdateItem', 'dynamodb:GetItem')
backend.decision.addEnvironment('DECISION_TABLE', decisions.tableName)

// MCP endpoint for external agents. Each agent gets its own API key; only the SHA-256 hash is stored.
// Keys are made in Settings > Agent keys (or with scripts/new-agent-key.sh). The table is deliberately outside the data schema so
// signed-in app users can't read it.
const keysStack = backend.createStack('agent-keys')
const agentKeys = new Table(keysStack, 'AgentKeys', {
  partitionKey: { name: 'keyHash', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
})

const mcpLambda = backend.mcp.resources.lambda
// Consistent key reads, atomic quota/migration and last-use updates. MCP cannot mint, delete or list keys.
agentKeys.grant(mcpLambda, 'dynamodb:GetItem', 'dynamodb:UpdateItem')
backend.mcp.addEnvironment('AGENT_KEYS_TABLE', agentKeys.tableName)

// Makes, lists, revokes and deletes revoked keys for Settings > Agent keys (signed-in user only, through the data API).
// DeleteItem is conditional on revokedAt in the handler, so only revoked keys are removed.
agentKeys.grant(
  backend.agentKeysFn.resources.lambda,
  'dynamodb:Scan',
  'dynamodb:PutItem',
  'dynamodb:UpdateItem',
  'dynamodb:DeleteItem',
)
backend.agentKeysFn.addEnvironment('AGENT_KEYS_TABLE', agentKeys.tableName)

// Public URL; requests are authenticated by the bearer key inside the function.
const mcpUrl = mcpLambda.addFunctionUrl({ authType: FunctionUrlAuthType.NONE })
// Because the URL is public, cap how many requests run at once: plenty for a few agents, and a ceiling on cost if
// something floods it. Requests over the cap get 429 Too Many Requests.
backend.mcp.resources.cfnResources.cfnFunction.reservedConcurrentExecutions = 5

// One calendar sync at a time: the 10-minute timer and the Sync now button can fire together, and two runs writing
// the same events would clash. Both are asynchronous invokes, so a run that has to wait is retried by Lambda.
backend.calendarSync.resources.cfnResources.cfnFunction.reservedConcurrentExecutions = 1

backend.addOutput({ custom: { mcpUrl: mcpUrl.url, agentKeysTable: agentKeys.tableName } })

// Repeating tasks: every change to a Task row reaches the task-repeat function through the table's stream, which
// creates the next occurrence when one is completed (whichever app version or agent completed it).
const taskTable = backend.data.resources.tables['Task']
const streamAccess = new Policy(Stack.of(taskTable), 'TaskRepeatStreamAccess', {
  statements: [
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['dynamodb:DescribeStream', 'dynamodb:GetRecords', 'dynamodb:GetShardIterator', 'dynamodb:ListStreams'],
      resources: [taskTable.tableStreamArn!],
    }),
  ],
})
backend.taskRepeat.resources.lambda.role?.attachInlinePolicy(streamAccess)
const taskStream = new EventSourceMapping(Stack.of(taskTable), 'TaskRepeatStream', {
  target: backend.taskRepeat.resources.lambda,
  eventSourceArn: taskTable.tableStreamArn,
  startingPosition: StartingPosition.LATEST,
  // Only edits can complete or uncheck a task.
  filters: [FilterCriteria.filter({ eventName: FilterRule.isEqual('MODIFY') })],
  retryAttempts: 3,
})
taskStream.node.addDependency(streamAccess)

// The AWS page: EC2 instances and Amplify apps in every region, and the account's costs. Describe, list and Cost
// Explorer reads, plus start, stop and reboot of instances tagged command-center:control = true (below). Cost Explorer
// requests cost $0.01 each (costs.ts limits how often); the EC2 and Amplify reads are free.
const awsMonitorLambda = backend.awsMonitor.resources.lambda
awsMonitorLambda.addToRolePolicy(
  new PolicyStatement({
    effect: Effect.ALLOW,
    actions: [
      'ec2:DescribeRegions',
      'ec2:DescribeInstances',
      'ec2:DescribeInstanceStatus',
      'ce:GetCostAndUsage',
      'ce:GetCostForecast',
      // Amplify apps: read-only (no starting, stopping or deleting deploys).
      'amplify:ListApps',
      'amplify:GetApp',
      'amplify:ListBranches',
      'amplify:ListJobs',
    ],
    resources: ['*'],
  }),
)
// Start, stop and reboot, only for instances carrying the control tag (any region). Nothing else can be changed:
// no terminate, no tag edits, so an instance can't be made controllable from here.
awsMonitorLambda.addToRolePolicy(
  new PolicyStatement({
    effect: Effect.ALLOW,
    actions: ['ec2:StartInstances', 'ec2:StopInstances', 'ec2:RebootInstances'],
    resources: [`arn:aws:ec2:*:${Stack.of(awsMonitorLambda).account}:instance/*`],
    conditions: { StringEqualsIgnoreCase: { [`aws:ResourceTag/${CONTROL_TAG}`]: 'true' } },
  }),
)
// EC2 state changes (started, stopped, …) reach the function as they happen, so the page updates at once. EventBridge
// rules are per region: this one sees instances in the backend's region (us-east-1); the page's live check covers the
// rest. AWS service events on the default bus are free.
void new Rule(Stack.of(awsMonitorLambda), 'Ec2StateChange', {
  description: 'EC2 instance state changes to the AWS page (aws-monitor)',
  eventPattern: { source: ['aws.ec2'], detailType: ['EC2 Instance State-change Notification'] },
  targets: [new LambdaFunction(awsMonitorLambda, { retryAttempts: 2 })],
})
// Amplify deploys starting, succeeding or failing, the same way (us-east-1 apps only; the live check covers the rest).
void new Rule(Stack.of(awsMonitorLambda), 'AmplifyDeployChange', {
  description: 'Amplify deploy status changes to the AWS page (aws-monitor)',
  eventPattern: { source: ['aws.amplify'], detailType: [DEPLOY_CHANGE] },
  targets: [new LambdaFunction(awsMonitorLambda, { retryAttempts: 2 })],
})
