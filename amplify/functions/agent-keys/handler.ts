import { DynamoDBClient, ScanCommand, UpdateItemCommand, type AttributeValue } from '@aws-sdk/client-dynamodb'

// Keys are minted with scripts/new-agent-key.sh. Items: keyHash, agent, createdAt, lastUsedAt?, revokedAt?.
const dynamo = new DynamoDBClient({})
const TABLE = process.env.AGENT_KEYS_TABLE

type AgentKey = { id: string; agent: string; createdAt: string | null; lastUsedAt: string | null; revokedAt: string | null }

// Amplify's function resolver sends the operation name as a top-level `fieldName` (no `info`, despite the
// AppSyncResolverHandler type in Schema[...]['functionHandler']).
type ResolverEvent = { fieldName?: string; info?: { fieldName?: string }; arguments: { id?: string } }

const toKey = (item: Record<string, AttributeValue>): AgentKey => ({
  id: item.keyHash.S ?? '',
  agent: item.agent?.S ?? '(unnamed)',
  createdAt: item.createdAt?.S ?? null,
  lastUsedAt: item.lastUsedAt?.S ?? null,
  revokedAt: item.revokedAt?.S ?? null,
})

async function list(): Promise<AgentKey[]> {
  const items: Record<string, AttributeValue>[] = []
  let start: Record<string, AttributeValue> | undefined
  do {
    const page = await dynamo.send(new ScanCommand({ TableName: TABLE, ExclusiveStartKey: start }))
    items.push(...(page.Items ?? []))
    start = page.LastEvaluatedKey
  } while (start)
  // Active keys first, newest first within each group.
  return items
    .map(toKey)
    .sort((a, b) => Number(Boolean(a.revokedAt)) - Number(Boolean(b.revokedAt)) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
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

export const handler = async (event: ResolverEvent) => {
  if (!TABLE) throw new Error('AGENT_KEYS_TABLE is not set')
  const operation = event.fieldName ?? event.info?.fieldName
  switch (operation) {
    case 'listAgentKeys':
      return list()
    case 'revokeAgentKey':
      if (!event.arguments.id) throw new Error('id is required')
      return revoke(event.arguments.id)
    default:
      throw new Error(`Unknown operation ${operation}`)
  }
}
