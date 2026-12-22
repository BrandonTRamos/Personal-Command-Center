import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GetItemCommand } from '@aws-sdk/client-dynamodb'
import { hashKey } from '../agent-keys/keys'
import { createKeyAuthenticator } from './access'
import type { DecisionRecord } from './decisions'
import { handleRequest, htmlTitle, type Store, type TodaySnapshot } from './server'
import { DEFAULT_SCOPES, RateLimitError, TOOL_SCOPES } from '../agent-keys/policy'
import type {
  Account,
  Balance,
  HoldingsRecord,
  HomeFact,
  Note,
  NoteFollowUp,
  Order,
  Task,
  Vendor,
} from '../../../src/data/types'
import { holdingsCount } from '../../../src/lib/holdings'
import { nextOf } from '../../../src/lib/tasks'
import { netWorthChart } from '../../../src/lib/netWorthChart'
import { memoryMaintenanceStore } from '../../../src/test/memoryMaintenanceStore'

let calls: [string, Record<string, unknown>][] = []
const decisions = new Map<string, DecisionRecord>()
let summaries: TodaySnapshot['summaries'] = []
let notes: Note[] = []
let followUps: NoteFollowUp[] = []
let orders: Order[] = []

const house = memoryMaintenanceStore()
const houseRows = house.rows
const factRows = new Map<string, HomeFact>()
let factCount = 0
const vendorRows = new Map<string, Vendor>()
let vendorCount = 0
const accountRows = new Map<string, Account>()
const balanceRows = new Map<string, Balance>()
const holdingsRows = new Map<string, HoldingsRecord>()
let holdingsDeleteFails = false
let netWorthStartDate: string | null = null
const store: Store = {
  netWorth: {
    accounts: async () => [...accountRows.values()],
    balances: async () => [...balanceRows.values()],
    saveBalance: async (balance) => {
      balanceRows.set(balance.id, balance)
    },
    deleteHoldings: async (id) => {
      if (holdingsDeleteFails) throw new Error('DynamoDB is down')
      holdingsRows.delete(id)
    },
    holdings: async () => [...holdingsRows.values()],
    startDate: async () => netWorthStartDate,
  },
  vendors: {
    list: async () => [...vendorRows.values()],
    create: async (input) => {
      const vendor = { id: `v${++vendorCount}`, ...input }
      vendorRows.set(vendor.id, vendor)
      return vendor
    },
    update: async (id, fields) => {
      const { source } = vendorRows.get(id)!
      const next = { id, ...fields, source }
      vendorRows.set(id, next)
      return next
    },
    remove: async (id) => {
      vendorRows.delete(id)
    },
  },
  homeFacts: {
    list: async () => [...factRows.values()],
    create: async (input) => {
      const fact = { id: `f${++factCount}`, ...input }
      factRows.set(fact.id, fact)
      return fact
    },
    update: async (id, fields) => {
      const next = { ...factRows.get(id)!, ...fields }
      factRows.set(id, next)
      return next
    },
    remove: async (id) => {
      factRows.delete(id)
    },
  },
  maintenance: house.store,
  async authenticate(token) {
    return token === 'good' ? { name: 'Grokbot', scopes: [...TOOL_SCOPES] } : null
  },
  today: () => '2026-10-20',
  decisions: {
    async create(input) {
      if (decisions.has(input.id)) return false
      decisions.set(input.id, { ...input, createdAt: new Date().toISOString() })
      return true
    },
    async get(id) {
      return structuredClone(decisions.get(id))
    },
    async list() {
      return structuredClone([...decisions.values()])
    },
  },
  async addSummary(input) {
    summaries.push({ id: 's1', text: input.text, source: input.source, ...(input.kind && { kind: input.kind }) })
    calls.push(['summary', input])
    return { id: 's1' }
  },
  async addTask(input) {
    calls.push(['task', input])
    return { id: 't1' }
  },
  async addNote(input) {
    calls.push(['note', input])
    return { id: 'n1' }
  },
  async researchNotes() {
    return notes.filter((n) => n.research)
  },
  async getNote(id) {
    return notes.find((n) => n.id === id) ?? null
  },
  async postResearch(input) {
    calls.push(['research', input])
  },
  async followUps() {
    return followUps
  },
  async getFollowUp(id) {
    return followUps.find((f) => f.id === id) ?? null
  },
  async answerFollowUp(input) {
    calls.push(['answer', input])
  },
  async listOrders() {
    return orders
  },
  async getOrder(id) {
    return orders.find((o) => o.id === id) ?? null
  },
  async addOrder(input) {
    calls.push(['order', input])
    return { id: 'o1' }
  },
  async updateOrder(id, fields, status) {
    calls.push(['updateOrder', { id, fields, statusAt: status.at, statusBy: status.by }])
    const before = orders.find((o) => o.id === id)!
    return {
      id,
      ...fields,
      statusAt: status.at,
      statusBy: status.by,
      source: before.source,
      createdAt: before.createdAt,
    }
  },
  async taskCategories() {
    return ['Errands', 'Home']
  },
  async getToday(date) {
    return {
      date,
      summaries,
      completedSummaries: [],
      overdue: [],
      today: [],
      waiting: [],
      taskCategories: ['Errands', 'Home'],
    }
  },
  async publishBriefing(input) {
    calls.push(['briefing', input])
    return { id: 'b1', replaced: Boolean(input.key) }
  },
}

