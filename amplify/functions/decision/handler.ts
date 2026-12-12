import { ConditionalCheckFailedException, DynamoDBClient, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import type { Schema } from '../../data/resource'

type Event = {
  identity?: { sub?: string; claims?: { sub?: string } } | null
  arguments: Schema['respondToDecision']['args']
}

// AppSync can omit optional attributes or store an explicit null.
const unset = (field: string) => `(attribute_not_exists(${field}) OR attribute_type(${field}, :null))`
const pending = [
  'createdAt = :created', 'expiresAt > :now',
  unset('answeredAt'), unset('choiceId'), unset('dismissedAt'),
  `(${unset('snoozedUntil')} OR snoozedUntil <= :now)`,
  `(#rev = :revision OR (:revision = :zero AND ${unset('#rev')}))`,
].join(' AND ')

// A decision offers at most four options. Check the actual list in the same
// write that records the response, including when two devices race.
const offered = [0, 1, 2, 3].map(i => `choices[${i}].id = :choice`).join(' OR ')

export function decisionHandler(db: DynamoDBClient, table: string | undefined, clock = () => new Date()) {
  return async ({ identity, arguments: input }: Event) => {
    if (!identity?.sub || identity.claims?.sub !== identity.sub) throw new Error('Sign in to respond')
    if (!table) throw new Error('Decision table is not configured')
    const { id, createdAt, revision, action, choiceId } = input
    const valid = action === 'answer' ? !!choiceId : action === 'dismiss' && choiceId == null
    if (!valid || revision < 0) throw new Error('Invalid decision response')
    const now = clock().toISOString()
    const outcome = choiceId ? 'choiceId = :choice, answeredAt = :now' : 'dismissedAt = :now'
    let row
    try {
      const result = await db.send(new UpdateItemCommand({
        TableName: table, Key: { id: { S: id } },
        UpdateExpression: `SET ${outcome}, updatedAt = :now, #rev = :next`,
        ConditionExpression: choiceId ? `${pending} AND (${offered})` : pending,
        ExpressionAttributeNames: { '#rev': 'revision' },
        ExpressionAttributeValues: {
          ':revision': { N: String(revision) }, ':zero': { N: '0' }, ':null': { S: 'NULL' },
          ...(choiceId && { ':choice': { S: choiceId } }),
          ':now': { S: now }, ':created': { S: createdAt }, ':next': { N: String(revision + 1) },
        },
        ReturnValues: 'ALL_NEW', ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      }))
      row = result.Attributes
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw new Error('Could not save the response')
      row = error.Item
    }
    if (!row || row.createdAt?.S !== createdAt) return null
    return {
      id, createdAt, revision: Number(row.revision?.N ?? 0),
      choiceId: row.choiceId?.S, answeredAt: row.answeredAt?.S,
      dismissedAt: row.dismissedAt?.S, snoozedUntil: row.snoozedUntil?.S,
      expired: !row.answeredAt?.S && !row.dismissedAt?.S && row.expiresAt.S! <= now,
    }
  }
}

export const handler = decisionHandler(new DynamoDBClient({ maxAttempts: 1 }), process.env.DECISION_TABLE)
