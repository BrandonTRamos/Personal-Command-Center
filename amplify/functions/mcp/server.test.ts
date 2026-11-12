import { beforeEach, describe, expect, it } from 'vitest'
import { handleRequest, htmlTitle, type Store } from './server'
import { RateLimitError, TOOL_SCOPES } from '../agent-keys/policy'
import type { Note } from '../../../src/data/types'

let calls: [string, Record<string, unknown>][] = []
let notes: Note[] = []

const store: Store = {
  async authenticate(token) {
    return token === 'good' ? { name: 'Grokbot', scopes: [...TOOL_SCOPES] } : null
  },
  today: () => '2026-10-20',
  async addSummary(input) {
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
  async taskCategories() {
    return ['Errands', 'Home']
  },
  async getToday(date) {
    return { date, summaries: [], completedSummaries: [], overdue: [], today: [], waiting: [], taskCategories: ['Errands', 'Home'] }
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
  notes = []
})

describe('transport', () => {
  it('rejects bodies over 512 KiB, counting UTF-8 bytes before parsing', async () => {
    expect((await post('é'.repeat(262145))).statusCode).toBe(413)
    expect((await post(' '.repeat(524289))).statusCode).toBe(413)
    expect((await post(' '.repeat(524288))).statusCode).toBe(400)
  })

  it('rejects an oversized batch before any tools run', async () => {
    const result = await post(Array.from({ length: 11 }, (_, i) => rpc('tools/call', { name: 'add_task', arguments: { title: 'x' } }, i)))
    expect(result.statusCode).toBe(400)
    expect(calls).toHaveLength(0)
    expect((await post(Array.from({ length: 10 }, (_, i) => rpc('ping', undefined, i)))).statusCode).toBe(200)
  })

  it.each([null, [], 1, 'text', false].map((args) => [args]))('rejects malformed argument container %j without tool work', async (args) => {
    const result = await post(rpc('tools/call', { name: 'get_today', arguments: args }))
    expect(JSON.parse(result.body).error?.code).toBe(-32602)
    expect(calls).toHaveLength(0)
  })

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
      method: 'POST', headers: { authorization: 'Bearer good' },
      body: JSON.stringify(Array.from({ length: 10 }, (_, i) => rpc('tools/call', { name: 'add_task', arguments: { title: String(i) } }, i))),
    })
    expect(peak).toBe(2)
    expect(JSON.parse(result.body).map((r: { id: number }) => r.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('filters tool discovery and denies calls outside the key scope', async () => {
    const scoped: Store = { ...store, authenticate: async () => ({ name: 'Reader', scopes: ['get_today'] }) }
    const request = (body: unknown) => handleRequest(scoped, {
      method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify(body),
    })
    const list = await request(rpc('tools/list'))
    expect(JSON.parse(list.body).result.tools.map((t: { name: string }) => t.name)).toEqual(['get_today'])
    const denied = await request(rpc('tools/call', { name: 'add_task', arguments: { title: 'Forbidden' } }))
    expect(JSON.parse(denied.body).error?.code).toBe(-32602)
    expect(calls).toHaveLength(0)
  })

  it('fails closed if authentication storage fails', async () => {
    const result = await handleRequest({ ...store, authenticate: async () => { throw new Error('storage unavailable') } }, {
      method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify(rpc('initialize')),
    })
    expect(result.statusCode).toBe(503)
    expect(calls).toHaveLength(0)
  })

  it('rate limits initialization with a Retry-After response', async () => {
    const result = await handleRequest({ ...store, authenticate: async () => { throw new RateLimitError(12) } }, {
      method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify(rpc('initialize')),
    })
    expect(result.statusCode).toBe(429)
    expect(result.headers['retry-after']).toBe('12')
  })

  it('counts authenticated unsupported HTTP methods toward the request quota', async () => {
    let count = 0
    const counted: Store = { ...store, authenticate: async (token) => {
      if (++count > 1) throw new RateLimitError(30)
      return store.authenticate(token)
    } }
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
    const batch = await post([rpc('ping', undefined, 1), { jsonrpc: '2.0', method: 'notifications/initialized' }, rpc('tools/list', undefined, 2)])
    expect(JSON.parse(batch.body)).toHaveLength(2)
  })

  it('lists the tools and rejects unknown tools and methods', async () => {
    const tools = JSON.parse((await post(rpc('tools/list'))).body).result.tools.map((t: { name: string }) => t.name)
    expect(tools).toEqual(['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_today', 'publish_briefing'])
    expect(JSON.parse((await post(rpc('tools/call', { name: 'nope' }))).body).error.code).toBe(-32602)
    expect(JSON.parse((await post(rpc('wat'))).body).error.code).toBe(-32601)
  })
})

describe('add_summary', () => {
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

describe('add_note', () => {
  it('tags the agent and trims the title and text, keeping line breaks', async () => {
    const { result, stored } = await tool('add_note', { title: '  Wifi  ', text: '  Network: Home\nPassword on the router  ' })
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

  it('is refused for keys without the add_note permission', async () => {
    const limited: Store = { ...store, authenticate: async () => ({ name: 'Reader', scopes: ['get_today'] }) }
    const res = await handleRequest(limited, {
      method: 'POST',
      headers: { authorization: 'Bearer good' },
      body: JSON.stringify(rpc('tools/call', { name: 'add_note', arguments: { text: 'x' } })),
    })
    expect(JSON.parse(res.body).error.message).toMatch(/does not allow/)
    expect(calls).toHaveLength(0)
  })
})

describe('research', () => {
  it('lists notes waiting for research, oldest first, without done ones or ones made into tasks', async () => {
    notes = [
      { id: 'b', text: 'Best heat pump for a cold climate?', research: true, createdAt: '2026-11-12T10:00:00Z' },
      { id: 'a', title: 'Tires', text: 'Winter tires worth it?', source: 'Inbox agent', research: true, createdAt: '2026-11-10T10:00:00Z' },
      { id: 'c', text: 'done', research: true, findings: 'x', createdAt: '2026-11-01T10:00:00Z' },
      { id: 'd', text: 'task', research: true, taskId: 't1', createdAt: '2026-11-01T10:00:00Z' },
      { id: 'e', text: 'off', createdAt: '2026-11-01T10:00:00Z' },
    ]
    const { result } = await tool('get_research_requests', {})
    expect(result).toEqual({
      notes: [
        { id: 'a', title: 'Tires', text: 'Winter tires worth it?', addedBy: 'Inbox agent', createdAt: '2026-11-10T10:00:00Z' },
        { id: 'b', title: null, text: 'Best heat pump for a cold climate?', addedBy: 'user', createdAt: '2026-11-12T10:00:00Z' },
      ],
    })
  })

  it('posts trimmed findings tagged with the agent', async () => {
    notes = [{ id: 'a', text: 'Winter tires?', research: true }]
    const { result, stored } = await tool('post_research', { note_id: 'a', findings: '  Yes, below 45°F.\nhttps://example.com  ' })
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
    expect((await tool('add_task', { title: 'Fix gate', notes: 'Hinge screws, 2 inch' })).stored?.description).toBe('Hinge screws, 2 inch')
    expect((await tool('add_task', { title: 'Fix gate', description: 'Old name' })).stored?.description).toBe('Old name')
    expect((await tool('add_task', { title: 'x', notes: 'n'.repeat(2001) })).error).toMatch(/notes/)
  })

  it('takes a due time and a reminder', async () => {
    let t = (await tool('add_task', { title: 'Rent', due: '2026-10-23', due_time: '17:00', remind_minutes_before: 30 })).stored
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

  it.each([
    [{ repeat: 'whenever' }, /repeat: Couldn't understand/],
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
  const page = '<!doctype html><html><head><title>\n  News &mdash; Evening &amp; more &#8212; Oct. 21\n</title></head><body>hi</body></html>'

  it('takes the title from <title>, entities decoded', async () => {
    const { result, stored } = await tool('publish_briefing', { html: page, category: 'news' })
    expect(result).toEqual({ id: 'b1', title: 'News — Evening & more — Oct. 21', category: 'news', replaced: false })
    expect(stored).toMatchObject({ source: 'Grokbot', category: 'news', key: undefined })
  })

  it('prefers an explicit title and passes the key on', async () => {
    const { result, stored } = await tool('publish_briefing', { html: page, title: ' X Trends ', key: 'x-2145', category: 'social' })
    expect(result).toEqual({ id: 'b1', title: 'X Trends', category: 'social', replaced: true })
    expect(stored?.key).toBe('x-2145')
    expect(htmlTitle('<p>no title</p>')).toBeUndefined()
    expect((await tool('publish_briefing', { html: '<p>no title</p>', category: 'film' })).result?.title).toBe('Briefing')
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
