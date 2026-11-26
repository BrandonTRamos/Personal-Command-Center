import { GetItemCommand, UpdateItemCommand, type AttributeValue } from '@aws-sdk/client-dynamodb'
import { hashKey, policyFromItem } from '../agent-keys/keys'
import { DEFAULT_SCOPES, LEGACY_GRACE_MS, RateLimitError } from '../agent-keys/policy'
import type { Agent } from './server'

type Item = Record<string, AttributeValue>
type KeyClient = { send(command: GetItemCommand | UpdateItemCommand): Promise<{ Item?: Item; Attributes?: Item }> }
const conditionalFailure = (error: unknown) => error instanceof Error && error.name === 'ConditionalCheckFailedException'
const dateValue = (value: AttributeValue | undefined) => value?.S !== undefined && Number.isFinite(Date.parse(value.S))
const integerValue = (value: AttributeValue | undefined) => value?.N !== undefined && /^(0|[1-9]\d*)$/.test(value.N) && Number.isSafeInteger(Number(value.N))

function validRecord(item: Item | undefined, hash: string): item is Item {
  if (!item || item.keyHash?.S !== hash || item.revokedAt !== undefined ||
    !item.agent?.S || !/^[A-Za-z0-9][A-Za-z0-9._ -]{0,39}$/.test(item.agent.S)) return false
  if (item.createdAt !== undefined && !dateValue(item.createdAt)) return false
  if (item.lastUsedAt !== undefined && !dateValue(item.lastUsedAt)) return false
  if (item.rateWindow === undefined && item.rateCount === undefined) return true
  return integerValue(item.rateWindow) && integerValue(item.rateCount) && Number(item.rateCount.N) <= 60
}

/** Authentication and quota admission share the key row. Conditional writes never recreate a deleted key. */
export function createKeyAuthenticator(dynamo: KeyClient, table: string | undefined, clock = Date.now) {
  return async (token: string): Promise<Agent | null> => {
    if (!table) throw new Error('AGENT_KEYS_TABLE is not set')
    const hash = hashKey(token)
    const Key = { keyHash: { S: hash } }
    const read = async () => (await dynamo.send(new GetItemCommand({ TableName: table, Key, ConsistentRead: true }))).Item
    let item = await read()
    if (!validRecord(item, hash)) return null
    const now = clock()
    let policy = policyFromItem(item, now)
    if (policy.kind === 'legacy') {
      // A competing invocation can win this migration. Its deadline is authoritative; never replace or extend it.
      try {
        const migrated = await dynamo.send(new UpdateItemCommand({
          TableName: table, Key,
          ConditionExpression: 'attribute_exists(keyHash) AND attribute_not_exists(revokedAt) AND attribute_not_exists(scopes) AND attribute_not_exists(expiresAt) AND attribute_not_exists(legacyGraceStartedAt)',
          UpdateExpression: 'SET scopes = :scopes, expiresAt = :expires, legacyGraceStartedAt = :started',
          ExpressionAttributeValues: {
            ':scopes': { SS: [...DEFAULT_SCOPES] }, ':expires': { S: new Date(now + LEGACY_GRACE_MS).toISOString() },
            ':started': { S: new Date(now).toISOString() },
          },
          ReturnValues: 'ALL_NEW',
        }))
        item = migrated.Attributes
      } catch (error) {
        if (!conditionalFailure(error)) throw error
        item = await read()
      }
      if (!validRecord(item, hash)) return null
      policy = policyFromItem(item, now)
    }
    if (policy.kind !== 'active') return null

    const window = Math.floor(now / 60_000)
    const values: Record<string, AttributeValue> = {
      ':window': { N: String(window) }, ':one': { N: '1' }, ':zero': { N: '0' }, ':limit': { N: '60' },
      ':expires': { S: policy.expiresAt }, ':scopes': { SS: policy.scopes }, ':agent': { S: item.agent.S! },
    }
    // Last-used writes piggyback on admission, at most hourly, and inherit its existence/revocation conditions.
    const recordUse = !item.lastUsedAt || now - Date.parse(item.lastUsedAt.S!) >= 60 * 60_000
    if (recordUse) values[':used'] = { S: new Date(now).toISOString() }
    const active = 'attribute_exists(keyHash) AND attribute_not_exists(revokedAt) AND expiresAt = :expires AND scopes = :scopes AND #agent = :agent'
    const increment = () => dynamo.send(new UpdateItemCommand({
      TableName: table, Key,
      ConditionExpression: `${active} AND rateWindow = :window AND rateCount >= :zero AND rateCount < :limit`,
      UpdateExpression: `${recordUse ? 'SET lastUsedAt = :used ' : ''}ADD rateCount :one`,
      ExpressionAttributeValues: values,
      ExpressionAttributeNames: { '#agent': 'agent' },
    }))
    try {
      await increment()
    } catch (error) {
      if (!conditionalFailure(error)) throw error
      try {
        await dynamo.send(new UpdateItemCommand({
          TableName: table, Key,
          // Never roll a newer minute backwards; concurrent first requests can reset only once.
          ConditionExpression: `${active} AND ((attribute_not_exists(rateWindow) AND attribute_not_exists(rateCount)) OR (rateWindow < :window AND rateCount BETWEEN :zero AND :limit))`,
          UpdateExpression: `SET rateWindow = :window, rateCount = :one${recordUse ? ', lastUsedAt = :used' : ''}`,
          ExpressionAttributeValues: values,
          ExpressionAttributeNames: { '#agent': 'agent' },
        }))
      } catch (resetError) {
        if (!conditionalFailure(resetError)) throw resetError
        // A peer may just have initialized this minute. Reuse the same capped increment; never reset again.
        try {
          await increment()
        } catch (retryError) {
          if (!conditionalFailure(retryError)) throw retryError
          throw new RateLimitError(Math.max(1, Math.ceil(((window + 1) * 60_000 - now) / 1000)))
        }
      }
    }
    return { name: item.agent.S!, scopes: policy.scopes }
  }
}
