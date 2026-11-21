import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConditionalCheckFailedException, DeleteItemCommand, PutItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb'

const { send } = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('@aws-sdk/client-dynamodb', async (original) => ({
  ...await original<typeof import('@aws-sdk/client-dynamodb')>(),
  DynamoDBClient: class { send = send },
}))

beforeEach(() => {
  vi.stubEnv('AGENT_KEYS_TABLE', 'keys')
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-08T12:00:00.000Z'))
  send.mockReset()
  vi.resetModules()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

describe('key management', () => {
  it('stores the chosen scopes and a 90-day expiry and returns only the new key once', async () => {
    send.mockResolvedValue({})
    const { handler } = await import('./handler')
    const result = await handler({ fieldName: 'createAgentKey', arguments: { agent: 'Reader', scopes: ['get_today'] } })
    expect(result).toMatchObject({ agent: 'Reader', scopes: ['get_today'], expiresAt: '2027-02-06T12:00:00.000Z' })
    const command = send.mock.calls[0][0]
    expect(command).toBeInstanceOf(PutItemCommand)
    expect(command.input.Item.scopes).toEqual({ SS: ['get_today'] })
    expect(command.input.Item.expiresAt).toEqual({ S: '2027-02-06T12:00:00.000Z' })
    expect(command.input.Item.key).toBeUndefined()
    expect(command.input.ConditionExpression).toBe('attribute_not_exists(keyHash)')
  })

  it('preserves older clients with explicit all-tool defaults', async () => {
    send.mockResolvedValue({})
    const { handler } = await import('./handler')
    await handler({ fieldName: 'createAgentKey', arguments: { agent: 'Older client' } })
    expect(send.mock.calls[0][0].input.Item.scopes).toEqual({ SS: ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing'] })
  })

  it('rejects malformed permissions before storing anything', async () => {
    const { handler } = await import('./handler')
    await expect(handler({ fieldName: 'createAgentKey', arguments: { agent: 'Bad', scopes: ['unknown'] } }).then(() => 'created')).rejects.toThrow(/permission/)
    expect(send).not.toHaveBeenCalled()
  })

  it('lists legacy rotation and expiration without returning credential material', async () => {
    send.mockResolvedValue({ Items: [
      { keyHash: { S: 'legacy' }, agent: { S: 'Old agent' } },
      { keyHash: { S: 'new' }, agent: { S: 'Reader' }, scopes: { SS: ['get_today'] }, expiresAt: { S: '2027-02-06T12:00:00.000Z' } },
    ] })
    const { handler } = await import('./handler')
    const result = await handler({ fieldName: 'listAgentKeys', arguments: {} })
    expect(result).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'legacy', scopes: ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing'], expiresAt: null, rotationNeeded: true }),
      expect.objectContaining({ id: 'new', scopes: ['get_today'], expiresAt: '2027-02-06T12:00:00.000Z', rotationNeeded: false }),
    ]))
    expect(send.mock.calls[0][0]).toBeInstanceOf(ScanCommand)
    expect(JSON.stringify(result)).not.toContain('"key":')
  })

  it('deletes only revoked keys, each conditional on still being revoked', async () => {
    send.mockImplementation(async (command) => command instanceof ScanCommand
      ? { Items: [
          { keyHash: { S: 'active' }, agent: { S: 'Reader' } },
          { keyHash: { S: 'old-1' }, agent: { S: 'Grokbot' }, revokedAt: { S: '2026-11-01T00:00:00.000Z' } },
          { keyHash: { S: 'old-2' }, agent: { S: 'Dot' }, revokedAt: { S: '2026-10-23T00:00:00.000Z' } },
        ] }
      : {})
    const { handler } = await import('./handler')
    expect(await handler({ fieldName: 'deleteRevokedAgentKeys', arguments: {} })).toBe(2)
    const deletes = send.mock.calls.map(([c]) => c).filter((c) => c instanceof DeleteItemCommand)
    expect(deletes.map((c) => c.input.Key?.keyHash?.S)).toEqual(['old-1', 'old-2'])
    expect(deletes.every((c) => c.input.ConditionExpression === 'attribute_exists(revokedAt)')).toBe(true)
  })

  it('skips a revoked key another device already deleted', async () => {
    send.mockImplementation(async (command) => {
      if (command instanceof ScanCommand) return { Items: [
        { keyHash: { S: 'gone' }, agent: { S: 'Dot' }, revokedAt: { S: '2026-10-23T00:00:00.000Z' } },
        { keyHash: { S: 'here' }, agent: { S: 'Dot' }, revokedAt: { S: '2026-10-23T00:00:00.000Z' } },
      ] }
      if (command.input.Key.keyHash.S === 'gone') throw new ConditionalCheckFailedException({ message: 'no', $metadata: {} })
      return {}
    })
    const { handler } = await import('./handler')
    expect(await handler({ fieldName: 'deleteRevokedAgentKeys', arguments: {} })).toBe(1)
  })
})
