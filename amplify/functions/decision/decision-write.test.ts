// Opt in with an empty, disposable DynamoDB Local on loopback. No cloud credentials or app outputs.
import { randomUUID } from 'node:crypto'
import { CreateTableCommand, DynamoDBClient, GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb'
import { beforeAll, describe, expect, it } from 'vitest'
import { decisionHandler } from './handler'
import { handleRequest, type Store } from '../mcp/server'
import { toDecision } from '../../../src/lib/modelRows'

const endpoint = process.env.DYNAMODB_TEST_ENDPOINT
const TableName = 'fictional-decisions-' + randomUUID()
const createdAt = new Date().toISOString()
const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString()
const choices = [{ id: 'fri', label: 'Friday afternoon' }, { id: 'skip', label: 'Skip this visit' }]

function connect() {
  if (endpoint !== 'http://127.0.0.1:18888') throw new Error('Requires isolated DynamoDB Local')
  return new DynamoDBClient({
    endpoint, region: 'us-east-1', maxAttempts: 1,
    credentials: { accessKeyId: 'FictionalLocal', secretAccessKey: 'FictionalLocalOnly' },
  })
}

function agentStore() {
  const db = connect()
  const decisions: Store['decisions'] = {
    async create(q) {
      await db.send(new PutItemCommand({ TableName, ConditionExpression: 'attribute_not_exists(id)', Item: {
        id: { S: q.id }, source: { S: q.source }, text: { S: q.text }, requestKey: { S: q.requestKey },
        createdAt: { S: createdAt }, expiresAt: { S: q.expiresAt },
        choices: { L: q.choices.map(c => ({ M: { id: { S: c.id }, label: { S: c.label } } })) },
      } }))
      return true
    },
    async get(id) {
      const { Item: row } = await db.send(new GetItemCommand({ TableName, Key: { id: { S: id } }, ConsistentRead: true }))
      if (!row) return undefined
      const requestKey = row.requestKey.S!
      return { requestKey, ...toDecision({
        id: row.id.S!, createdAt: row.createdAt.S!, updatedAt: row.updatedAt?.S ?? createdAt, requestKey,
        source: row.source.S!, text: row.text.S!, expiresAt: row.expiresAt.S!,
        choices: row.choices.L!.map(c => ({ id: c.M!.id.S!, label: c.M!.label.S! })),
        dismissedAt: row.dismissedAt?.S,
        choiceId: row.choiceId?.S, answeredAt: row.answeredAt?.S, revision: Number(row.revision?.N ?? 0),
      }) }
    },
    async list() {
      const row = await decisions.get(postedId)
      return row ? [row] : []
    },
  }
  let postedId = ''
  const store: Pick<Store, 'decisions' | 'today' | 'authenticate' | 'getToday'> = {
    decisions, today: () => createdAt.slice(0, 10),
    async authenticate(key) {
      return ['issuing', 'other'].includes(key) ? { name: 'Twin', scopes: ['get_today', 'add_summary'] } : null
    },
    async getToday(date) {
      return { date, summaries: [], completedSummaries: [], overdue: [], today: [], waiting: [], taskCategories: [] }
    },
  }
  async function call(key: string, name: string, args = {}) {
    const response = await handleRequest(store as Store, {
      method: 'POST', headers: { authorization: 'Bearer ' + key },
      body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/call', params: { name, arguments: args } }),
    })
    const { result } = JSON.parse(response.body)
    expect(result.isError).toBeFalsy()
    return result.structuredContent
  }
  return {
    async post() {
      const { id } = await call('issuing', 'add_summary', {
        text: 'Which visit?', decision: { choices, request_key: randomUUID(), expires_at: expiresAt },
      })
      postedId = id
      return id as string
    },
    async read(id: string, key = 'issuing') {
      postedId = id
      return (await call(key, 'get_today')).decisions
    },
  }
}

// The session verifier stands in for AppSync. Only its trusted identity reaches the actual resolver.
function client(session: string, at: string) {
  const sessions = new Map([['phone-session', 'owner'], ['web-session', 'owner']])
  const sub = sessions.get(session)
  const resolve = decisionHandler(connect(), TableName, () => new Date(at))
  return (id: string, response: string | { action: 'dismiss'; choiceId?: string }, revision = 0) => resolve({
    identity: sub ? { sub, claims: { sub } } : null,
    arguments: { id, createdAt, revision, ...(typeof response === 'string' ? { action: 'answer', choiceId: response } : response) },
  })
}

describe.runIf(endpoint)('signed-in Decision writes on DynamoDB Local', () => {
  beforeAll(async () => {
    await connect().send(new CreateTableCommand({
      TableName, BillingMode: 'PAY_PER_REQUEST', AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
      KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
    }))
  })

  it('preserves dismissal without a choice on repeat taps, late answers and private MCP reads', async () => {
    const id = await agentStore().post()
    const saved = await client('phone-session', createdAt)(id, { action: 'dismiss' })
    expect(saved).toMatchObject({ id, revision: 1, dismissedAt: createdAt, expired: false })
    expect(saved?.choiceId).toBeUndefined()
    expect(saved?.answeredAt).toBeUndefined()
    const later = new Date(Date.parse(createdAt) + 1000).toISOString()
    expect(await client('web-session', later)(id, { action: 'dismiss' })).toEqual(saved)
    expect(await client('web-session', later)(id, 'skip', 1)).toEqual(saved)
    expect(await agentStore().read(id, 'other')).toEqual([])
    expect(await agentStore().read(id)).toEqual([{
      id, requestKey: expect.any(String), text: 'Which visit?', choices, expiresAt, status: 'dismissed',
    }])
  })

  it('keeps an explicit Skip answer even if a dismissal arrives with the current revision', async () => {
    const id = await agentStore().post()
    const saved = await client('web-session', createdAt)(id, 'skip')
    expect(await client('phone-session', createdAt)(id, { action: 'dismiss' }, 1)).toEqual(saved)
    expect(await agentStore().read(id)).toMatchObject([{
      id, status: 'answered', choiceId: 'skip', choiceLabel: 'Skip this visit', answeredAt: createdAt,
    }])
  })

  it('lets one of a concurrent answer and dismissal win and reports that same outcome after reload', async () => {
    const id = await agentStore().post()
    const [phone, web] = await Promise.all([
      client('phone-session', createdAt)(id, { action: 'dismiss' }),
      client('web-session', createdAt)(id, 'skip'),
    ])
    expect(phone).toEqual(web)
    expect(phone?.revision).toBe(1)
    const [outcome] = await agentStore().read(id)
    if (phone?.dismissedAt) {
      expect(phone.answeredAt).toBeUndefined()
      expect(outcome.status).toBe('dismissed')
    } else {
      expect(phone?.choiceId).toBe('skip')
      expect(outcome).toMatchObject({ status: 'answered', choiceId: 'skip', answeredAt: createdAt })
    }
  })

  it('refuses dismissal from an agent, with a choice, against a stale version or at the deadline', async () => {
    const id = await agentStore().post()
    const dismiss = { action: 'dismiss' } as const
    await expect(client('issuing', createdAt)(id, dismiss)).rejects.toThrow('Sign in')
    await expect(client('web-session', createdAt)(id, { ...dismiss, choiceId: 'skip' })).rejects.toThrow('Invalid')
    expect(await client('phone-session', createdAt)(id, dismiss, 1)).toMatchObject({ revision: 0, expired: false })
    expect(await client('phone-session', expiresAt)(id, dismiss)).toMatchObject({ revision: 0, expired: true })
    expect(await agentStore().read(id)).toMatchObject([{ status: 'pending' }])
  })

  it('round trips a saved preference through fresh app and MCP clients, private to the issuing key', async () => {
    const id = await agentStore().post()
    const at = new Date(Date.parse(expiresAt) - 1).toISOString()
    const saved = await client('phone-session', at)(id, 'fri')
    expect(saved).toMatchObject({ id, revision: 1, choiceId: 'fri', answeredAt: at })
    expect(await client('web-session', expiresAt)(id, 'fri')).toEqual(saved)
    expect(await agentStore().read(id, 'other')).toEqual([])
    for (let i = 0; i < 2; i++) {
      expect(await agentStore().read(id)).toMatchObject([{
        id, status: 'answered', choiceId: 'fri', choiceLabel: 'Friday afternoon', answeredAt: at,
        text: 'Which visit?', choices, expiresAt,
      }])
    }
  })

  it('rejects an agent session, fabricated choice, stale revision and a tap exactly at expiry', async () => {
    const id = await agentStore().post()
    await expect(client('issuing', createdAt)(id, 'fri')).rejects.toThrow('Sign in')
    for (const state of [
      await client('phone-session', createdAt)(id, 'FRI'),
      await client('web-session', createdAt)(id, 'fri', 1),
      await client('phone-session', expiresAt)(id, 'fri'),
    ]) {
      expect(state?.revision).toBe(0)
      expect(state?.answeredAt).toBeUndefined()
    }
    expect(await agentStore().read(id)).toMatchObject([{ status: 'pending' }])
  })

  it('returns one winner to competing clients and preserves it on a retry with the newer revision', async () => {
    const id = await agentStore().post()
    const [phone, web] = await Promise.all([
      client('phone-session', createdAt)(id, 'skip'),
      client('web-session', createdAt)(id, 'fri'),
    ])
    expect(phone).toEqual(web)
    expect(['fri', 'skip']).toContain(phone?.choiceId)
    const other = phone?.choiceId === 'skip' ? 'fri' : 'skip'
    expect(await client('phone-session', createdAt)(id, other, 1)).toEqual(phone)
    expect(await agentStore().read(id)).toMatchObject([{ id, choiceId: phone?.choiceId, answeredAt: createdAt }])
  })
})
