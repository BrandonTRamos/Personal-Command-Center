import {
  ConditionalCheckFailedException,
  DeleteItemCommand,
  DynamoDBClient,
  PutItemCommand,
  ScanCommand,
  UpdateItemCommand,
  type AttributeValue,
} from '@aws-sdk/client-dynamodb'
import { agentName, KeyError, newKey, policyFromItem } from './keys'
import { DEFAULT_SCOPES, newKeyPolicy, ScopeError, type ToolScope } from './policy'

// Keys are made here (Settings > Agent keys > New key) or with scripts/new-agent-key.sh.
// Items include explicit scopes and expiry; legacy keys are migrated on first authenticated use.
const dynamo = new DynamoDBClient({})
const TABLE = process.env.AGENT_KEYS_TABLE

type AgentKey = {
  id: string; agent: string; createdAt: string | null; lastUsedAt: string | null; revokedAt: string | null
  scopes: ToolScope[]; expiresAt: string | null; rotationNeeded: boolean
}

// Amplify's function resolver sends the operation name as a top-level `fieldName` (no `info`, despite the
// AppSyncResolverHandler type in Schema[...]['functionHandler']).
type ResolverEvent = { fieldName?: string; info?: { fieldName?: string }; arguments: { id?: string; agent?: string; scopes?: unknown } }

const toKey = (item: Record<string, AttributeValue>): AgentKey => {
  // Expired keys still show their configured permissions; the MCP authentication check uses the current time.
  const policy = policyFromItem(item, 0)
  return {
    id: item.keyHash?.S ?? '',
    agent: item.agent?.S ?? '(unnamed)',
    createdAt: item.createdAt?.S ?? null,
    lastUsedAt: item.lastUsedAt?.S ?? null,
    revokedAt: item.revokedAt?.S ?? null,
    scopes: policy.kind === 'active' ? policy.scopes : policy.kind === 'legacy' ? [...DEFAULT_SCOPES] : [],
    expiresAt: item.expiresAt?.S ?? null,
    rotationNeeded: policy.kind !== 'active' || policy.rotationNeeded,
  }
}

async function scanAll(): Promise<Record<string, AttributeValue>[]> {
  const items: Record<string, AttributeValue>[] = []
  let start: Record<string, AttributeValue> | undefined
  do {
    const page = await dynamo.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey: start, ConsistentRead: true }))
    items.push(...(page.Items ?? []))
    start = page.LastEvaluatedKey
  } while (start)
  return items
}

async function list(): Promise<AgentKey[]> {
  const items = await scanAll()
  // Active keys first, newest first within each group.
  return items
    .map(toKey)
    .sort((a, b) => Number(Boolean(a.revokedAt)) - Number(Boolean(b.revokedAt)) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}

/** Makes a key for `agent` and returns it. This is the only time the key itself exists outside the agent. */
async function create(agent: string, requestedScopes: unknown): Promise<AgentKey & { key: string }> {
  const now = Date.now()
  const policy = newKeyPolicy(requestedScopes, now)
  const { key, hash } = newKey()
  const item = {
    keyHash: { S: hash }, agent: { S: agent }, createdAt: { S: new Date(now).toISOString() },
    scopes: { SS: policy.scopes }, expiresAt: { S: policy.expiresAt },
  }
  await dynamo.send(
    new PutItemCommand({ TableName: TABLE, Item: item, ConditionExpression: 'attribute_not_exists(keyHash)' }),
  )
  return { ...toKey(item), key }
}

async function revoke(id: string): Promise<AgentKey> {
  const res = await dynamo.send(
    new UpdateItemCommand({
      TableName: TABLE,
      Key: { keyHash: { S: id } },
      // Only revoke keys that exist, and keep the original revoke time if it's already revoked.
      ConditionExpression: 'attribute_exists(keyHash)',
      UpdateExpression: 'SET revokedAt = if_not_exists(revokedAt, :t)',
      ExpressionAttributeValues: { ':t': { S: new Date().toISOString() } },
      ReturnValues: 'ALL_NEW',
    }),
  )
  return toKey(res.Attributes!)
}

/**
 * Removes every revoked key's record (Settings > Agent keys > Delete revoked keys) and returns how many went. Each
 * delete is conditional on the row still being revoked, so an active key can never be removed this way. A deleted
 * key stays refused: MCP rejects any key without a record.
 */
async function deleteRevoked(): Promise<number> {
  const revoked = (await scanAll()).filter((item) => item.revokedAt !== undefined && item.keyHash?.S)
  let deleted = 0
  for (const item of revoked) {
    try {
      await dynamo.send(
        new DeleteItemCommand({
          TableName: TABLE,
          Key: { keyHash: { S: item.keyHash.S! } },
          ConditionExpression: 'attribute_exists(revokedAt)',
        }),
      )
      deleted++
    } catch (err) {
      // Already gone (another device deleted it first): nothing to do.
      if (!(err instanceof ConditionalCheckFailedException)) throw err
    }
  }
  return deleted
}

export const handler = async (event: ResolverEvent) => {
  if (!TABLE) throw new Error('AGENT_KEYS_TABLE is not set')
  const operation = event.fieldName ?? event.info?.fieldName
  switch (operation) {
    case 'listAgentKeys':
      return list()
    case 'createAgentKey':
      try {
        return await create(agentName(event.arguments.agent), event.arguments.scopes)
      } catch (err) {
        // Name problems go back to the app as written; anything else is logged without detail.
        if (err instanceof KeyError || err instanceof ScopeError) throw err
        console.error('createAgentKey failed', (err as Error).name)
        throw new Error('The key could not be created. Try again.')
      }
    case 'revokeAgentKey':
      if (!event.arguments.id) throw new Error('id is required')
      return revoke(event.arguments.id)
    case 'deleteRevokedAgentKeys':
      return deleteRevoked()
    default:
      throw new Error(`Unknown operation ${operation}`)
  }
}