const post = (body: unknown, token = 'good', method = 'POST') =>
  handleRequest(store, {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
const rpc = (method: string, params?: unknown, id = 1) => ({ jsonrpc: '2.0', id, method, params })

/** Calls a tool; returns what the store received, or the tool's error text. */
async function tool(name: string, args: Record<string, unknown>) {
  const res = JSON.parse((await post(rpc('tools/call', { name, arguments: args }))).body).result
  if (res.isError) return { error: res.content[0].text as string }
  return { result: res.structuredContent, stored: calls.pop()?.[1] }
}

beforeEach(() => {
  calls = []
  decisions.clear()
  summaries = []
  houseRows.clear()
  factRows.clear()
  factCount = 0
  vendorRows.clear()
  vendorCount = 0
  accountRows.clear()
  balanceRows.clear()
  holdingsRows.clear()
  holdingsDeleteFails = false
  netWorthStartDate = null
  notes = []
  followUps = []
  orders = []
})

describe('transport', () => {
  it('rejects bodies over 512 KiB, counting UTF-8 bytes before parsing', async () => {
    expect((await post('é'.repeat(262145))).statusCode).toBe(413)
    expect((await post(' '.repeat(524289))).statusCode).toBe(413)
    expect((await post(' '.repeat(524288))).statusCode).toBe(400)
  })

  it('rejects an oversized batch before any tools run', async () => {
    const result = await post(
      Array.from({ length: 11 }, (_, i) => rpc('tools/call', { name: 'add_task', arguments: { title: 'x' } }, i)),
    )
    expect(result.statusCode).toBe(400)
    expect(calls).toHaveLength(0)
    expect((await post(Array.from({ length: 10 }, (_, i) => rpc('ping', undefined, i)))).statusCode).toBe(200)
  })

  it.each([null, [], 1, 'text', false].map((args) => [args]))(
    'rejects malformed argument container %j without tool work',
    async (args) => {
      const result = await post(rpc('tools/call', { name: 'get_today', arguments: args }))
      expect(JSON.parse(result.body).error?.code).toBe(-32602)
      expect(calls).toHaveLength(0)
    },
  )

  it('runs at most two tools at a time, preserving batch response order', async () => {
    let active = 0
    let peak = 0
    const limited: Store = {
      ...store,
      async addTask(input) {
        active++
        peak = Math.max(peak, active)
        await new Promise((resolve) => setTimeout(resolve, 1))
        active--
        return { id: input.title }
      },
    }
    const result = await handleRequest(limited, {
      method: 'POST',
      headers: { authorization: 'Bearer good' },
      body: JSON.stringify(
        Array.from({ length: 10 }, (_, i) =>
          rpc('tools/call', { name: 'add_task', arguments: { title: String(i) } }, i),
        ),
      ),
    })
    expect(peak).toBe(2)
    expect(JSON.parse(result.body).map((r: { id: number }) => r.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('filters tool discovery and denies calls outside the key scope', async () => {
    const scoped: Store = { ...store, authenticate: async () => ({ name: 'Reader', scopes: ['get_today'] }) }
    const request = (body: unknown) =>
      handleRequest(scoped, {
        method: 'POST',
        headers: { authorization: 'Bearer good' },
        body: JSON.stringify(body),
      })
    const list = await request(rpc('tools/list'))
    expect(JSON.parse(list.body).result.tools.map((t: { name: string }) => t.name)).toEqual(['get_today'])
    const denied = await request(rpc('tools/call', { name: 'add_task', arguments: { title: 'Forbidden' } }))
    expect(JSON.parse(denied.body).error?.code).toBe(-32602)
    expect(calls).toHaveLength(0)
  })

  it('fails closed if authentication storage fails', async () => {
    const result = await handleRequest(
      {
        ...store,
        authenticate: async () => {
          throw new Error('storage unavailable')
        },
      },
      {
        method: 'POST',
        headers: { authorization: 'Bearer good' },
        body: JSON.stringify(rpc('initialize')),
      },
    )
    expect(result.statusCode).toBe(503)
    expect(calls).toHaveLength(0)
  })

  it('rate limits initialization with a Retry-After response', async () => {
    const result = await handleRequest(
      {
        ...store,
        authenticate: async () => {
          throw new RateLimitError(12)
        },
      },
      {
        method: 'POST',
        headers: { authorization: 'Bearer good' },
        body: JSON.stringify(rpc('initialize')),
      },
    )
    expect(result.statusCode).toBe(429)
    expect(result.headers['retry-after']).toBe('12')
  })

  it('counts authenticated unsupported HTTP methods toward the request quota', async () => {
    let count = 0
    const counted: Store = {
      ...store,
      authenticate: async (token) => {
        if (++count > 1) throw new RateLimitError(30)
        return store.authenticate(token)
      },
    }
    const request = { headers: { authorization: 'Bearer good' }, body: JSON.stringify(rpc('initialize')) }
    expect((await handleRequest(counted, { ...request, method: 'GET' })).statusCode).toBe(405)
    expect((await handleRequest(counted, { ...request, method: 'POST' })).statusCode).toBe(429)
  })

  it('rejects bad keys, wrong methods and malformed bodies', async () => {
    expect((await post(rpc('ping'), 'bad')).statusCode).toBe(401)
    expect((await post(rpc('ping'), '')).statusCode).toBe(401)
    expect((await post(rpc('ping'), 'good', 'GET')).statusCode).toBe(405)
    expect((await post('{nope')).statusCode).toBe(400)
    expect((await post({ hello: 1 })).statusCode).toBe(400)
  })

  it('negotiates the protocol version', async () => {
    const version = async (v: string) =>
      JSON.parse((await post(rpc('initialize', { protocolVersion: v }))).body).result.protocolVersion
    expect(await version('2025-06-18')).toBe('2025-06-18')
    expect(await version('1999-01-01')).toBe('2025-11-25')
  })

  it('answers notifications with 202 and batches with one response per request', async () => {
    const r = await post({ jsonrpc: '2.0', method: 'notifications/initialized' })
    expect([r.statusCode, r.body]).toEqual([202, ''])
    const batch = await post([
      rpc('ping', undefined, 1),
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      rpc('tools/list', undefined, 2),
    ])
    expect(JSON.parse(batch.body)).toHaveLength(2)
  })

  it('lists the tools and rejects unknown tools and methods', async () => {
    const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools.map((t: { name: string }) => t.name)
    expect(tools).toEqual([
      'add_summary',
      'add_task',
      'add_note',
      'get_research_requests',
      'post_research',
      'get_orders',
      'add_order',
      'update_order',
      'get_house',
      'add_house',
      'update_house',
      'house_action',
      'postpone_house',
      'get_home_profile',
      'save_home_fact',
      'save_vendor',
      'record_house_service',
      'book_house',
      'get_today',
      'publish_briefing',
      'record_balance',
      'get_net_worth',
    ])
    expect(JSON.parse((await post(rpc('tools/call', { name: 'nope' }))).body).error.code).toBe(-32602)
    expect(JSON.parse((await post(rpc('wat'))).body).error.code).toBe(-32601)
  })
})

describe('decisions in Your brief', () => {
  const choices = [
    { id: 'fri', label: 'Friday afternoon' },
    { id: 'skip', label: 'Skip this visit' },
  ]
  const decision = { request_key: 'visit_1', choices, expires_at: '2026-10-21T12:00:00-04:00' }
  const question = { text: 'Which visit?', decision, links: [{ label: 'Details', url: 'https://example.org/visit' }] }
  const now = Date.parse('2026-10-20T16:00:00Z')
  beforeEach(() => {
    vi.useFakeTimers({ now })
    return () => {
      vi.useRealTimers()
    }
  })

  it.each(
    [
      null,
      false,
      [],
      'ask',
      {},
      { ...decision, request_key: undefined },
      ...['', 'a b', ' space', 'x'.repeat(65), 123].map((request_key) => ({ ...decision, request_key })),
      ...[
        undefined,
        'yes',
        [],
        [choices[0]],
        [1, 2, 3, 4, 5].map((n) => ({ id: String(n), label: 'Option ' + n })),
        [choices[0], null],
        [choices[0], { ...choices[1], id: 'fri' }],
        [choices[0], { id: 'other', label: ' friday AFTERNOON ' }],
        [choices[0], { id: 'other', label: 'FRIDAY  afternoon' }],
        [choices[0], { id: 'bad id', label: 'No' }],
        [choices[0], { id: 'x'.repeat(65), label: 'No' }],
        [choices[0], { id: '', label: 'No' }],
        [choices[0], { id: 'b', label: '   ' }],
        [choices[0], { id: 'b', label: 3 }],
        [choices[0], { id: 'b', label: 'x'.repeat(61) }],
        [choices[0], { ...choices[1], selected: true }],
      ].map((invalidChoices) => ({ ...decision, choices: invalidChoices })),
      { ...decision, snoozedUntil: '2026-10-21T14:00:00.000Z' },
      { ...decision, status: 'snoozed' },
      { ...decision, choice_id: 'fri' },
      { ...decision, status: 'answered' },
      { ...decision, owner: 'another' },
    ].map((value) => ({ value })),
  )('refuses malformed questions without posting either kind of item ($value)', async ({ value }) => {
    expect((await tool('add_summary', { ...question, decision: value })).error).toBeTruthy()
    expect((await tool('get_today', {})).result).toMatchObject({ decisions: [], summaries: [] })
  })

  it.each([
    undefined,
    null,
    123,
    'tomorrow',
    '2026-10-21',
    '2026-10-21T12:00:00',
    '2026-10-21T24:00:00Z',
    '2026-10-21T12:00:00+25:00',
    '2026-10-20T16:00:00Z',
    '2026-10-20T11:59:59-04:00',
    '2026-10-27T16:00:00.001Z',
  ])('refuses an invalid or out-of-window deadline %j', async (expires_at) => {
    const submission = tool('add_summary', { ...question, decision: { ...decision, expires_at } })
    await vi.runAllTimersAsync()
    expect((await submission).error).toMatch(/expires_at/)
    expect((await tool('get_today', {})).result).toMatchObject({ decisions: [], summaries: [] })
  })

  it('rejects impossible days instead of silently rolling into the following month', async () => {
    vi.setSystemTime(new Date('2026-02-28T12:00:00Z'))
    const bad = { ...decision, expires_at: '2026-02-29T14:00:00Z' }
    expect((await tool('add_summary', { ...question, decision: bad })).error).toMatch(/expires_at/)
  })

  it('accepts the inclusive limits and returns trimmed labels in the original order', async () => {
    const full = {
      request_key: 'X-'.repeat(32),
      expires_at: '2026-10-27T12:00:00-04:00',
      choices: [...choices, { id: '_'.repeat(64), label: 'Z'.repeat(60) }, { id: 'A', label: '  A  ' }],
    }
    const links = [1, 2, 3].map((i) => ({ label: 'Link ' + i, url: 'https://example.org/' + i }))
    const result = await tool('add_summary', { text: 'x'.repeat(500), links, decision: full })
    expect(result.error).toBeUndefined()
    expect((await tool('get_today', {})).result.decisions[0].choices).toEqual([
      ...choices,
      full.choices[2],
      { id: 'A', label: 'A' },
    ])
  })

  it.each([
    { text: 'x'.repeat(501) },
    { text: '  ' },
    { links: Array(4).fill(question.links[0]) },
    { links: [{ label: 'Open', url: 'javascript:alert(1)' }] },
    { answer: 'fri' },
    { choice_id: 'fri' },
    { source: 'Fake agent' },
  ])('rejects invalid question fields without a fallback summary (%j)', async (fields) => {
    expect((await tool('add_summary', { ...question, ...fields })).error).toBeTruthy()
    expect((await tool('get_today', {})).result).toMatchObject({ decisions: [], summaries: [] })
  })

  it('refuses a question marked as an update, since a question always needs an answer', async () => {
    expect((await tool('add_summary', { ...question, kind: 'update' })).error).toMatch(/kind.*decision/)
    expect((await tool('get_today', {})).result).toMatchObject({ decisions: [], summaries: [] })
  })

  it('refuses to dismiss through MCP and keeps the original question pending', async () => {
    const {
      result: { id },
    } = await tool('add_summary', question)
    const attempt = rpc('tools/call', { name: 'respondToDecision', arguments: { id, action: 'dismiss' } })
    expect(JSON.parse((await post(attempt)).body).error.code).toBe(-32602)
    expect((await tool('add_summary', { ...question, action: 'dismiss' })).error).toBeTruthy()
    expect(
      (await tool('add_summary', { ...question, decision: { ...decision, status: 'dismissed' } })).error,
    ).toBeTruthy()
    expect((await tool('get_today', {})).result.decisions).toMatchObject([{ id, status: 'pending' }])
  })

  it('advertises decision inputs and key-specific readback', async () => {
    const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools
    const find = (name: string) => tools.find((t: { name: string }) => t.name === name)
    expect(find('add_summary').inputSchema.properties.decision.required).toEqual([
      'request_key',
      'choices',
      'expires_at',
    ])
    expect(find('get_today').description).toMatch(/decisions.*key/)
    expect(find('get_today').description).toMatch(/dismissal.*silence.*permission/i)
  })

  it('returns one ID for simultaneous identical posts and refuses changes to the original', async () => {
    const [first, retry, conflict] = await Promise.all([
      tool('add_summary', question),
      tool('add_summary', question),
      tool('add_summary', { ...question, text: 'Which delivery?' }),
    ])
    expect(first.result).toEqual({ id: expect.any(String) })
    expect(retry.result).toEqual(first.result)
    expect(conflict.error).toMatch(/request_key/)
    for (const changed of [
      { links: [] },
      { links: [{ ...question.links[0], url: 'https://example.org/other' }] },
      { decision: { ...decision, choices: [...choices].reverse() } },
      { decision: { ...decision, expires_at: '2026-10-21T17:00:00Z' } },
    ])
      expect((await tool('add_summary', { ...question, ...changed })).error).toMatch(/request_key/)
    expect((await tool('get_today', {})).result.decisions).toMatchObject([
      { id: first.result.id, text: question.text, choices, expiresAt: '2026-10-21T16:00:00.000Z' },
    ])
    const fresh = await tool('add_summary', { ...question, decision: { ...decision, request_key: 'another' } })
    expect(fresh.result.id).not.toBe(first.result.id)
  })

  it('keeps the request key reserved after expiry and beyond the read window', async () => {
    const posted = await tool('add_summary', question)
    for (const instant of ['2026-10-21T16:00:00Z', '2027-01-18T15:59:59.999Z']) {
      vi.setSystemTime(new Date(instant))
      expect((await tool('add_summary', question)).result).toEqual(posted.result)
      expect((await tool('add_summary', { ...question, text: 'Another visit?' })).error).toMatch(/request_key/)
      const fresh = { ...decision, request_key: 'unseen' }
      const unseen = tool('add_summary', { ...question, decision: fresh })
      await vi.runAllTimersAsync()
      expect((await unseen).error).toMatch(/expires_at/)
    }
    expect((await tool('get_today', {})).result.decisions).toEqual([])
  })

  it('returns expiry from the original deadline through just under seven days, regardless of brief date', async () => {
    vi.setSystemTime(new Date('2026-10-31T23:00:00-04:00'))
    const request = { ...decision, expires_at: '2026-11-01T01:30:00-04:00' }
    const { result } = await tool('add_summary', { ...question, decision: request })
    const read = async () => (await tool('get_today', { date: '2026-10-01' })).result.decisions
    const expired = {
      id: result.id,
      text: question.text,
      requestKey: 'visit_1',
      choices,
      expiresAt: '2026-11-01T05:30:00.000Z',
      status: 'expired',
    }
    vi.setSystemTime(new Date('2026-11-01T01:29:59.999-04:00'))
    expect(await read()).toEqual([{ ...expired, status: 'pending' }])
    vi.setSystemTime(new Date('2026-11-01T01:30:00-04:00'))
    expect(await read()).toEqual([expired])
    vi.setSystemTime(new Date('2026-11-08T00:29:59.999-05:00'))
    expect(await read()).toEqual([expired])
    vi.setSystemTime(new Date('2026-11-08T00:30:00-05:00'))
    expect(await read()).toEqual([])
  })

  it('keeps saved outcomes after expiry and orders by activity, including a late first read', async () => {
    const ask = async (key: string, deadline = decision.expires_at) => {
      const { result } = await tool('add_summary', {
        ...question,
        decision: { ...decision, request_key: key, expires_at: deadline },
      })
      return result.id
    }
    const answered = await ask('visit_1')
    const dismissed = await ask('declined')
    const expired = await ask('timeout')
    // Stored examples of two earlier final outcomes on the same question text.
    decisions.set(answered, { ...decisions.get(answered)!, answeredAt: '2026-10-21T13:00:00.000Z', choiceId: 'skip' })
    decisions.set(dismissed, { ...decisions.get(dismissed)!, dismissedAt: '2026-10-21T14:00:00.000Z' })
    vi.setSystemTime(new Date('2026-10-22T12:00:00Z'))
    const pending = await ask('new', '2026-10-29T12:00:00Z')
    expect((await tool('add_summary', question)).result).toEqual({ id: answered })
    const read = async () => (await tool('get_today', {})).result.decisions
    const base = { text: question.text, choices, expiresAt: '2026-10-21T16:00:00.000Z' }
    const expected = [
      { ...base, id: pending, requestKey: 'new', expiresAt: '2026-10-29T12:00:00.000Z', status: 'pending' },
      { ...base, id: expired, requestKey: 'timeout', status: 'expired' },
      { ...base, id: dismissed, requestKey: 'declined', status: 'dismissed' },
      {
        ...base,
        id: answered,
        requestKey: 'visit_1',
        status: 'answered',
        choiceId: 'skip',
        choiceLabel: 'Skip this visit',
        answeredAt: '2026-10-21T13:00:00.000Z',
      },
    ]
    expect(await read()).toEqual(expected)
    expect(await read()).toEqual(expected)
    for (const [hour, remaining] of [
      [13, 3],
      [14, 2],
      [16, 1],
    ]) {
      vi.setSystemTime(new Date(`2026-10-28T${hour}:00:00Z`))
      expect(await read()).toEqual(expected.slice(0, remaining))
    }
  })

  it('orders active snoozes by the last change, then wakes them without changing the deadline', async () => {
    const {
      result: { id },
    } = await tool('add_summary', question)
    vi.setSystemTime(new Date('2026-10-20T17:00:00Z'))
    const second = await tool('add_summary', { ...question, decision: { ...decision, request_key: 'later' } })
    const snoozedUntil = '2026-10-21T14:00:00.000Z'
    decisions.set(id, { ...decisions.get(id)!, updatedAt: '2026-10-20T18:00:00.000Z', snoozedUntil })
    vi.setSystemTime(new Date('2026-10-21T13:59:59.999Z'))
    expect((await tool('add_summary', question)).result).toEqual({ id })
    const read = async () => (await tool('get_today', {})).result.decisions
    const base = { id, requestKey: 'visit_1', text: question.text, choices, expiresAt: '2026-10-21T16:00:00.000Z' }
    expect(await read()).toEqual([
      { ...base, status: 'snoozed', snoozedUntil },
      expect.objectContaining({ id: second.result.id }),
    ])
    vi.setSystemTime(new Date(snoozedUntil))
    expect((await read())[0]).toEqual({ ...base, status: 'pending' })
    vi.setSystemTime(new Date(base.expiresAt))
    expect(await read()).toContainEqual({ ...base, status: 'expired' })
  })

  it('compares an explicit summary date but never adds today to a retry across midnight', async () => {
    const dated = { ...question, date: '2026-10-20' }
    const posted = await tool('add_summary', dated)
    vi.setSystemTime(new Date('2026-10-21T04:00:00Z'))
    expect((await tool('add_summary', dated)).result).toEqual(posted.result)
    expect((await tool('add_summary', { ...dated, date: '2026-10-21' })).error).toMatch(/request_key/)
    expect((await tool('add_summary', question)).error).toMatch(/request_key/)
  })

  it.each(['before', 'after'])('recovers a retained post %s expiry when the first read misses', async (when) => {
    const posted = await tool('add_summary', question)
    if (when === 'after') vi.setSystemTime(new Date('2026-10-21T16:00:01Z'))
    const lagging: Store = {
      ...store,
      decisions: { ...store.decisions, get: vi.fn(store.decisions.get).mockResolvedValueOnce(undefined) },
    }
    const retry = handleRequest(lagging, {
      method: 'POST',
      headers: { authorization: 'Bearer good' },
      body: JSON.stringify(rpc('tools/call', { name: 'add_summary', arguments: question })),
    })
    await vi.runAllTimersAsync()
    expect(JSON.parse((await retry).body).result.structuredContent).toEqual(posted.result)
  })

  it('does not advertise a past deadline as pending', async () => {
    await tool('add_summary', question)
    vi.setSystemTime(new Date('2026-10-21T16:00:00Z'))
    const rows = (await tool('get_today', {})).result.decisions
    expect(rows).not.toContainEqual(expect.objectContaining({ status: 'pending' }))
  })

  it('requires both scopes on one key and leaves ordinary posting available to a writer', async () => {
    const call = async (scope: 'add_summary' | 'get_today', args: object) => {
      const res = await handleRequest(
        {
          ...store,
          authenticate: async () => ({ name: 'Helper', scopes: [scope] }),
        },
        {
          method: 'POST',
          headers: { authorization: 'Bearer good' },
          body: JSON.stringify(rpc('tools/call', { name: 'add_summary', arguments: args })),
        },
      )
      return JSON.parse(res.body)
    }
    expect((await call('get_today', question)).error.code).toBe(-32602)
    expect((await call('add_summary', question)).result.isError).toBe(true)
    expect((await tool('get_today', {})).result).toMatchObject({ decisions: [], summaries: [] })
    expect((await call('add_summary', { text: 'Mail arrived' })).result.structuredContent).toEqual({
      id: 's1',
      date: '2026-10-20',
      source: 'Helper',
    })
  })

  it('keeps private diagnostics out of question errors and logs', async () => {
    const token = 'fictional-diagnostic-token'
    const broken: Store = {
      ...store,
      authenticate: async () => ({ name: 'Helper', scopes: ['get_today', 'add_summary'] }),
      decisions: {
        ...store.decisions,
        async create() {
          throw new Error(token + hashKey(token))
        },
      },
    }
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const res = await handleRequest(broken, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token },
        body: JSON.stringify(rpc('tools/call', { name: 'add_summary', arguments: question })),
      })
      expect(JSON.parse(res.body).result.isError).toBe(true)
      const output = res.body + log.mock.calls.flat().map(String).join(' ')
      expect(output).not.toContain(token)
      expect(output).not.toContain(hashKey(token))
    } finally {
      log.mockRestore()
    }
  })

  it('binds pending questions to the admitted key across same-name agents, revocation and replacement', async () => {
    const keys = ['issuing-token', 'other-token', 'replacement-token']
    const revoked = new Set<string>()
    const authenticate = createKeyAuthenticator(
      {
        async send(command) {
          if (!(command instanceof GetItemCommand)) return {}
          const hash = command.input.Key?.keyHash.S
          const token = keys.find((key) => hashKey(key) === hash)
          if (!token) return {}
          return {
            Item: {
              keyHash: { S: hash! },
              agent: { S: 'Twin' },
              expiresAt: { S: '2026-12-01T00:00:00.000Z' },
              scopes: { SS: ['add_summary', 'get_today'] },
              ...(revoked.has(token) && { revokedAt: { S: new Date().toISOString() } }),
            },
          }
        },
      },
      'fictional-keys',
    )
    const call = async (token: string, name: string, args = {}) => {
      const res = await handleRequest(
        { ...store, authenticate },
        {
          method: 'POST',
          headers: { authorization: 'Bearer ' + token },
          body: JSON.stringify(rpc('tools/call', { name, arguments: args })),
        },
      )
      for (const key of keys) {
        expect(res.body).not.toContain(key)
        expect(res.body).not.toContain(hashKey(key))
      }
      if (res.statusCode === 401) return 'unauthorized'
      return JSON.parse(res.body).result.structuredContent
    }
    const posted = await call(keys[0], 'add_summary', question)
    expect((await call(keys[1], 'get_today')).decisions).toEqual([])
    const other = await call(keys[1], 'add_summary', { ...question, text: 'Another visit?' })
    expect(other.id).not.toBe(posted.id)
    expect((await call(keys[0], 'get_today')).decisions).toEqual([
      {
        id: posted.id,
        requestKey: 'visit_1',
        text: question.text,
        choices,
        expiresAt: '2026-10-21T16:00:00.000Z',
        status: 'pending',
      },
    ])
    revoked.add(keys[0])
    expect(await call(keys[0], 'get_today')).toBe('unauthorized')
    expect(await call(keys[0], 'add_summary', question)).toBe('unauthorized')
    expect((await call(keys[2], 'get_today')).decisions).toEqual([])
  })

  it('returns the saved choice and original label for seven days from answering, even after the deadline', async () => {
    const {
      result: { id },
    } = await tool('add_summary', question)
    const answeredAt = '2026-10-20T17:00:00.000Z'
    decisions.set(id, { ...decisions.get(id)!, choiceId: 'skip', answeredAt, revision: 1 })
    for (const time of ['2026-10-20T17:00:00Z', '2026-10-21T16:00:00Z', '2026-10-27T16:59:59.999Z']) {
      vi.setSystemTime(new Date(time))
      expect((await tool('get_today', {})).result.decisions).toEqual([
        {
          id,
          requestKey: 'visit_1',
          text: question.text,
          choices,
          expiresAt: '2026-10-21T16:00:00.000Z',
          status: 'answered',
          choiceId: 'skip',
          choiceLabel: 'Skip this visit',
          answeredAt,
        },
      ])
    }
    vi.setSystemTime(new Date('2026-10-27T17:00:00Z'))
    expect((await tool('get_today', {})).result.decisions).toEqual([])
  })

  it('reads the same pending question on a new request, separate from ordinary items', async () => {
    const { result } = await tool('add_summary', question)
    expect(result).toMatchObject({ id: expect.any(String) })
    const ordinary = await tool('add_summary', { text: 'Mail arrived' })
    expect(ordinary.result).toEqual({ id: 's1', date: '2026-10-20', source: 'Grokbot' })
    for (let read = 0; read < 2; read++) {
      expect((await tool('get_today', {})).result).toMatchObject({
        summaries: [{ id: 's1', text: 'Mail arrived', source: 'Grokbot' }],
        completedSummaries: [],
        decisions: [
          {
            id: result.id,
            requestKey: 'visit_1',
            text: 'Which visit?',
            choices,
            expiresAt: '2026-10-21T16:00:00.000Z',
            status: 'pending',
          },
        ],
      })
    }
  })
})

describe('add_summary', () => {
  it('marks an item as an update only when the agent says so, and get_today returns it', async () => {
    expect((await tool('add_summary', { text: 'Mail arrived' })).stored).not.toHaveProperty('kind')
    expect((await tool('add_summary', { text: 'No unusual charges.', kind: 'update' })).stored?.kind).toBe('update')
    const [plain, update] = (await tool('get_today', {})).result.summaries
    expect(plain).not.toHaveProperty('kind')
    expect(update).toMatchObject({ text: 'No unusual charges.', kind: 'update' })
  })

  it.each(['', null, 'updates', 'question', true, { kind: 'update' }])(
    'refuses the kind %j without adding it',
    async (kind) => {
      expect((await tool('add_summary', { text: 'x', kind })).error).toMatch(/kind must be "update"/)
      expect((await tool('get_today', {})).result.summaries).toEqual([])
    },
  )

  it('tags the agent, trims, and defaults the date', async () => {
    const { stored } = await tool('add_summary', { text: '  Pay rent  ' })
    expect(stored).toEqual({ date: '2026-10-20', source: 'Grokbot', text: 'Pay rent', links: undefined })
  })

  it('accepts up to 3 links', async () => {
    const { stored } = await tool('add_summary', {
      text: 'Inbox',
      links: [
        { label: ' Open inbox ', url: 'https://mail.google.com' },
        { label: 'Email Sam', url: 'mailto:sam@example.com' },
      ],
    })
    expect(stored?.links).toEqual([
      { label: 'Open inbox', url: 'https://mail.google.com' },
      { label: 'Email Sam', url: 'mailto:sam@example.com' },
    ])
  })

  it.each([
    ['nope', /must be an array/],
    [[{ label: 'x', url: 'javascript:alert(1)' }], /must start with/],
    [[{ label: '', url: 'https://a.b' }], /label is required/],
    [[{ label: 'x'.repeat(31), url: 'https://a.b' }], /at most 30/],
    [Array(4).fill({ label: 'x', url: 'https://a.b' }), /at most 3/],
    [[5], /must be \{label, url\}/],
  ])('rejects links %j', async (links, message) => {
    expect((await tool('add_summary', { text: 'x', links })).error).toMatch(message)
    expect(calls).toHaveLength(0)
  })
})

describe('orders', () => {
  const lamp: Order = {
    id: 'a',
    item: 'Desk lamp',
    store: 'Amazon',
    status: 'shipped',
    eta: '2026-10-22',
    carrier: 'UPS',
    tracking: '1Z9',
    orderNumber: '112-1',
    source: 'Inbox agent',
    statusAt: '2026-10-19T12:00:00.000Z',
    statusBy: 'Inbox agent',
    createdAt: '2026-10-18T12:00:00.000Z',
  }

  it('lists outstanding orders soonest first, flagging late ones, with done ones on request', async () => {
    orders = [
      { id: 'b', item: 'Socks', status: 'ordered' },
      lamp,
      { id: 'c', item: 'Rug', status: 'delayed', eta: '2026-10-18' },
      { id: 'd', item: 'Mug', status: 'arrived', statusAt: '2026-10-19T15:00:00.000Z' },
    ]
    const { result } = await tool('get_orders', {})
    const r = result as { today: string; outstanding: Record<string, unknown>[]; done?: unknown }
    expect(r.today).toBe('2026-10-20')
    expect(r.outstanding.map((o) => o.id)).toEqual(['c', 'a', 'b'])
    expect(r.outstanding[0]).toMatchObject({ late: true, statusLabel: 'Delayed' })
    expect(r.outstanding[1]).toMatchObject({
      item: 'Desk lamp',
      trackingNumber: '1Z9',
      trackingUrl: 'https://www.ups.com/track?tracknum=1Z9',
      addedBy: 'Inbox agent',
      late: false,
    })
    expect(r.done).toBeUndefined()
    const all = (await tool('get_orders', { include_done: true })).result as { done: { id: string }[] }
    expect(all.done.map((o) => o.id)).toEqual(['d'])
    expect((await tool('get_orders', { include_done: 'yes' })).error).toMatch(/include_done/)
  })

  it('adds an order tagged with the agent', async () => {
    const { result, stored } = await tool('add_order', {
      item: ' Desk lamp ',
      store: 'Target',
      status: 'Out for delivery',
      eta: '2026-10-20',
      tracking_number: '9400',
      carrier: 'USPS',
    })
    expect(result).toEqual({ id: 'o1', source: 'Grokbot', status: 'out_for_delivery' })
    expect(stored).toMatchObject({
      item: 'Desk lamp',
      store: 'Target',
      status: 'out_for_delivery',
      eta: '2026-10-20',
      tracking: '9400',
      carrier: 'USPS',
      source: 'Grokbot',
    })
    expect(typeof stored?.statusAt).toBe('string')
    expect(stored?.statusBy).toBe('Grokbot')
  })

  it('refuses an order that is already tracked', async () => {
    orders = [lamp]
    expect((await tool('add_order', { item: 'desk lamp', store: 'amazon', order_number: '112-1' })).error).toMatch(
      /already tracked \(order_id a, shipped\)/,
    )
    expect(calls).toHaveLength(0)
  })

  it.each([
    [{}, /item is required/],
    [{ item: 'x', status: 'lost' }, /status must be one of/],
    [{ item: 'x', eta: 'soon' }, /eta must be a date/],
    [{ item: 'x', eta_latest: '2026-10-22' }, /eta_latest needs eta/],
    [{ item: 'x', tracking_url: 'ftp://x' }, /tracking_url must start/],
  ])('rejects add_order %j', async (args, message) => {
    expect((await tool('add_order', args)).error).toMatch(message)
    expect(calls).toHaveLength(0)
  })

  it('updates only the fields given, clearing ones set to "" or null, and stamps a status change', async () => {
    orders = [lamp]
    const { result, stored } = await tool('update_order', {
      order_id: 'a',
      status: 'delivered',
      carrier: '',
      notes: 'On the porch',
    })
    expect(stored).toMatchObject({ id: 'a' })
    const { fields, statusAt, statusBy } = stored as {
      fields: Record<string, unknown>
      statusAt: string
      statusBy: string
    }
    expect(statusBy).toBe('Grokbot')
    expect(fields).toEqual({
      item: 'Desk lamp',
      store: 'Amazon',
      status: 'arrived',
      eta: '2026-10-22',
      tracking: '1Z9',
      orderNumber: '112-1',
      notes: 'On the porch',
    })
    expect(statusAt).not.toBe(lamp.statusAt)
    expect((result as { order: Record<string, unknown> }).order).toMatchObject({
      status: 'arrived',
      notes: 'On the porch',
      carrier: null,
    })
  })

  it('keeps the status time when the status is unchanged, and clears a window with its date', async () => {
    orders = [{ ...lamp, etaLatest: '2026-10-24' }]
    const { stored } = await tool('update_order', { order_id: 'a', status: 'shipped', eta: null })
    const { fields, statusAt, statusBy } = stored as {
      fields: Record<string, unknown>
      statusAt: string
      statusBy: string
    }
    expect(statusAt).toBe(lamp.statusAt)
    expect(statusBy).toBe('Inbox agent')
    expect(fields.eta).toBeUndefined()
    expect(fields.etaLatest).toBeUndefined()
  })

  it.each([
    [{ order_id: 'zzz', status: 'shipped' }, /No order with that id/],
    [{ order_id: 'a' }, /Nothing to change/],
    [{ order_id: 'a', item: '' }, /item can't be cleared/],
    [{ order_id: 'a', status: null }, /status can't be cleared/],
    [{ order_id: 'a', eta_latest: '2026-10-21' }, /eta_latest can't be before eta/],
    [{ status: 'shipped' }, /order_id is required/],
  ])('rejects update_order %j', async (args, message) => {
    orders = [lamp]
    expect((await tool('update_order', args)).error).toMatch(message)
    expect(calls).toHaveLength(0)
  })
})

describe('add_note', () => {
  it('tags the agent and trims the title and text, keeping line breaks', async () => {
    const { result, stored } = await tool('add_note', {
      title: '  Wifi  ',
      text: '  Network: Home\nPassword on the router  ',
    })
    expect(stored).toEqual({ title: 'Wifi', text: 'Network: Home\nPassword on the router', source: 'Grokbot' })
    expect(result).toEqual({ id: 'n1', source: 'Grokbot' })
  })

  it('makes the title optional', async () => {
    const { stored } = await tool('add_note', { text: 'Gate code 4512', title: '  ' })
    expect(stored).toEqual({ title: undefined, text: 'Gate code 4512', source: 'Grokbot' })
  })

  it.each([
    [{}, /text is required/],
    [{ text: '   ' }, /text is required/],
    [{ text: 5 }, /text must be a string/],
    [{ text: 'x', title: 5 }, /title must be a string/],
    [{ text: 'x'.repeat(5001) }, /at most 5000/],
    [{ text: 'x', title: 'x'.repeat(201) }, /at most 200/],
  ])('rejects %j', async (args, message) => {
    expect((await tool('add_note', args)).error).toMatch(message)
    expect(calls).toHaveLength(0)
  })
})

describe('research', () => {
  it('lists notes waiting for research, oldest first, without done ones or ones made into tasks', async () => {
    notes = [
      { id: 'b', text: 'Best heat pump for a cold climate?', research: true, createdAt: '2026-11-12T10:00:00Z' },
      {
        id: 'a',
        title: 'Tires',
        text: 'Winter tires worth it?',
        source: 'Inbox agent',
        research: true,
        createdAt: '2026-11-10T10:00:00Z',
      },
      { id: 'c', text: 'done', research: true, findings: 'x', createdAt: '2026-11-01T10:00:00Z' },
      { id: 'd', text: 'task', research: true, taskId: 't1', createdAt: '2026-11-01T10:00:00Z' },
      { id: 'e', text: 'off', createdAt: '2026-11-01T10:00:00Z' },
    ]
    const { result } = await tool('get_research_requests', {})
    expect(result).toEqual({
      notes: [
        {
          id: 'a',
          title: 'Tires',
          text: 'Winter tires worth it?',
          addedBy: 'Inbox agent',
          createdAt: '2026-11-10T10:00:00Z',
        },
        {
          id: 'b',
          title: null,
          text: 'Best heat pump for a cold climate?',
          addedBy: 'user',
          createdAt: '2026-11-12T10:00:00Z',
        },
      ],
      followUps: [],
    })
  })

  it('lists unanswered follow-up questions, oldest first, with the note, findings and earlier answers', async () => {
    notes = [
      // Research switched off after the findings came back: questions about them still count.
      {
        id: 'tires',
        title: 'Tires',
        text: 'Winter tires?',
        findings: 'All-seasons are fine.',
        researchSource: 'Researcher',
      },
      { id: 'pump', text: 'Heat pump?', research: true, findings: 'Yes.' },
      { id: 'task', text: 'x', research: true, findings: 'y', taskId: 't1' },
    ]
    followUps = [
      { id: 'f3', noteId: 'tires', question: 'What about studded ones?', createdAt: '2026-11-12T10:00:00Z' },
      {
        id: 'f1',
        noteId: 'tires',
        question: 'All-weather?',
        answer: 'Mostly.',
        answeredBy: 'Researcher',
        createdAt: '2026-11-10T10:00:00Z',
      },
      { id: 'f2', noteId: 'pump', question: 'Rebates?', createdAt: '2026-11-11T10:00:00Z' },
      { id: 'f4', noteId: 'task', question: 'Gone?', createdAt: '2026-11-09T10:00:00Z' },
      { id: 'f5', noteId: 'deleted', question: 'Gone too?', createdAt: '2026-11-09T10:00:00Z' },
    ]
    const { result } = await tool('get_research_requests', {})
    expect(result.followUps).toEqual([
      {
        id: 'f2',
        noteId: 'pump',
        question: 'Rebates?',
        askedAt: '2026-11-11T10:00:00Z',
        note: { title: null, text: 'Heat pump?', findings: 'Yes.', findingsBy: null },
        earlier: [],
      },
      {
        id: 'f3',
        noteId: 'tires',
        question: 'What about studded ones?',
        askedAt: '2026-11-12T10:00:00Z',
        note: { title: 'Tires', text: 'Winter tires?', findings: 'All-seasons are fine.', findingsBy: 'Researcher' },
        earlier: [{ question: 'All-weather?', answer: 'Mostly.', answeredBy: 'Researcher' }],
      },
    ])
  })

  it('answers a follow-up question without touching the findings', async () => {
    notes = [{ id: 'a', text: 'Winter tires?', findings: 'Fine.' }]
    followUps = [{ id: 'f1', noteId: 'a', question: 'Studded?' }]
    const { result, stored } = await tool('post_research', {
      note_id: 'a',
      follow_up_id: 'f1',
      findings: '  Not needed.  ',
    })
    expect(stored).toEqual({ id: 'f1', answer: 'Not needed.', source: 'Grokbot' })
    expect(result).toEqual({ id: 'a', followUpId: 'f1', source: 'Grokbot' })
    expect(calls).toHaveLength(0)
  })

  it.each([
    [{ note_id: 'a', follow_up_id: 'missing', findings: 'x' }, /No follow-up question/],
    [{ note_id: 'b', follow_up_id: 'f1', findings: 'x' }, /about another note \(note_id a\)/],
    [{ note_id: 'task', follow_up_id: 'f2', findings: 'x' }, /made into a task/],
    [{ note_id: 'a', follow_up_id: 'f1' }, /findings is required/],
  ])('refuses the answer %j', async (args, message) => {
    notes = [
      { id: 'a', text: 'x', findings: 'y' },
      { id: 'b', text: 'x', findings: 'y' },
      { id: 'task', text: 'x', findings: 'y', taskId: 't1' },
    ]
    followUps = [
      { id: 'f1', noteId: 'a', question: 'q' },
      { id: 'f2', noteId: 'task', question: 'q' },
    ]
    expect((await tool('post_research', args)).error).toMatch(message)
    expect(calls).toHaveLength(0)
  })

  it('posts trimmed findings tagged with the agent', async () => {
    notes = [{ id: 'a', text: 'Winter tires?', research: true }]
    const { result, stored } = await tool('post_research', {
      note_id: 'a',
      findings: '  Yes, below 45°F.\nhttps://example.com  ',
    })
    expect(stored).toEqual({ id: 'a', findings: 'Yes, below 45°F.\nhttps://example.com', source: 'Grokbot' })
    expect(result).toEqual({ id: 'a', source: 'Grokbot' })
  })

  it.each([
    [{ note_id: 'a' }, /findings is required/],
    [{ findings: 'x' }, /note_id is required/],
    [{ note_id: 'a', findings: 'x'.repeat(20001) }, /at most 20000/],
    [{ note_id: 'missing', findings: 'x' }, /No note/],
    [{ note_id: 'off', findings: 'x' }, /doesn't ask for research/],
    [{ note_id: 'task', findings: 'x' }, /made into a task/],
  ])('refuses %j', async (args, message) => {
    notes = [
      { id: 'a', text: 'x', research: true },
      { id: 'off', text: 'x' },
      { id: 'task', text: 'x', research: true, taskId: 't1' },
    ]
    expect((await tool('post_research', args)).error).toMatch(message)
    expect(calls).toHaveLength(0)
  })
})

describe('add_task', () => {
  it('passes the options through', async () => {
    const { stored } = await tool('add_task', { title: 'Call plumber', due: '2026-10-22', note: '2 quotes' })
    expect(stored).toEqual({
      title: 'Call plumber',
      due: '2026-10-22',
      note: '2 quotes',
      description: undefined,
      priority: undefined,
      source: 'Grokbot',
    })
    expect((await tool('add_task', { title: 'Urgent', priority: 'high' })).stored?.priority).toBe('high')
  })

  it('takes notes, also under their older name description', async () => {
    expect((await tool('add_task', { title: 'Fix gate', notes: 'Hinge screws, 2 inch' })).stored?.description).toBe(
      'Hinge screws, 2 inch',
    )
    expect((await tool('add_task', { title: 'Fix gate', description: 'Old name' })).stored?.description).toBe(
      'Old name',
    )
    expect((await tool('add_task', { title: 'x', notes: 'n'.repeat(2001) })).error).toMatch(/notes/)
  })

  it('takes a due time and a reminder', async () => {
    let t = (await tool('add_task', { title: 'Rent', due: '2026-10-23', due_time: '17:00', remind_minutes_before: 30 }))
      .stored
    expect([t?.dueTime, t?.remindBefore, t?.remindAt]).toEqual(['17:00', 30, undefined])
    t = (await tool('add_task', { title: 'Pills', due: '2026-10-23', due_time: '21:00', remind_at: '20:30' })).stored
    expect([t?.dueTime, t?.remindBefore, t?.remindAt]).toEqual(['21:00', undefined, '20:30'])
    t = (await tool('add_task', { title: 'Call', due: '2026-10-23', due_time: '09:15' })).stored
    expect([t?.dueTime, t?.remindBefore]).toEqual(['09:15', undefined])
  })

  it.each([
    [{ due: '2026-10-23', due_time: '5pm' }, /HH:MM/],
    [{ due_time: '17:00' }, /needs due/],
    [{ due: '2026-10-23', remind_minutes_before: 15 }, /needs due_time/],
    [{ due: '2026-10-23', due_time: '17:00', remind_minutes_before: 15, remind_at: '08:00' }, /not both/],
    [{ due: '2026-10-23', due_time: '17:00', remind_minutes_before: -5 }, /whole number/],
    [{ due: '2026-10-23', due_time: '17:00', remind_minutes_before: 1.5 }, /whole number/],
    [{ due: '2026-10-23', due_time: '17:00', remind_at: '8am' }, /remind_at must be/],
  ])('rejects a bad time or reminder %#', async (args, message) => {
    expect((await tool('add_task', { title: 'x', ...args })).error).toMatch(message)
  })

  it('takes a category, tidied and matched to an existing spelling', async () => {
    let r = await tool('add_task', { title: 'Fix gutter', category: '  home ' })
    expect(r.stored?.category).toBe('Home')
    expect(r.result).toEqual({ id: 't1', source: 'Grokbot', category: 'Home' })
    r = await tool('add_task', { title: 'Book flights', category: 'Travel   plans' })
    expect(r.stored?.category).toBe('Travel plans')
    expect((await tool('add_task', { title: 'No category', category: '' })).stored?.category).toBeUndefined()
    expect((await tool('add_task', { title: 'x', category: 'c'.repeat(41) })).error).toMatch(/category/)
  })

  it('adds a task already waiting on someone, with a follow-up day', async () => {
    const r = await tool('add_task', { title: 'Fence quote', waiting_on: '  Ace   Fencing ', follow_up: '2026-10-27' })
    expect([r.stored?.waitingOn, r.stored?.followUp]).toEqual(['Ace Fencing', '2026-10-27'])
    expect(r.result).toEqual({ id: 't1', source: 'Grokbot', waitingOn: 'Ace Fencing' })
    expect((await tool('add_task', { title: 'x', follow_up: '2026-10-27' })).error).toMatch(/needs waiting_on/)
    expect((await tool('add_task', { title: 'x', waiting_on: 'Mike', follow_up: 'soon' })).error).toMatch(/follow_up/)
    expect((await tool('add_task', { title: 'x', waiting_on: 'm'.repeat(61) })).error).toMatch(/waiting_on/)
  })

  it.each([
    [{}],
    [{ title: '' }],
    [{ title: 'x', due: '2026-13-40' }],
    [{ title: 'x', due: 'tomorrow' }],
    [{ title: 5 }],
    [{ title: 'x'.repeat(201) }],
    [{ title: 'x', priority: 'urgent' }],
  ])('reports bad input %j as a tool error', async (args) => {
    expect((await tool('add_task', args)).error).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('takes a repeat rule in English or RRULE, pinned to the due date', async () => {
    let t = (await tool('add_task', { title: 'Water', repeat: 'every week', due: '2026-10-22' })).stored // a Thursday
    expect([t?.repeat, t?.repeatFrom, t?.due]).toEqual(['FREQ=WEEKLY;BYDAY=TH', 'due', '2026-10-22'])
    t = (await tool('add_task', { title: 'Rent', repeat: 'FREQ=MONTHLY;BYDAY=-1FR' })).stored
    expect(t?.due).toBe('2026-10-30') // the first last-Friday from today (Oct 20)
    t = (await tool('add_task', { title: 'Oil', repeat: 'every 3 months', repeat_from: 'done' })).stored
    expect([t?.repeat, t?.repeatFrom, t?.due]).toEqual(['FREQ=MONTHLY;INTERVAL=3', 'done', '2026-10-20'])
  })

  it('counts a repeat_from done rule with a day in it from the completion day', async () => {
    const t = (
      await tool('add_task', { title: 'Mow', repeat: 'every week on monday', repeat_from: 'done', due: '2026-10-26' })
    ).stored
    expect([t?.repeat, t?.repeatFrom]).toEqual(['FREQ=WEEKLY;BYDAY=MO', 'done'])
    // Completed early, on Sat Oct 24: back a week later, not on Mon Oct 26
    expect(nextOf(t as unknown as Task, '2026-10-24')?.due).toBe('2026-10-31')
  })

  it.each([
    ['weekly', 'FREQ=WEEKLY;BYDAY=TH'],
    ['every other week', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH'],
    ['every fortnight', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH'],
  ])('takes the common wording %j', async (repeat, rule) => {
    const t = (await tool('add_task', { title: 'Water', repeat, due: '2026-10-22' })).stored // a Thursday
    expect(t?.repeat).toBe(rule)
  })

  it.each([
    [{ repeat: 'whenever' }, /repeat: Couldn't understand/],
    [{ repeat: 'every quarter' }, /repeat: Couldn't understand “every quarter”/],
    [{ repeat: 'every 2nd tuesday' }, /repeat: Couldn't understand/],
    [{ repeat: 'FREQ=HOURLY' }, /daily, weekly, monthly or yearly/],
    [{ repeat: 'every day', repeat_from: 'later' }, /repeat_from must be/],
    [{ repeat_from: 'done' }, /needs repeat/],
    [{ repeat: 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30' }, /never happens/],
  ])('rejects repeat %j', async (args, message) => {
    expect((await tool('add_task', { title: 'x', ...args })).error).toMatch(message)
  })
})

describe('get_today', () => {
  it('defaults to today', async () => {
    const res = JSON.parse((await post(rpc('tools/call', { name: 'get_today', arguments: {} }))).body).result
    expect(res.structuredContent.date).toBe('2026-10-20')
    expect(res.content[0].type).toBe('text')
  })
})

describe('publish_briefing', () => {
  const page =
    '<!doctype html><html><head><title>\n  News &mdash; Evening &amp; more &#8212; Oct. 21\n</title></head><body>hi</body></html>'

  it('takes the title from <title>, entities decoded', async () => {
    const { result, stored } = await tool('publish_briefing', { html: page, category: 'news' })
    expect(result).toEqual({ id: 'b1', title: 'News — Evening & more — Oct. 21', category: 'news', replaced: false })
    expect(stored).toMatchObject({ source: 'Grokbot', category: 'news', key: undefined })
  })

  it('prefers an explicit title and passes the key on', async () => {
    const { result, stored } = await tool('publish_briefing', {
      html: page,
      title: ' X Trends ',
      key: 'x-2145',
      category: 'social',
    })
    expect(result).toEqual({ id: 'b1', title: 'X Trends', category: 'social', replaced: true })
    expect(stored?.key).toBe('x-2145')
    expect(htmlTitle('<p>no title</p>')).toBeUndefined()
    expect((await tool('publish_briefing', { html: '<p>no title</p>', category: 'film' })).result?.title).toBe(
      'Briefing',
    )
  })

  it('takes the category in any case and lists the choices when it is missing or unknown', async () => {
    expect((await tool('publish_briefing', { html: page, category: ' Personal ' })).stored?.category).toBe('personal')
    for (const category of [undefined, 'sports', 5]) {
      expect((await tool('publish_briefing', { html: page, category })).error).toMatch(
        /category is required: one of news, film, social, personal/,
      )
    }
  })

  it.each([
    [{ category: 'news' }],
    [{ html: '   ', category: 'news' }],
    [{ html: 5, category: 'news' }],
    [{ html: 'é'.repeat(175_001), category: 'news' }],
    [{ html: '<p>x</p>', key: 'k'.repeat(101), category: 'news' }],
  ])('rejects %#', async (args) => {
    expect((await tool('publish_briefing', args)).error).toBeTruthy()
  })

  it('says how big a page is when it is too big', async () => {
    expect((await tool('publish_briefing', { html: 'x'.repeat(400_000), category: 'news' })).error).toMatch(
      /400 KB; the limit is 350 KB/,
    )
  })
})

describe('House tools', () => {
  it('creates and reads a House job and reports invalid fields', async () => {
    const added = await tool('add_house', { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly' })
    expect(added.result).toMatchObject({ job: { title: 'Filter', maintenanceArea: 'HVAC' } })
    expect((await tool('get_house', {})).result).toMatchObject({ jobs: [{ current: { title: 'Filter' } }] })
    expect((await tool('add_house', { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Daily' })).error).toMatch(
      /frequency/,
    )
  })

  it('saves normalized tags, replaces the list and keeps it when omitted', async () => {
    const added = await tool('add_house', {
      title: 'Filter',
      area: 'HVAC',
      who: 'DIY',
      frequency: 'Monthly',
      tags: ['  Air   quality ', 'Indoor', 'air QUALITY', '  '],
      last_done: '2026-09-20',
    })
    const original = ['Air quality', 'Indoor']
    expect(added.result).toMatchObject({ job: { maintenanceTags: original } })
    const { id } = added.result.job
    expect((await tool('get_house', {})).result).toMatchObject({
      jobs: [{ current: { maintenanceTags: original }, history: [{ maintenanceTags: original }] }],
    })

    const tags = ['Indoor', 'Buy filters']
    expect(
      (await tool('update_house', { id, tags: ['Indoor', ' Buy   filters ', 'INDOOR', ''] })).result,
    ).toMatchObject({ job: { current: { maintenanceTags: tags } } })
    await tool('update_house', { id, notes: 'Check size' })
    expect((await tool('get_house', { within_days: 0 })).result).toMatchObject({
      jobs: [{ current: { notes: 'Check size', maintenanceTags: tags }, history: [{ maintenanceTags: original }] }],
    })
  })

  it('carries tags forward on completion and clears only the current occurrence', async () => {
    const added = await tool('add_house', {
      title: 'Gutters',
      area: 'Roof',
      who: 'DIY',
      frequency: 'Yearly',
      due: '2026-10-20',
    })
    expect(added.result.job).not.toHaveProperty('maintenanceTags')
    const { id } = added.result.job
    const tags = ['Outdoor']
    await tool('update_house', { id, tags })
    const completed = await tool('house_action', { id, action: 'complete' })
    expect(completed.result).toMatchObject({ job: { current: { due: '2027-10-20', maintenanceTags: tags } } })
    const next = completed.result.job.current.id
    const history = structuredClone(houseRows.get(id))
    expect((await tool('update_house', { id: next, tags: [] })).result).toMatchObject({
      job: { current: { maintenanceTags: [] } },
    })
    expect((await tool('get_house', {})).result).toMatchObject({
      jobs: [{ current: { id: next, maintenanceTags: [] }, history: [{ id, maintenanceTags: tags }] }],
    })
    expect(houseRows.get(id)).toEqual(history)
  })

  it('rejects malformed tags before writing any part of a job or its history', async () => {
    const job = { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly' }
    const added = await tool('add_house', { ...job, tags: ['Keep'] })
    const before = structuredClone(houseRows)
    for (const tags of [null, 'Indoor', 1, {}, ['Indoor', null], [false], [1], [[]], [{}]]) {
      const fields = { tags, last_done: '2026-09-20' }
      expect((await tool('add_house', { ...job, ...fields })).error).toMatch(/tags must be an array of strings/)
      expect((await tool('update_house', { id: added.result.job.id, title: 'Changed', ...fields })).error).toMatch(
        /tags must be an array of strings/,
      )
      expect(houseRows).toEqual(before)
    }
  })

  it('postpones a job by days or to a date and says whether a booking was cleared', async () => {
    const added = await tool('add_house', {
      title: 'Filter',
      area: 'HVAC',
      who: 'DIY',
      frequency: 'Monthly',
      due: '2026-11-20',
    })
    const id = (added.result as { job: { id: string } }).job.id
    expect((await tool('postpone_house', { id, days: 14 })).result).toMatchObject({
      job: { current: { due: '2026-12-04' } },
      booking_cleared: false,
    })
    expect((await tool('postpone_house', { days: 1 })).error).toMatch(/id/)
  })

  it("changes a job's DIY / Pro label through update_house with the existing permission", async () => {
    const added = await tool('add_house', { title: 'Gutters', area: 'Gutters', who: 'DIY', frequency: 'Yearly' })
    const id = (added.result as { job: { id: string } }).job.id
    const updater: Store = {
      ...store,
      authenticate: async () => ({ name: 'Helper', scopes: ['get_house', 'update_house'] }),
    }
    const response = await handleRequest(updater, {
      method: 'POST',
      headers: { authorization: 'Bearer good' },
      body: JSON.stringify(rpc('tools/call', { name: 'update_house', arguments: { id, who: 'Pro' } })),
    })
    expect(JSON.parse(response.body).result.isError).toBeFalsy()
    expect(houseRows.get(id)?.maintenanceWho).toBe('Pro')
  })

  it('lets an existing House key create and edit tags and read them with within_days', async () => {
    const older: Store = {
      ...store,
      authenticate: async () => ({
        name: 'House agent',
        scopes: ['get_house', 'add_house', 'update_house', 'house_action'],
      }),
    }
    const call = async (name: string, args: Record<string, unknown>) => {
      const res = await handleRequest(older, {
        method: 'POST',
        headers: { authorization: 'Bearer good' },
        body: JSON.stringify(rpc('tools/call', { name, arguments: args })),
      })
      return JSON.parse(res.body).result.structuredContent
    }
    const { job } = await call('add_house', {
      title: 'Filter',
      area: 'HVAC',
      who: 'DIY',
      frequency: 'Monthly',
      due: '2026-10-20',
      tags: ['Indoor'],
    })
    expect(job.maintenanceTags).toEqual(['Indoor'])
    await call('update_house', { id: job.id, tags: ['Air quality'] })
    expect(await call('get_house', { within_days: 7 })).toMatchObject({
      jobs: [{ status: 'due_today', daysUntilDue: 0, current: { maintenanceTags: ['Air quality'] } }],
    })
  })

  it('accepts empty and blank-only tag lists on creation', async () => {
    for (const tags of [[], [' ', '\t']]) {
      const added = await tool('add_house', { title: 'Filter', area: 'HVAC', who: 'DIY', frequency: 'Monthly', tags })
      expect(houseRows.get(added.result.job.id)?.maintenanceTags).toEqual([])
    }
  })

  it('passes tags to an undated successor and refuses tag edits while archived', async () => {
    const tags = ['Outdoor']
    const added = await tool('add_house', {
      title: 'Stain deck',
      area: 'Deck',
      who: 'DIY',
      frequency: 'Every few years',
      tags,
    })
    const { id } = added.result.job
    const completed = await tool('house_action', { id, action: 'complete' })
    expect(completed.result).toMatchObject({
      job: { current: { due: null, maintenanceTags: tags }, history: [{ id, maintenanceTags: tags }] },
    })
    await tool('house_action', { id, action: 'archive' })
    const before = structuredClone(houseRows)
    expect((await tool('update_house', { id, tags: [] })).error).toMatch(/restore/i)
    expect(houseRows).toEqual(before)
  })
})

describe('Home profile tools', () => {
  const fact = (id: string, label: string, value: string, area: string, source?: string) =>
    factRows.set(id, { id, label, value, area, source })

  it('reads every Home fact grouped by area, with who added it', async () => {
    fact('a', 'Furnace filter size', '16×25×1', 'Heating & cooling')
    fact('b', 'Water heater model', 'Rheem XE50', 'Plumbing', 'Grokbot')
    fact('c', 'Air handler', 'Carrier', 'Heating & cooling')
    expect((await tool('get_home_profile', {})).result).toEqual({
      areas: [
        {
          area: 'Heating & cooling',
          facts: [
            { id: 'c', label: 'Air handler', value: 'Carrier', area: 'Heating & cooling', addedBy: 'user' },
            { id: 'a', label: 'Furnace filter size', value: '16×25×1', area: 'Heating & cooling', addedBy: 'user' },
          ],
        },
        {
          area: 'Plumbing',
          facts: [{ id: 'b', label: 'Water heater model', value: 'Rheem XE50', area: 'Plumbing', addedBy: 'Grokbot' }],
        },
      ],
      vendors: [],
    })
    expect((await tool('get_home_profile', { area: 'Plumbing' })).error).toBe('Unknown field: area')
  })

  it("adds a fact tagged with the agent, in a Job area's spelling", async () => {
    await tool('add_house', { title: 'Filter', area: 'Heating & cooling', who: 'DIY', frequency: 'Monthly' })
    const added = await tool('save_home_fact', {
      label: ' Furnace filter size ',
      value: '16×25×1',
      area: 'heating & COOLING',
    })
    expect(added.result).toEqual({
      fact: { id: 'f1', label: 'Furnace filter size', value: '16×25×1', area: 'Heating & cooling', addedBy: 'Grokbot' },
    })
    expect(factRows.get('f1')).toMatchObject({
      label: 'Furnace filter size',
      area: 'Heating & cooling',
      source: 'Grokbot',
    })
  })

  it('edits only the given fields of a fact by id, keeping who added it', async () => {
    fact('a', 'Furnace filter size', '16×25×1', 'Heating & cooling', 'Grokbot')
    expect((await tool('save_home_fact', { id: 'a', value: '16×25×4' })).result).toEqual({
      fact: { id: 'a', label: 'Furnace filter size', value: '16×25×4', area: 'Heating & cooling', addedBy: 'Grokbot' },
    })
    expect(factRows.get('a')).toMatchObject({ value: '16×25×4', source: 'Grokbot' })
    expect((await tool('save_home_fact', { id: 'a', label: 'furnace FILTER size' })).result).toMatchObject({
      fact: { label: 'furnace FILTER size' },
    })
  })

  it('removes a fact by id', async () => {
    fact('a', 'Fireplace', 'Yes', 'Fireplace & chimney')
    expect((await tool('save_home_fact', { id: 'a', remove: true })).result).toEqual({
      removed: { id: 'a', label: 'Fireplace', area: 'Fireplace & chimney' },
    })
    expect(factRows.has('a')).toBe(false)
  })

  it('refuses bad or missing fields, an unknown id or argument, and a duplicate (naming the existing id)', async () => {
    fact('a', 'Furnace filter size', '16×25×1', 'Heating & cooling')
    fact('b', 'Fireplace', 'Yes', 'Fireplace & chimney')
    const refused = async (args: Record<string, unknown>) => (await tool('save_home_fact', args)).error
    expect(await refused({ label: 'Water heater model', area: 'Plumbing' })).toBe('value is required')
    expect(await refused({ label: 'Water heater model', value: 50, area: 'Plumbing' })).toBe('value must be a string')
    expect(await refused({ label: 'x'.repeat(201), value: 'Rheem', area: 'Plumbing' })).toBe(
      'label must be at most 200 characters',
    )
    expect(await refused({ id: 'a', label: '' })).toBe('label is required')
    expect(await refused({ id: 'a', area: null })).toBe('area is required')
    expect(await refused({ id: 'a' })).toBe('Nothing to change: pass label, value or area, or remove: true')
    expect(await refused({ id: 7, value: 'x' })).toBe('id must be a string')
    expect(await refused({ id: 'zzz', value: 'x' })).toBe(
      'No Home fact with id zzz. Read get_home_profile for the ids.',
    )
    expect(await refused({ id: 'zzz', remove: true })).toBe(
      'No Home fact with id zzz. Read get_home_profile for the ids.',
    )
    expect(await refused({ remove: true })).toBe('remove needs the id of the fact to remove')
    expect(await refused({ id: 'b', remove: true, value: 'No' })).toBe('remove takes only id')
    expect(await refused({ id: 'b', remove: 'yes' })).toBe('remove must be true; leave it out to add or edit')
    expect(await refused({ label: 'Gas', value: 'Yes', area: 'Kitchen', notes: 'x' })).toBe('Unknown field: notes')
    const duplicate =
      'Heating & cooling already has “Furnace filter size” (id a). Use save_home_fact with id a to change it.'
    expect(await refused({ label: 'furnace filter SIZE', value: '20×25×1', area: 'heating & cooling' })).toBe(duplicate)
    expect(await refused({ id: 'b', label: 'Furnace filter size', area: 'Heating & cooling' })).toBe(duplicate)
    expect(factRows.size).toBe(2)
    expect(factRows.get('b')).toMatchObject({ label: 'Fireplace', value: 'Yes' })
  })
})

describe('Vendor tools', () => {
  const vendor = (id: string, name: string, more: Partial<Vendor> = {}) => vendorRows.set(id, { id, name, ...more })
  const job = async (title: string, more: Record<string, unknown> = {}) =>
    (
      (await tool('add_house', { title, area: 'Yard', who: 'Pro', frequency: 'Yearly', due: '2026-11-01', ...more }))
        .result as { job: { id: string } }
    ).job.id

  it('edits only the given fields by id, clears one with "" or null, and keeps who added it', async () => {
    vendor('a', 'Lawn Doctor', {
      phone: '555-123-4567',
      email: 'lawn@example.com',
      services: 'Lawn care',
      source: 'Grokbot',
    })
    expect((await tool('save_vendor', { id: 'a', notes: 'Ask for Sam', email: null, services: '' })).result).toEqual({
      vendor: {
        id: 'a',
        name: 'Lawn Doctor',
        phone: '555-123-4567',
        email: null,
        services: null,
        notes: 'Ask for Sam',
        addedBy: 'Grokbot',
        jobs: [],
      },
    })
    expect(vendorRows.get('a')).toEqual({
      id: 'a',
      name: 'Lawn Doctor',
      phone: '555-123-4567',
      notes: 'Ask for Sam',
      source: 'Grokbot',
    })
    expect((await tool('save_vendor', { id: 'a', name: 'lawn DOCTOR' })).result).toMatchObject({
      vendor: { name: 'lawn DOCTOR' },
    })
  })

  it('sets and clears the usual Vendor of listed jobs in the same call', async () => {
    vendor('b', 'Green Thumb')
    const aerate = await job('Aerate', { due: '2026-10-01' })
    await tool('house_action', { id: aerate, action: 'complete', completed_on: '2026-10-01' })
    const aerateNow = [...houseRows.values()].find((t) => t.maintenanceId === aerate && !t.done)!.id
    const seed = await job('Seed')
    const mulch = await job('Mulch')
    houseRows.set(mulch, { ...houseRows.get(mulch)!, usualVendorId: 'b' })
    const added = await tool('save_vendor', { name: 'Lawn Doctor', usual_for: [aerateNow, seed, mulch] })
    expect(added.result).toMatchObject({
      vendor: {
        id: 'v1',
        jobs: [
          { id: aerate, title: 'Aerate', archived: false },
          { id: mulch, title: 'Mulch', archived: false },
          { id: seed, title: 'Seed', archived: false },
        ],
      },
    })
    expect(houseRows.get(aerateNow)?.usualVendorId).toBe('v1')
    expect(houseRows.get(mulch)?.usualVendorId).toBe('v1')
    // Clearing a job that uses another Vendor leaves it alone.
    houseRows.set(mulch, { ...houseRows.get(mulch)!, usualVendorId: 'b' })
    const edited = await tool('save_vendor', { id: 'v1', clear_usual_for: [seed, mulch] })
    expect(edited.result).toMatchObject({ vendor: { id: 'v1', jobs: [{ id: aerate }] } })
    expect(houseRows.get(seed)?.usualVendorId).toBeUndefined()
    expect(houseRows.get(mulch)?.usualVendorId).toBe('b')
  })

  it('refuses an unknown or archived job by name before saving anything', async () => {
    vendor('a', 'Lawn Doctor')
    const seed = await job('Seed')
    const old = await job('Old hedge')
    await tool('house_action', { id: old, action: 'archive' })
    expect((await tool('save_vendor', { name: 'Green Thumb', usual_for: [seed, 'nope'] })).error).toBe(
      'No House job with id nope. Read get_house for the ids.',
    )
    expect((await tool('save_vendor', { id: 'a', usual_for: [seed, old] })).error).toBe(
      `“Old hedge” (id ${old}) is archived. Use house_action restore before changing its usual Vendor.`,
    )
    expect((await tool('save_vendor', { id: 'a', clear_usual_for: [old] })).error).toMatch(/“Old hedge”.*archived/)
    expect((await tool('save_vendor', { id: 'a', usual_for: [seed], clear_usual_for: [seed] })).error).toBe(
      `Job ${seed} is in both usual_for and clear_usual_for`,
    )
    expect((await tool('save_vendor', { id: 'a', usual_for: seed })).error).toBe('usual_for must be a list of job ids')
    expect((await tool('save_vendor', { id: 'a', remove: true, usual_for: [seed] })).error).toBe('remove takes only id')
    expect(vendorRows.size).toBe(1)
    expect(houseRows.get(seed)?.usualVendorId).toBeUndefined()
  })

  it('refuses bad or missing fields, an unknown id or argument, and a duplicate name (naming the existing id)', async () => {
    vendor('a', 'Lawn Doctor', { phone: '555-123-4567' })
    vendor('b', 'Green Thumb')
    const refused = async (args: Record<string, unknown>) => (await tool('save_vendor', args)).error
    expect(await refused({ phone: '555-000-1111' })).toBe('name is required')
    expect(await refused({ name: 5 })).toBe('name must be a string')
    expect(await refused({ name: 'x'.repeat(201) })).toBe('name must be at most 200 characters')
    expect(await refused({ name: 'Roof Pros', phone: 'call me' })).toBe(
      'phone should be a phone number, like (555) 123-4567',
    )
    expect(await refused({ name: 'Roof Pros', email: 'roofpros' })).toBe('email should look like name@example.com')
    expect(await refused({ id: 'a', name: null })).toBe('name is required')
    expect(await refused({ id: 'a' })).toBe(
      'Nothing to change: pass name, phone, email, services, notes, usual_for or clear_usual_for, or remove: true',
    )
    expect(await refused({ id: 7, name: 'x' })).toBe('id must be a string')
    expect(await refused({ id: 'zzz', notes: 'x' })).toBe('No Vendor with id zzz. Read get_home_profile for the ids.')
    expect(await refused({ id: 'zzz', remove: true })).toBe('No Vendor with id zzz. Read get_home_profile for the ids.')
    expect(await refused({ remove: true })).toBe('remove needs the id of the Vendor to remove')
    expect(await refused({ id: 'b', remove: true, notes: 'x' })).toBe('remove takes only id')
    expect(await refused({ id: 'b', remove: 'yes' })).toBe('remove must be true; leave it out to add or edit')
    expect(await refused({ name: 'Roof Pros', website: 'x' })).toBe('Unknown field: website')
    const duplicate = 'Lawn Doctor is already in your Vendors (id a). Use save_vendor with id a to change it.'
    expect(await refused({ name: ' lawn DOCTOR ' })).toBe(duplicate)
    expect(await refused({ id: 'b', name: 'Lawn doctor' })).toBe(duplicate)
    expect(vendorRows.size).toBe(2)
    expect(vendorRows.get('b')).toEqual({ id: 'b', name: 'Green Thumb' })
  })

  it('lists Vendors in get_home_profile for a key made before Vendors existed', async () => {
    vendor('a', 'Lawn Doctor')
    const older: Store = {
      ...store,
      authenticate: async () => ({ name: 'House agent', scopes: ['get_house', 'get_home_profile', 'save_home_fact'] }),
    }
    const res = await handleRequest(older, {
      method: 'POST',
      headers: { authorization: 'Bearer good' },
      body: JSON.stringify(rpc('tools/call', { name: 'get_home_profile', arguments: {} })),
    })
    expect(JSON.parse(res.body).result.structuredContent.vendors).toMatchObject([{ id: 'a' }])
  })

  it("shows each job's usual Vendor in get_house, for a key made before Vendors existed", async () => {
    vendor('a', 'Lawn Doctor', { phone: '555-123-4567', email: 'lawn@example.com' })
    const aerate = await job('Aerate')
    const seed = await job('Seed')
    const gone = await job('Mulch')
    houseRows.set(aerate, { ...houseRows.get(aerate)!, usualVendorId: 'a' })
    houseRows.set(gone, { ...houseRows.get(gone)!, usualVendorId: 'removed' })
    const older: Store = {
      ...store,
      authenticate: async () => ({
        name: 'House agent',
        scopes: ['get_house', 'add_house', 'update_house', 'house_action'],
      }),
    }
    const res = await handleRequest(older, {
      method: 'POST',
      headers: { authorization: 'Bearer good' },
      body: JSON.stringify(rpc('tools/call', { name: 'get_house', arguments: {} })),
    })
    const jobs = JSON.parse(res.body).result.structuredContent.jobs as { id: string; usualVendor: unknown }[]
    expect(Object.fromEntries(jobs.map((j) => [j.id, j.usualVendor]))).toEqual({
      [aerate]: { id: 'a', name: 'Lawn Doctor', phone: '555-123-4567' },
      [seed]: null,
      [gone]: null,
    })
    expect((await tool('update_house', { id: aerate, notes: 'Front and back' })).result).toMatchObject({
      job: { usualVendor: { id: 'a' } },
    })
  })

  it('removes a Vendor by id and clears it from the jobs that used it', async () => {
    vendor('a', 'Lawn Doctor')
    const mow = await job('Aerate')
    houseRows.set(mow, { ...houseRows.get(mow)!, usualVendorId: 'a' })
    expect((await tool('save_vendor', { id: 'a', remove: true })).result).toEqual({
      removed: { id: 'a', name: 'Lawn Doctor' },
      jobs_cleared: 1,
    })
    expect(vendorRows.has('a')).toBe(false)
    expect(houseRows.get(mow)?.usualVendorId).toBeUndefined()
  })

  it('adds a Vendor tagged with the agent and lists it in get_home_profile', async () => {
    const added = await tool('save_vendor', { name: ' Lawn Doctor ', phone: '(555) 123-4567', services: 'Lawn care' })
    expect(added.result).toEqual({
      vendor: {
        id: 'v1',
        name: 'Lawn Doctor',
        phone: '(555) 123-4567',
        email: null,
        services: 'Lawn care',
        notes: null,
        addedBy: 'Grokbot',
        jobs: [],
      },
    })
    expect(vendorRows.get('v1')).toMatchObject({ name: 'Lawn Doctor', source: 'Grokbot' })
    expect((await tool('get_home_profile', {})).result).toEqual({
      areas: [],
      vendors: [
        {
          id: 'v1',
          name: 'Lawn Doctor',
          phone: '(555) 123-4567',
          email: null,
          services: 'Lawn care',
          notes: null,
          addedBy: 'Grokbot',
          jobs: [],
        },
      ],
    })
  })
})

describe('Service details tools', () => {
  const as = (scopes: string[]) => async (name: string, args: Record<string, unknown>) => {
    const limited: Store = { ...store, authenticate: async () => ({ name: 'House agent', scopes: scopes as never }) }
    return JSON.parse(
      (
        await handleRequest(limited, {
          method: 'POST',
          headers: { authorization: 'Bearer good' },
          body: JSON.stringify(rpc('tools/call', { name, arguments: args })),
        })
      ).body,
    )
  }
  const olderKey = ['get_house', 'add_house', 'update_house', 'house_action']
  const job = async () =>
    (
      (await tool('add_house', { title: 'Aerate', area: 'Yard', who: 'Pro', frequency: 'Yearly', due: '2026-10-01' }))
        .result as { job: { id: string } }
    ).job.id

  it('completes with Service details through house_action on a key made before record_house_service', async () => {
    vendorRows.set('a', { id: 'a', name: 'Lawn Doctor' })
    const id = await job()
    const res = await as(olderKey)('house_action', {
      id,
      action: 'complete',
      completed_on: '2026-10-19',
      vendor_id: 'a',
      cost: 85.5,
      visit_notes: 'Front lawn only',
    })
    expect(res.result.structuredContent.job.history).toMatchObject([
      {
        id,
        doneAt: '2026-10-19',
        service: { doneBy: 'Lawn Doctor', vendorId: 'a', cost: 85.5, visitNotes: 'Front lawn only' },
      },
    ])
    expect((await tool('get_house', {})).result).toMatchObject({
      jobs: [{ history: [{ id, service: { doneBy: 'Lawn Doctor', cost: 85.5 } }] }],
    })
    expect((await tool('house_action', { id, action: 'undo', tip: 10 })).error).toBe('Unknown field: tip')
  })

  it('record_house_service changes only the given fields', async () => {
    const id = await job()
    await tool('house_action', { id, action: 'complete', visit_notes: 'Front lawn' })
    expect((await tool('record_house_service', { id, cost: 120 })).result).toMatchObject({
      entry: { id, service: { doneBy: 'user', vendorId: null, cost: 120, visitNotes: 'Front lawn' } },
      job: { history: [{ id }] },
    })
    expect((await tool('record_house_service', { cost: 1 })).error).toMatch(/id/)
    expect(houseRows.get(id)?.serviceCost).toBe(120)
  })
})

describe('book_house', () => {
  const as = (scopes: string[]) => async (name: string, args: Record<string, unknown>) => {
    const limited: Store = { ...store, authenticate: async () => ({ name: 'House agent', scopes: scopes as never }) }
    return JSON.parse(
      (
        await handleRequest(limited, {
          method: 'POST',
          headers: { authorization: 'Bearer good' },
          body: JSON.stringify(rpc('tools/call', { name, arguments: args })),
        })
      ).body,
    )
  }
  const olderKey = ['get_house', 'add_house', 'update_house', 'house_action', 'record_house_service']
  const job = async () =>
    (
      (
        await tool('add_house', {
          title: 'Service AC',
          area: 'HVAC',
          who: 'Pro',
          frequency: 'Yearly',
          due: '2026-12-01',
        })
      ).result as { job: { id: string } }
    ).job.id

  it('marks a job To book with waiting on, recording the agent', async () => {
    vendorRows.set('v1', { id: 'v1', name: 'Pine State', phone: '555-0100' })
    const id = await job()
    const toBook = (
      await tool('book_house', {
        id,
        state: 'to_book',
        vendor_id: 'v1',
        waiting_on: 'Pine State',
        follow_up: '2026-10-23',
      })
    ).result as Record<string, unknown>
    expect(toBook).toMatchObject({
      job: {
        booking: {
          state: 'to_book',
          booker: 'agent',
          vendor: { id: 'v1', name: 'Pine State', phone: '555-0100' },
          appointment: null,
          changedBy: 'Grokbot',
        },
        waiting: { on: 'Pine State', followUp: '2026-10-23' },
      },
    })
    expect(houseRows.get(id)).toMatchObject({
      bookingState: 'to_book',
      booker: 'agent',
      bookingBy: 'Grokbot',
      waitingOn: 'Pine State',
    })
  })

  it('refuses a missing or unknown id', async () => {
    expect((await tool('book_house', { state: 'clear' })).error).toMatch(/id/)
    expect((await tool('book_house', { id: 'missing', state: 'clear' })).error).toMatch(/not found/)
  })

  it('shows booking and waiting in get_house for a key made before book_house', async () => {
    const id = await job()
    await tool('book_house', { id, state: 'to_book', waiting_on: 'Pine State' })
    expect((await as(olderKey)('get_house', {})).result.structuredContent.jobs[0]).toMatchObject({
      booking: { state: 'to_book', booker: 'agent' },
      waiting: { on: 'Pine State', followUp: null },
    })
  })

  it('says to mark To book only after the user has said yes', async () => {
    const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools as {
      name: string
      description: string
    }[]
    expect(tools.find((t) => t.name === 'book_house')?.description).toMatch(/only after the user has said yes/)
  })
})

describe('record_balance', () => {
  // The test store's today is 2026-10-20.
  const add = (a: Account) => accountRows.set(a.id, a)
  const put = (accountId: string, date: string, amount: number, source?: string) =>
    balanceRows.set(`${accountId}:${date}`, {
      id: `${accountId}:${date}`,
      accountId,
      date,
      amount,
      ...(source ? { source } : {}),
    })
  beforeEach(() => {
    add({ id: 'k401', name: 'Fidelity 401k', kind: 'retirement', heldAt: 'Fidelity' })
    add({ id: 'kHouse', name: 'House', kind: 'property' })
    add({ id: 'kMortgage', name: 'Mortgage', kind: 'debt', heldAt: 'Rocket', updateEvery: 3 })
    add({ id: 'kOld', name: 'Old IRA', kind: 'retirement', closedOn: '2026-09-15' })
    put('k401', '2026-10-01', 268_400.5, 'Inbox agent')
    put('kHouse', '2026-01-10', 612_000)
    put('kOld', '2026-08-01', 41_250)
  })
  const accountsList = [
    {
      id: 'k401',
      name: 'Fidelity 401k',
      kind: 'retirement',
      heldAt: 'Fidelity',
      lastUpdated: '2026-10-01',
      outOfDate: false,
    },
    { id: 'kHouse', name: 'House', kind: 'property', heldAt: null, lastUpdated: '2026-01-10', outOfDate: true },
    { id: 'kMortgage', name: 'Mortgage', kind: 'debt', heldAt: 'Rocket', lastUpdated: null, outOfDate: false },
  ]

  it('with no arguments records nothing and lists the open Accounts without any amount', async () => {
    const { result, error } = await tool('record_balance', {})
    expect(error).toBeUndefined()
    expect(result).toEqual({ accounts: accountsList })
    const text = JSON.stringify(result)
    for (const figure of ['268', '400', '612', '41250', '41,250', '$', 'amount', 'balance'])
      expect(text).not.toContain(figure)
    expect(balanceRows.size).toBe(3)
  })

  it('records by id, defaulting the date to today and tagging the agent, and says it replaced nothing', async () => {
    const { result } = await tool('record_balance', { account: 'k401', amount: '$270,000' })
    expect(balanceRows.get('k401:2026-10-20')).toEqual({
      id: 'k401:2026-10-20',
      accountId: 'k401',
      date: '2026-10-20',
      amount: 270_000,
      source: 'Grokbot',
    })
    expect(result).toEqual({
      recorded: { accountId: 'k401', account: 'Fidelity 401k', date: '2026-10-20', recordedBy: 'Grokbot' },
      replaced: false,
      accounts: [{ ...accountsList[0], lastUpdated: '2026-10-20' }, accountsList[1], accountsList[2]],
    })
    expect(JSON.stringify(result)).not.toContain('270')
  })

  it('records by exact name ignoring case, on an earlier date, and says when it replaced one', async () => {
    const { result } = await tool('record_balance', {
      account: '  fidelity 401K ',
      amount: 268_000,
      date: '2026-10-01',
    })
    expect(balanceRows.get('k401:2026-10-01')).toMatchObject({ amount: 268_000, source: 'Grokbot' })
    expect(result).toMatchObject({ recorded: { accountId: 'k401', date: '2026-10-01' }, replaced: true })
    expect((await tool('record_balance', { account: 'Fidelity', amount: 1 })).error).toMatch(
      /No open account called “Fidelity”/,
    )
  })

  it('refuses an unknown or Closed Account, naming the open ones', async () => {
    const open = 'Open accounts: Fidelity 401k, House, Mortgage.'
    expect((await tool('record_balance', { account: 'Chase checking', amount: 5 })).error).toBe(
      `No open account called “Chase checking”. ${open} Call record_balance with no arguments for their ids.`,
    )
    expect((await tool('record_balance', { account: 'Old IRA', amount: 41_000 })).error).toBe(
      `Old IRA was closed on Sep 15. A balance can only be recorded for a day before then. ${open}`,
    )
    // Filling in history before it closed is still allowed.
    expect(
      (await tool('record_balance', { account: 'kOld', amount: 41_000, date: '2026-09-01' })).error,
    ).toBeUndefined()
  })

  it('refuses a bad amount, a bad or future date, missing fields and unknown arguments', async () => {
    const refused = async (args: Record<string, unknown>) => (await tool('record_balance', args)).error
    expect(await refused({ account: 'k401', amount: '-5' })).toBe(
      'The balance can’t be negative. For a Debt, enter what you owe.',
    )
    expect(await refused({ account: 'k401', amount: 'lots' })).toBe(
      'Enter the balance in dollars, like 268400 or $268,400.50.',
    )
    expect(await refused({ account: 'k401', amount: 5, date: '2026-10-21' })).toBe(
      'A balance can’t be dated in the future.',
    )
    expect(await refused({ account: 'k401', amount: 5, date: 'yesterday' })).toBe(
      'The date should be a real day, like 2026-11-01.',
    )
    expect(await refused({ account: 'k401' })).toBe(
      'amount is required to record a balance. Call record_balance with no arguments to list the accounts.',
    )
    expect(await refused({ amount: 5 })).toBe(
      'account is required to record a balance. Call record_balance with no arguments to list the accounts.',
    )
    expect(await refused({ account: 'k401', amount: 5, confirm: 'yes' })).toBe('confirm must be true or false')
    expect(await refused({ account: 'k401', amount: 5, note: 'from the statement' })).toBe('Unknown field: note')
    expect(balanceRows.size).toBe(3)
  })

  it('cannot add, rename, close, reopen or delete an Account', async () => {
    for (const extra of [
      { name: 'Renamed' },
      { kind: 'cash' },
      { held_at: 'Vanguard' },
      { closed_on: '2026-10-01' },
      { reopen: true },
      { remove: true },
    ]) {
      expect((await tool('record_balance', { account: 'k401', amount: 268_000, ...extra })).error).toMatch(
        /^Unknown field/,
      )
    }
    expect(await store.netWorth.accounts()).toHaveLength(4)
    expect(accountRows.get('k401')).toEqual({
      id: 'k401',
      name: 'Fidelity 401k',
      kind: 'retirement',
      heldAt: 'Fidelity',
    })
  })

  it('refuses a big swing until confirmed, without stating the earlier figure', async () => {
    const swing = await tool('record_balance', { account: 'k401', amount: 26_840 })
    expect(swing.error).toMatch(/more than 25% and more than \$1,000 away from the balance Fidelity 401k already has/)
    expect(swing.error).toMatch(/send the same call again with confirm: true/)
    expect(swing.error).not.toMatch(/268|400/)
    expect(balanceRows.has('k401:2026-10-20')).toBe(false)
    expect((await tool('record_balance', { account: 'k401', amount: 26_840, confirm: true })).error).toBeUndefined()
    expect(balanceRows.get('k401:2026-10-20')).toMatchObject({ amount: 26_840 })
    // No check on an Account with no Balance yet.
    expect((await tool('record_balance', { account: 'Mortgage', amount: 410_000 })).error).toBeUndefined()
  })

  describe('over a Fidelity file’s Balance for the same day', () => {
    const fileDay = () => {
      put('k401', '2026-10-20', 270_000, 'Fidelity file')
      holdingsRows.set('k401:2026-10-20', {
        id: 'k401:2026-10-20',
        accountId: 'k401',
        date: '2026-10-20',
        total: 270_000,
        holdings: [{ name: 'FUND', symbol: 'FND', quantity: 1, price: 270_000, value: 270_000, costBasis: null }],
      })
      holdingsRows.set('k401:2026-10-01', {
        id: 'k401:2026-10-01',
        accountId: 'k401',
        date: '2026-10-01',
        total: 268_400.5,
        holdings: [],
      })
    }

    it('deletes that day’s Holdings record after recording, and no other', async () => {
      fileDay()
      expect((await tool('record_balance', { account: 'k401', amount: 270_100 })).error).toBeUndefined()
      expect(balanceRows.get('k401:2026-10-20')).toMatchObject({ amount: 270_100, source: 'Grokbot' })
      expect([...holdingsRows.keys()]).toEqual(['k401:2026-10-01'])
    })

    it('still records when that delete fails, and the Holdings stop counting all the same', async () => {
      fileDay()
      holdingsDeleteFails = true
      const { result, error } = await tool('record_balance', { account: 'k401', amount: 270_000 })
      expect(error).toBeUndefined()
      expect(result.replaced).toBe(true)
      expect(holdingsCount(holdingsRows.get('k401:2026-10-20')!, [...balanceRows.values()])).toBe(false)
    })

    it('leaves Holdings alone when the Balance it replaces wasn’t the file’s', async () => {
      fileDay()
      holdingsDeleteFails = true
      // The 1 Oct Balance is an agent's, so its leftover record is not touched (and the failing delete is never called).
      expect(
        (await tool('record_balance', { account: 'k401', amount: 268_500, date: '2026-10-01' })).error,
      ).toBeUndefined()
      expect(holdingsRows.has('k401:2026-10-01')).toBe(true)
    })
  })

  it('is its own permission, off for a key made without naming it', async () => {
    const defaults: Store = {
      ...store,
      authenticate: async () => ({ name: 'Default key', scopes: [...DEFAULT_SCOPES] }),
    }
    const call = async (method: string, params?: unknown) =>
      JSON.parse(
        (
          await handleRequest(defaults, {
            method: 'POST',
            headers: { authorization: 'Bearer good' },
            body: JSON.stringify(rpc(method, params)),
          })
        ).body,
      )
    expect((await call('tools/call', { name: 'record_balance', arguments: {} })).error.message).toMatch(
      /does not allow/,
    )
    expect((await call('tools/list')).result.tools.map((t: { name: string }) => t.name)).not.toContain('record_balance')
    expect(DEFAULT_SCOPES).toEqual(TOOL_SCOPES.filter((s) => s !== 'record_balance' && s !== 'get_net_worth'))
  })

  it('tells agents to record only figures Brandon gave or read from a statement, never an estimate', async () => {
    const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools
    const description: string = tools.find((t: { name: string }) => t.name === 'record_balance').description
    expect(description).toMatch(/statement/)
    expect(description).toMatch(/never an estimate/i)
  })
})

describe('get_net_worth', () => {
  // The test store's today is 2026-10-20.
  const add = (a: Account) => accountRows.set(a.id, a)
  const put = (accountId: string, date: string, amount: number, source?: string) =>
    balanceRows.set(`${accountId}:${date}`, {
      id: `${accountId}:${date}`,
      accountId,
      date,
      amount,
      ...(source ? { source } : {}),
    })
  beforeEach(() => {
    add({ id: 'k401', name: 'Fidelity 401k', kind: 'retirement', heldAt: 'Fidelity' })
    add({ id: 'kHouse', name: 'House', kind: 'property' })
    add({ id: 'kMortgage', name: 'Mortgage', kind: 'debt', heldAt: 'Rocket', updateEvery: 3 })
    add({ id: 'kCash', name: 'Ally savings', kind: 'cash', heldAt: 'Ally' })
    add({ id: 'kOld', name: 'Old IRA', kind: 'retirement', heldAt: 'Vanguard', closedOn: '2026-09-15' })
    put('k401', '2026-08-31', 260_000)
    put('k401', '2026-10-01', 268_400.5, 'Inbox agent')
    put('kHouse', '2026-01-10', 612_000)
    put('kMortgage', '2026-09-30', 410_000.25)
    put('kOld', '2026-08-01', 41_250)
  })

  it('returns Net worth today, Assets, Debts, totals by Kind, the open Accounts and the Closed ones', async () => {
    const { result, error } = await tool('get_net_worth', {})
    expect(error).toBeUndefined()
    expect(result).toMatchObject({
      asOf: '2026-10-20',
      netWorth: 470_400.25,
      assets: 880_400.5,
      debts: 410_000.25,
      byKind: [
        { kind: 'retirement', total: 268_400.5 },
        { kind: 'cash', total: 0 },
        { kind: 'property', total: 612_000 },
        { kind: 'debt', total: 410_000.25 },
      ],
      accounts: [
        {
          id: 'k401',
          name: 'Fidelity 401k',
          kind: 'retirement',
          heldAt: 'Fidelity',
          balance: 268_400.5,
          date: '2026-10-01',
          recordedBy: 'Inbox agent',
          outOfDate: false,
        },
        {
          id: 'kCash',
          name: 'Ally savings',
          kind: 'cash',
          heldAt: 'Ally',
          balance: null,
          date: null,
          recordedBy: null,
          outOfDate: false,
        },
        {
          id: 'kHouse',
          name: 'House',
          kind: 'property',
          heldAt: null,
          balance: 612_000,
          date: '2026-01-10',
          recordedBy: 'user',
          outOfDate: true,
        },
        {
          id: 'kMortgage',
          name: 'Mortgage',
          kind: 'debt',
          heldAt: 'Rocket',
          balance: 410_000.25,
          date: '2026-09-30',
          recordedBy: 'user',
          outOfDate: false,
        },
      ],
      closedAccounts: [{ id: 'kOld', name: 'Old IRA', kind: 'retirement', heldAt: 'Vanguard', closedOn: '2026-09-15' }],
    })
  })

  it('reports a Balance read from Fidelity’s file as recorded by “Fidelity file”', async () => {
    put('kCash', '2026-10-19', 4_172.36, 'Fidelity file')
    const { result } = await tool('get_net_worth', {})
    expect(result.accounts.find((a: { id: string }) => a.id === 'kCash')).toMatchObject({
      balance: 4_172.36,
      date: '2026-10-19',
      recordedBy: 'Fidelity file',
    })
  })

  it("gives Net worth at each of the last months month ends, oldest first, agreeing with the page's chart", async () => {
    const { result } = await tool('get_net_worth', { months: 3 })
    // Jul 31: the house only. Aug 31: plus the 401k and the Old IRA. Sep 30: the IRA closed, the mortgage owed.
    expect(result.history).toEqual([
      { date: '2026-07-31', netWorth: 612_000 },
      { date: '2026-08-31', netWorth: 913_250 },
      { date: '2026-09-30', netWorth: 461_999.75 },
    ])
    const chart = netWorthChart([...accountRows.values()], [...balanceRows.values()], 'all', '2026-10-20')
    const shared = chart.filter((p) => result.history.some((h: { date: string }) => h.date === p.date))
    expect(shared.map((p) => p.date)).toEqual(['2026-08-31', '2026-09-30'])
    for (const p of shared)
      expect(result.history.find((h: { date: string }) => h.date === p.date).netWorth).toBe(p.netWorth)
  })

  it('defaults to 24 months, leaving out month ends before the first Balance', async () => {
    const { result } = await tool('get_net_worth', {})
    expect(result.startDate).toBeNull()
    expect(result.history.map((h: { date: string }) => h.date)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
      '2026-07-31',
      '2026-08-31',
      '2026-09-30',
    ])
    expect(result.history[0]).toEqual({ date: '2026-01-31', netWorth: 612_000 })
  })

  it('omits month ends before the configured startDate while still carrying forward earlier Balances', async () => {
    netWorthStartDate = '2026-08-15'
    const { result } = await tool('get_net_worth', {})
    expect(result.startDate).toBe('2026-08-15')
    // Jul 31 and earlier are omitted; Aug 31 still carries forward kHouse (Jan 10) and kOld (Aug 1).
    expect(result.history).toEqual([
      { date: '2026-08-31', netWorth: 913_250 },
      { date: '2026-09-30', netWorth: 461_999.75 },
    ])
    const chart = netWorthChart(
      [...accountRows.values()],
      [...balanceRows.values()],
      'all',
      '2026-10-20',
      netWorthStartDate,
    )
    const shared = chart.filter((p) => result.history.some((h: { date: string }) => h.date === p.date))
    expect(shared.map((p) => p.date)).toEqual(['2026-08-31', '2026-09-30'])
    for (const p of shared)
      expect(result.history.find((h: { date: string }) => h.date === p.date).netWorth).toBe(p.netWorth)
  })

  it('returns empty history when startDate is after the latest month end, and never starts before the first Balance', async () => {
    netWorthStartDate = '2026-10-01'
    expect((await tool('get_net_worth', {})).result.history).toEqual([])
    // When startDate is earlier than the first Balance (2026-01-10), earlier month ends are still omitted.
    netWorthStartDate = '2025-06-01'
    const { result } = await tool('get_net_worth', {})
    expect(result.startDate).toBe('2025-06-01')
    expect(result.history[0]).toEqual({ date: '2026-01-31', netWorth: 612_000 })
  })

  it('refuses months outside 1 to 120, a non-number and unknown arguments', async () => {
    const months = 'months must be a whole number from 1 to 120.'
    for (const value of [0, 121, -3, 2.5, '12', null, true])
      expect((await tool('get_net_worth', { months: value })).error).toBe(months)
    expect((await tool('get_net_worth', { months: 1 })).result.history).toEqual([
      { date: '2026-09-30', netWorth: 461_999.75 },
    ])
    expect((await tool('get_net_worth', { months: 120 })).result.history).toHaveLength(9)
    expect((await tool('get_net_worth', { account: 'k401' })).error).toBe('Unknown field: account')
  })

  it('has totals that add up from its Accounts, in whole cents', async () => {
    put('kCash', '2026-10-02', 0.1)
    add({ id: 'kBrokerage', name: 'Brokerage', kind: 'investments' })
    put('kBrokerage', '2026-10-03', 0.2)
    const { result } = await tool('get_net_worth', {})
    type Row = { kind: string; balance: number | null }
    const cents = (rows: Row[]) => rows.reduce((total, r) => total + Math.round((r.balance ?? 0) * 100), 0)
    for (const { kind, total } of result.byKind)
      expect(Math.round(total * 100)).toBe(cents(result.accounts.filter((r: Row) => r.kind === kind)))
    expect(Math.round(result.assets * 100)).toBe(cents(result.accounts.filter((r: Row) => r.kind !== 'debt')))
    expect(Math.round(result.debts * 100)).toBe(cents(result.accounts.filter((r: Row) => r.kind === 'debt')))
    expect(result.netWorth).toBe(470_400.55)
    expect(result.byKind.map((k: { kind: string }) => k.kind)).toEqual([
      'retirement',
      'investments',
      'cash',
      'property',
      'debt',
    ])
  })

  it('counts today as the latest month end when it is one', async () => {
    const onMonthEnd: Store = { ...store, today: () => '2026-09-30' }
    const res = JSON.parse(
      (
        await handleRequest(onMonthEnd, {
          method: 'POST',
          headers: { authorization: 'Bearer good' },
          body: JSON.stringify(rpc('tools/call', { name: 'get_net_worth', arguments: { months: 2 } })),
        })
      ).body,
    ).result.structuredContent
    expect(res.history).toEqual([
      { date: '2026-08-31', netWorth: 913_250 },
      { date: '2026-09-30', netWorth: res.netWorth },
    ])
  })

  it('changes nothing', async () => {
    const before = JSON.stringify([[...accountRows], [...balanceRows]])
    const readOnly: Store = {
      ...store,
      netWorth: {
        ...store.netWorth,
        saveBalance: async () => {
          throw new Error('get_net_worth wrote a Balance')
        },
      },
    }
    const res = JSON.parse(
      (
        await handleRequest(readOnly, {
          method: 'POST',
          headers: { authorization: 'Bearer good' },
          body: JSON.stringify(rpc('tools/call', { name: 'get_net_worth', arguments: { months: 120 } })),
        })
      ).body,
    ).result
    expect(res.isError).toBeUndefined()
    expect(JSON.stringify([[...accountRows], [...balanceRows]])).toBe(before)
  })

  it('is its own permission, separate from recording and off for a key made without naming it', async () => {
    const as = (scopes: string[]) => async (method: string, params?: unknown) =>
      JSON.parse(
        (
          await handleRequest(
            {
              ...store,
              authenticate: async () => ({ name: 'Limited', scopes: scopes as (typeof TOOL_SCOPES)[number][] }),
            },
            { method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify(rpc(method, params)) },
          )
        ).body,
      )
    const recorder = as(['record_balance'])
    expect((await recorder('tools/call', { name: 'get_net_worth', arguments: {} })).error.message).toMatch(
      /does not allow/,
    )
    expect((await recorder('tools/list')).result.tools.map((t: { name: string }) => t.name)).toEqual(['record_balance'])
    const reader = as(['get_net_worth'])
    expect(
      (await reader('tools/call', { name: 'record_balance', arguments: { account: 'k401', amount: 270_000 } })).error
        .message,
    ).toMatch(/does not allow/)
    expect(balanceRows.has('k401:2026-10-20')).toBe(false)
    expect(
      (await reader('tools/call', { name: 'get_net_worth', arguments: {} })).result.structuredContent.netWorth,
    ).toBe(470_400.25)
    const defaults = as([...DEFAULT_SCOPES])
    expect((await defaults('tools/call', { name: 'get_net_worth', arguments: {} })).error.message).toMatch(
      /does not allow/,
    )
    expect((await defaults('tools/list')).result.tools.map((t: { name: string }) => t.name)).not.toContain(
      'get_net_worth',
    )
  })

  describe('with holdings', () => {
    const fund = (
      name: string,
      symbol: string,
      value: number | null,
      extra: Partial<HoldingsRecord['holdings'][number]> = {},
    ) => ({ name, symbol, quantity: 10, price: value === null ? null : value / 10, value, costBasis: null, ...extra })
    const record = (accountId: string, date: string, total: number, holdings: HoldingsRecord['holdings']) =>
      holdingsRows.set(`${accountId}:${date}`, { id: `${accountId}:${date}`, accountId, date, total, holdings })
    // The 401k: a file on Sep 15 (still counting) and on Oct 1, which an agent has since recorded over, so the newest
    // counting set is Sep 15's. The brokerage: one file today. Cash: a record whose Balance was typed over by Brandon.
    const files = () => {
      put('k401', '2026-09-15', 265_000, 'Fidelity file')
      record('k401', '2026-09-15', 265_000, [
        fund('Pending activity', '', 1_000, { quantity: null, price: null }),
        fund('BIG FUND', 'BIG', 200_000, { costBasis: 150_000 }),
        fund('Unreadable', 'UNR', null),
        fund('SMALL FUND', 'SML', 64_000),
      ])
      record('k401', '2026-10-01', 268_400.5, [fund('STALE', 'STL', 268_400.5)])
      add({ id: 'kBrokerage', name: 'Brokerage', kind: 'investments', heldAt: 'Fidelity' })
      put('kBrokerage', '2026-10-20', 12_327.05, 'Fidelity file')
      record('kBrokerage', '2026-10-20', 12_327.05, [fund('CORE', 'SPAXX', 12_327.05)])
      put('kCash', '2026-10-19', 3_000)
      record('kCash', '2026-10-19', 4_172.36, [fund('TYPED OVER', 'TOV', 4_172.36)])
      put('kOld', '2026-09-01', 41_000, 'Fidelity file')
      record('kOld', '2026-09-01', 41_000, [fund('CLOSED FUND', 'CLS', 41_000)])
    }

    it('is left out unless holdings is true, leaving the result as it was', async () => {
      files()
      const plain = (await tool('get_net_worth', {})).result
      expect((await tool('get_net_worth', { holdings: false })).result).toEqual(plain)
      for (const a of plain.accounts) expect(a).not.toHaveProperty('holdings')
      expect(JSON.stringify(plain)).not.toMatch(/FUND|SPAXX|holdings/i)
    })

    it('doesn’t read Holdings at all without it', async () => {
      const unread: Store = {
        ...store,
        netWorth: {
          ...store.netWorth,
          holdings: async () => {
            throw new Error('read Holdings')
          },
        },
      }
      const res = JSON.parse(
        (
          await handleRequest(unread, {
            method: 'POST',
            headers: { authorization: 'Bearer good' },
            body: JSON.stringify(rpc('tools/call', { name: 'get_net_worth', arguments: { holdings: false } })),
          })
        ).body,
      ).result
      expect(res.isError).toBeUndefined()
    })

    it('gives each open Account its newest Holdings that still count, largest value first, missing values null', async () => {
      files()
      const { result, error } = await tool('get_net_worth', { holdings: true })
      expect(error).toBeUndefined()
      const of = (id: string) => result.accounts.find((a: { id: string }) => a.id === id).holdings
      expect(of('k401')).toEqual({
        date: '2026-09-15',
        items: [
          { name: 'BIG FUND', symbol: 'BIG', quantity: 10, price: 20_000, value: 200_000, costBasis: 150_000 },
          { name: 'SMALL FUND', symbol: 'SML', quantity: 10, price: 6_400, value: 64_000, costBasis: null },
          { name: 'Pending activity', symbol: null, quantity: null, price: null, value: 1_000, costBasis: null },
          { name: 'Unreadable', symbol: 'UNR', quantity: 10, price: null, value: null, costBasis: null },
        ],
      })
      expect(of('kBrokerage')).toEqual({
        date: '2026-10-20',
        items: [{ name: 'CORE', symbol: 'SPAXX', quantity: 10, price: 1_232.705, value: 12_327.05, costBasis: null }],
      })
      // Typed over by Brandon, so its record no longer counts; none ever for the house or the mortgage.
      expect(of('kCash')).toBeNull()
      expect(of('kHouse')).toBeNull()
      expect(of('kMortgage')).toBeNull()
      // Everything else is as without holdings.
      const plain = (await tool('get_net_worth', {})).result
      expect({
        ...result,
        accounts: result.accounts.map((a: Record<string, unknown>) => {
          const { holdings: _holdings, ...rest } = a
          return rest
        }),
      }).toEqual(plain)
    })

    it('leaves out a record that no longer counts, and gives Closed Accounts none', async () => {
      files()
      const text = JSON.stringify((await tool('get_net_worth', { holdings: true })).result)
      expect(text).not.toMatch(/STALE|TYPED OVER|CLOSED FUND/)
      const { result } = await tool('get_net_worth', { holdings: true })
      expect(result.closedAccounts).toEqual([
        { id: 'kOld', name: 'Old IRA', kind: 'retirement', heldAt: 'Vanguard', closedOn: '2026-09-15' },
      ])
    })

    it('refuses holdings that isn’t true or false, and other unknown arguments still', async () => {
      for (const value of ['true', 1, 0, null, 'yes', {}])
        expect((await tool('get_net_worth', { holdings: value })).error).toBe('holdings must be true or false.')
      expect((await tool('get_net_worth', { holdings: true, account: 'k401' })).error).toBe('Unknown field: account')
    })

    it('needs no new permission: a key with get_net_worth reads them, one without is refused', async () => {
      files()
      const as = (scopes: string[]) => async (args: Record<string, unknown>) =>
        JSON.parse(
          (
            await handleRequest(
              {
                ...store,
                authenticate: async () => ({ name: 'Limited', scopes: scopes as (typeof TOOL_SCOPES)[number][] }),
              },
              {
                method: 'POST',
                headers: { authorization: 'Bearer good' },
                body: JSON.stringify(rpc('tools/call', { name: 'get_net_worth', arguments: args })),
              },
            )
          ).body,
        )
      const reader = await as(['get_net_worth'])({ holdings: true })
      expect(reader.result.structuredContent.accounts[0].holdings.date).toBe('2026-09-15')
      for (const scopes of [['record_balance'], [...DEFAULT_SCOPES]])
        expect((await as(scopes)({ holdings: true })).error.message).toMatch(/does not allow/)
    })

    it('says Holdings are as of their day, not live prices', async () => {
      const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools
      const t = tools.find((candidate: { name: string }) => candidate.name === 'get_net_worth')
      expect(t.description).toMatch(/as of the day/i)
      expect(t.description).toMatch(/not live prices/i)
      expect(t.inputSchema.properties.holdings.type).toBe('boolean')
    })

    it('never shows a Fidelity account number, in get_net_worth or record_balance', async () => {
      files()
      // Numbers as a file gives them, and as a link row would hold them; none are in any record an agent tool reads.
      const numbers = ['Z00000001', 'Z00000002', '88800401', '0001', '0401']
      const results = [
        (await tool('get_net_worth', { holdings: true })).result,
        (await tool('get_net_worth', {})).result,
        (await tool('record_balance', {})).result,
        (await tool('record_balance', { account: 'kBrokerage', amount: 12_400 })).result,
      ]
      for (const r of results) {
        const text = JSON.stringify(r)
        for (const n of numbers) expect(text).not.toContain(n)
        expect(text).not.toMatch(/accountNumber|fidelityLink|ignored|link/i)
      }
    })
  })

  it('exposes the complete tool schema contract for all scopes', async () => {
    const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools as {
      name: string
      description: string
      inputSchema: {
        type: string
        properties?: Record<string, unknown>
        required?: string[]
        additionalProperties: boolean
      }
    }[]
    expect(
      tools.map((t) => [t.name, t.inputSchema.required ?? [], Object.keys(t.inputSchema.properties ?? {})]),
    ).toEqual([
      ['add_summary', ['text'], ['text', 'kind', 'decision', 'date', 'links']],
      [
        'add_task',
        ['title'],
        [
          'title',
          'due',
          'due_time',
          'remind_minutes_before',
          'remind_at',
          'note',
          'notes',
          'priority',
          'category',
          'repeat',
          'repeat_from',
          'waiting_on',
          'follow_up',
        ],
      ],
      ['add_note', ['text'], ['text', 'title']],
      ['get_research_requests', [], []],
      ['post_research', ['note_id', 'findings'], ['note_id', 'findings', 'follow_up_id']],
      ['get_orders', [], ['include_done']],
      [
        'add_order',
        ['item'],
        [
          'item',
          'store',
          'status',
          'eta',
          'eta_latest',
          'carrier',
          'tracking_number',
          'tracking_url',
          'order_number',
          'order_url',
          'notes',
        ],
      ],
      [
        'update_order',
        ['order_id'],
        [
          'order_id',
          'item',
          'store',
          'status',
          'eta',
          'eta_latest',
          'carrier',
          'tracking_number',
          'tracking_url',
          'order_number',
          'order_url',
          'notes',
        ],
      ],
      ['get_house', [], ['within_days']],
      [
        'add_house',
        ['title', 'area', 'who', 'frequency'],
        ['title', 'area', 'who', 'frequency', 'description', 'notes', 'due', 'last_done', 'interval', 'anchor', 'tags'],
      ],
      [
        'update_house',
        ['id'],
        ['id', 'title', 'description', 'notes', 'who', 'due', 'last_done', 'interval', 'anchor', 'tags'],
      ],
      [
        'house_action',
        ['id', 'action'],
        ['id', 'action', 'completed_on', 'vendor_id', 'done_by', 'cost', 'visit_notes'],
      ],
      ['postpone_house', ['id'], ['id', 'days', 'date']],
      ['get_home_profile', [], []],
      ['save_home_fact', [], ['id', 'label', 'value', 'area', 'remove']],
      [
        'save_vendor',
        [],
        ['id', 'name', 'phone', 'email', 'services', 'notes', 'usual_for', 'clear_usual_for', 'remove'],
      ],
      ['record_house_service', ['id'], ['id', 'vendor_id', 'done_by', 'cost', 'visit_notes']],
      [
        'book_house',
        ['id', 'state'],
        ['id', 'state', 'booker', 'vendor_id', 'date', 'time', 'waiting_on', 'follow_up'],
      ],
      ['get_today', [], ['date']],
      ['publish_briefing', ['html', 'category'], ['html', 'title', 'category', 'key']],
      ['record_balance', [], ['account', 'amount', 'date', 'confirm']],
      ['get_net_worth', [], ['months', 'holdings']],
    ])
    const read = tools.find((t) => t.name === 'get_house')!
    expect(read.description).toContain('current.maintenanceTags')
    expect(read.description).toContain('history[].maintenanceTags')
    for (const name of ['add_house', 'update_house']) {
      expect(tools.find((t) => t.name === name)!.inputSchema.properties?.tags).toMatchObject({
        type: 'array',
        items: { type: 'string' },
      })
    }
    for (const t of tools) {
      expect(t.description.length).toBeGreaterThan(20)
      expect(t.inputSchema.type).toBe('object')
      expect(t.inputSchema.additionalProperties).toBe(false)
    }
  })
})
