import { defineBackend } from '@aws-amplify/backend'
import { RemovalPolicy } from 'aws-cdk-lib'
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb'
import { FunctionUrlAuthType } from 'aws-cdk-lib/aws-lambda'
import { auth } from './auth/resource'
import { data } from './data/resource'
import { agentKeys as agentKeysFn } from './functions/agent-keys/resource'
import { calendarSync } from './functions/calendar-sync/resource'
import { cleanup } from './functions/cleanup/resource'
import { mcp } from './functions/mcp/resource'
import { notify } from './functions/notify/resource'

const backend = defineBackend({ auth, data, mcp, calendarSync, notify, cleanup, agentKeysFn })

// Single user: only an admin can create accounts (no public sign-up).
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
}

// MCP endpoint for external agents. Each agent gets its own API key; only the SHA-256 hash is stored.
// Keys are minted with scripts/new-agent-key.sh. The table is deliberately outside the data schema so
// signed-in app users can't read it.
const keysStack = backend.createStack('agent-keys')
const agentKeys = new Table(keysStack, 'AgentKeys', {
  partitionKey: { name: 'keyHash', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
})

const mcpLambda = backend.mcp.resources.lambda
// Read to check keys; write to record when each was last used.
agentKeys.grantReadWriteData(mcpLambda)
backend.mcp.addEnvironment('AGENT_KEYS_TABLE', agentKeys.tableName)

// Lists and revokes keys for Settings > Agent keys (signed-in user only, through the data API).
agentKeys.grantReadWriteData(backend.agentKeysFn.resources.lambda)
backend.agentKeysFn.addEnvironment('AGENT_KEYS_TABLE', agentKeys.tableName)

// Public URL; requests are authenticated by the bearer key inside the function.
const mcpUrl = mcpLambda.addFunctionUrl({ authType: FunctionUrlAuthType.NONE })
// Because the URL is public, cap how many requests run at once: plenty for a few agents, and a ceiling on cost if
// something floods it. Requests over the cap get 429 Too Many Requests.
backend.mcp.resources.cfnResources.cfnFunction.reservedConcurrentExecutions = 5

backend.addOutput({ custom: { mcpUrl: mcpUrl.url, agentKeysTable: agentKeys.tableName } })
