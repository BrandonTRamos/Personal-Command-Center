import { decisionWriteError } from '../../runtime/publicErrors'
import { MAX_CHOICES } from './limits'
import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  GetItemCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb'
import type { Schema } from '../../data/resource'

type Event = {
  identity?: { sub?: string; claims?: { sub?: string } } | null
  arguments: Schema['respondToDecision']['args'] | Schema['decisionStatus']['args']
}

// AppSync can omit optional attributes or store an explicit null.
const unset = (field: string) => `(attribute_not_exists(${field}) OR attribute_type(${field}, :null))`
const pending = [
  'createdAt = :created',
  'expiresAt > :now',
  unset('answeredAt'),
  unset('choiceId'),
  unset('dismissedAt'),
  `(${unset('snoozedUntil')} OR snoozedUntil <= :now)`,
  `(#rev = :revision OR (:revision = :zero AND ${unset('#rev')}))`,
].join(' AND ')

// Check the actual list in the same
// write that records the response, including when two devices race.
const offered = Array.from({ length: MAX_CHOICES }, (_, i) => `choices[${i}].id = :choice`).join(' OR ')

function responseUpdate({ action, choiceId, snoozedUntil, revision }: Schema['respondToDecision']['args']): {
  fields: string
  condition?: string
  values: Record<string, { S: string }>
} {
  if (revision < 0) throw new Error('Invalid revision')
  if (action === 'answer' && choiceId && snoozedUntil == null) {
    return {
      fields: 'choiceId = :choice, answeredAt = :now',
      condition: offered,
      values: { ':choice': { S: choiceId } },
    }
  }
  if (action === 'dismiss' && choiceId == null && snoozedUntil == null) {
    return { fields: 'dismissedAt = :now', values: {} }
  }
  if (action === 'snooze' && snoozedUntil && choiceId == null) {
    return {
      fields: 'snoozedUntil = :wake',
      condition: ':wake > :now AND expiresAt > :wake',
      // Compare instants in the same UTC format as our server clock and MCP deadlines.
      values: { ':wake': { S: new Date(snoozedUntil).toISOString() } },
    }
  }
  throw new Error('Invalid decision response')
}

export function decisionHandler(db: DynamoDBClient, table: string | undefined, clock = () => new Date()) {
  return async ({ identity, arguments: input }: Event) => {
    if (!identity?.sub || identity.claims?.sub !== identity.sub) throw new Error('Sign in to respond')
    if (!table) throw new Error('Decision table is not configured')
    const { id, createdAt } = input
    const now = clock().toISOString()
    let row
    if (!('action' in input)) {
      // A normal model read can lag behind a successful write whose response was lost.
      row = (
        await db.send(
          new GetItemCommand({
            TableName: table,
            Key: { id: { S: id } },
            ConsistentRead: true,
          }),
        )
      ).Item
    } else {
      const { revision } = input
      const update = responseUpdate(input)
      try {
        const result = await db.send(
          new UpdateItemCommand({
            TableName: table,
            Key: { id: { S: id } },
            UpdateExpression: `SET ${update.fields}, updatedAt = :now, #rev = :next`,
            ConditionExpression: update.condition ? `${pending} AND (${update.condition})` : pending,
            ExpressionAttributeNames: { '#rev': 'revision' },
            ExpressionAttributeValues: {
              ':revision': { N: String(revision) },
              ':zero': { N: '0' },
              ':null': { S: 'NULL' },
              ...update.values,
              ':now': { S: now },
              ':created': { S: createdAt },
              ':next': { N: String(revision + 1) },
            },
            ReturnValues: 'ALL_NEW',
            ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
          }),
        )
        row = result.Attributes
      } catch (error) {
        if (!(error instanceof ConditionalCheckFailedException)) throw decisionWriteError()
        row = error.Item
      }
    }
    if (!row || row.createdAt?.S !== createdAt) return null
    return {
      id,
      createdAt,
      revision: Number(row.revision?.N ?? 0),
      choiceId: row.choiceId?.S,
      answeredAt: row.answeredAt?.S,
      dismissedAt: row.dismissedAt?.S,
      snoozedUntil: row.snoozedUntil?.S,
      expired: !row.answeredAt?.S && !row.dismissedAt?.S && row.expiresAt.S! <= now,
    }
  }
}

export const handler = decisionHandler(new DynamoDBClient({ maxAttempts: 1 }), process.env.DECISION_TABLE)
