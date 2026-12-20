import { describe, expect, it, vi } from 'vitest'
import { GetItemCommand, UpdateItemCommand, type AttributeValue } from '@aws-sdk/client-dynamodb'
import { createKeyAuthenticator } from './access'
import { RateLimitError } from '../agent-keys/policy'
import { hashKey } from '../agent-keys/keys'

const now = Date.parse('2026-11-08T12:00:10.000Z')
const item = (): Record<string, AttributeValue> => ({
  keyHash: { S: hashKey('test-token') },
  agent: { S: 'Reader' },
  createdAt: { S: '2026-11-01T00:00:00.000Z' },
  scopes: { SS: ['get_today'] },
  expiresAt: { S: '2027-01-01T00:00:00.000Z' },
})
const conditionalFailure = () =>
  Object.assign(new Error('condition failed'), { name: 'ConditionalCheckFailedException' })

describe('DynamoDB key access boundary', () => {
  it('uses consistent reads and an atomic capped update that cannot resurrect deleted keys', async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: item() }).mockResolvedValueOnce({})
    const authenticate = createKeyAuthenticator({ send }, 'keys', () => now)
    expect(await authenticate('test-token')).toEqual({ name: 'Reader', scopes: ['get_today'] })
    expect(send.mock.calls[0][0]).toBeInstanceOf(GetItemCommand)
    expect(send.mock.calls[0][0].input).toEqual({
      TableName: 'keys',
      Key: { keyHash: { S: hashKey('test-token') } },
      ConsistentRead: true,
    })
    const admission = send.mock.calls[1][0]
    expect(admission).toBeInstanceOf(UpdateItemCommand)
    expect(admission.input.ConditionExpression).toContain('attribute_exists(keyHash)')
    expect(admission.input.ConditionExpression).toContain('attribute_not_exists(revokedAt)')
    expect(admission.input.ConditionExpression).toContain('rateWindow = :window')
    expect(admission.input.ConditionExpression).toContain('rateCount < :limit')
    expect(admission.input.ConditionExpression).toContain('expiresAt = :expires')
    expect(admission.input.ExpressionAttributeValues[':limit']).toEqual({ N: '60' })
    expect(admission.input.ExpressionAttributeNames).toEqual({ '#agent': 'agent' })
    expect(admission.input.UpdateExpression).toContain('ADD rateCount :one')
    expect(admission.input.UpdateExpression).toContain('lastUsedAt')
  })

  it('starts a new quota window only if no window exists or the stored minute is older', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ Item: item() })
      .mockRejectedValueOnce(conditionalFailure())
      .mockResolvedValueOnce({})
    expect(await createKeyAuthenticator({ send }, 'keys', () => now)('test-token')).not.toBeNull()
    const reset = send.mock.calls[2][0].input
    expect(reset.ConditionExpression).toContain('rateWindow < :window')
    expect(reset.ConditionExpression).toContain('attribute_not_exists(rateWindow) AND attribute_not_exists(rateCount)')
    expect(reset.ConditionExpression).toContain('attribute_exists(keyHash)')
    expect(reset.ConditionExpression).toContain('attribute_not_exists(revokedAt)')
    expect(reset.UpdateExpression).toContain('rateCount = :one')
  })

  it('denies the 61st admission without resetting a full window and reports the remaining minute', async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: item() }).mockRejectedValue(conditionalFailure())
    await expect(createKeyAuthenticator({ send }, 'keys', () => now)('test-token')).rejects.toEqual(
      new RateLimitError(50),
    )
    expect(send).toHaveBeenCalledTimes(4)
  })

  it('admits a concurrent request when another invocation wins the new-minute reset', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ Item: item() })
      .mockRejectedValueOnce(conditionalFailure())
      .mockRejectedValueOnce(conditionalFailure())
      .mockResolvedValueOnce({})
    expect(await createKeyAuthenticator({ send }, 'keys', () => now)('test-token')).toEqual({
      name: 'Reader',
      scopes: ['get_today'],
    })
    expect(send.mock.calls[3][0].input.UpdateExpression).toContain('ADD rateCount :one')
    expect(send.mock.calls[3][0].input.ConditionExpression).toContain('rateCount < :limit')
  })

  it('fails closed on storage errors without attempting an unguarded fallback', async () => {
    const send = vi.fn().mockResolvedValueOnce({ Item: item() }).mockRejectedValueOnce(new Error('unavailable'))
    await expect(createKeyAuthenticator({ send }, 'keys', () => now)('test-token')).rejects.toThrow('unavailable')
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('denies missing, revoked, expired and malformed keys before quota or tool work', async () => {
    const broken = [
      undefined,
      { ...item(), revokedAt: { S: '2026-11-08T12:00:00.000Z' } },
      { ...item(), expiresAt: { S: '2026-11-08T12:00:00.000Z' } },
      { ...item(), scopes: { NULL: true } },
      { ...item(), expiresAt: { N: '123' } },
      { ...item(), agent: { N: '123' } },
      { ...item(), lastUsedAt: { N: '123' } },
      { ...item(), rateCount: { N: '-1' }, rateWindow: { N: '1' } },
      { ...item(), rateCount: { N: '3' } },
    ]
    for (const Item of broken) {
      const send = vi.fn().mockResolvedValue({ Item })
      expect(await createKeyAuthenticator({ send }, 'keys', () => now)('test-token')).toBeNull()
      expect(send).toHaveBeenCalledTimes(1)
    }
  })

  it('refuses a stored key with no permissions or expiry and writes nothing', async () => {
    const old = item()
    delete old.scopes
    delete old.expiresAt
    const send = vi.fn().mockResolvedValue({ Item: old })
    expect(await createKeyAuthenticator({ send }, 'keys', () => now)('test-token')).toBeNull()
    expect(send).toHaveBeenCalledTimes(1)
  })
})
