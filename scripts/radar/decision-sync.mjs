// Run with node --import tsx in a disposable, loopback-only DynamoDB Local environment.
// Argument: the directory produced by scripts/lambda-runtimes-check.ts.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { buildSchema, graphql } from 'graphql'
import { CreateTableCommand, DynamoDBClient, PutItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb'
import { decisionHandler } from '../../amplify/functions/decision/handler.ts'
import { require } from 'tsx/cjs/api'
import { createKeyAuthenticator } from '../../amplify/functions/mcp/access.ts'
import { newKey } from '../../amplify/functions/agent-keys/keys.ts'
import { openInBrief, withDemo } from './demo.mjs'

// Load the MCP handler with rrule’s CommonJS entry point.
const { handleRequest } = require('../../amplify/functions/mcp/server.ts', import.meta.url)
const endpoint = process.env.DYNAMODB_TEST_ENDPOINT
assert.equal(endpoint, 'http://127.0.0.1:18888')
const db = new DynamoDBClient({
  endpoint,
  region: 'us-east-1',
  maxAttempts: 1,
  credentials: { accessKeyId: 'FictionalLocal', secretAccessKey: 'FictionalLocalOnly' },
})
const asset = (pattern) => readFileSync(globSync(process.argv[2] + '/' + pattern)[0], 'utf8')
const schema = buildSchema('scalar AWSDateTime\nscalar AWSDate\n' + asset('*.graphql'), { assumeValidSDL: true })
const model = JSON.parse(asset('*/modelIntrospectionSchema.json'))
async function table(key) {
  const TableName = 'fictional-' + randomUUID()
  await db.send(
    new CreateTableCommand({
      TableName,
      BillingMode: 'PAY_PER_REQUEST',
      AttributeDefinitions: [{ AttributeName: key, AttributeType: 'S' }],
      KeySchema: [{ AttributeName: key, KeyType: 'HASH' }],
    }),
  )
  return TableName
}
const TableName = await table('id')
const keys = await table('keyHash')
const resolve = decisionHandler(db, TableName)
const issuing = newKey()
const other = newKey()
for (const agent of [issuing, other]) {
  await db.send(
    new PutItemCommand({
      TableName: keys,
      Item: {
        keyHash: { S: agent.hash },
        agent: { S: 'Twin' },
        scopes: { SS: ['add_summary', 'get_today'] },
        expiresAt: { S: new Date(Date.now() + 86400000).toISOString() },
      },
    }),
  )
}

async function list() {
  const { Items } = await db.send(new ScanCommand({ TableName, ConsistentRead: true }))
  return Items.map((row) => ({
    ...Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value.S])),
    revision: Number(row.revision?.N ?? 0),
    choices: row.choices.L.map(({ M }) => ({ id: M.id.S, label: M.label.S })),
  }))
}
const store = {
  authenticate: createKeyAuthenticator(db, keys),
  today: () => new Date().toISOString().slice(0, 10),
  getToday: async (date) => ({
    date,
    summaries: [],
    completedSummaries: [],
    overdue: [],
    today: [],
    waiting: [],
    taskCategories: [],
  }),
  decisions: {
    list,
    get: async (id) => (await list()).find((q) => q.id === id),
    async create({ id, text, source, requestKey, choices, expiresAt }) {
      const createdAt = new Date().toISOString()
      const fields = { id, text, source, requestKey, expiresAt, createdAt, updatedAt: createdAt }
      await db.send(
        new PutItemCommand({
          TableName,
          ConditionExpression: 'attribute_not_exists(id)',
          Item: {
            ...Object.fromEntries(Object.entries(fields).map(([key, S]) => [key, { S }])),
            choices: {
              L: choices.map(({ id: choiceId, label }) => ({ M: { id: { S: choiceId }, label: { S: label } } })),
            },
          },
        }),
      )
      return true
    },
  },
}
async function call(agent, name, args = {}) {
  const response = await handleRequest(store, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + agent.key },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/call', params: { name, arguments: args } }),
  })
  const { result } = JSON.parse(response.body)
  assert.ok(result && !result.isError)
  return result.structuredContent
}
const choices = [
  { id: 'am', label: 'Morning' },
  { id: 'pm', label: 'Afternoon' },
]
const post = async (text) =>
  (
    await call(issuing, 'add_summary', {
      text,
      decision: {
        choices,
        request_key: randomUUID(),
        expires_at: new Date(Date.now() + 3 * 3600000).toISOString(),
      },
    })
  ).id
async function read(id) {
  assert.deepEqual((await call(other, 'get_today')).decisions, [])
  return (await call(issuing, 'get_today')).decisions.find((q) => q.id === id)
}

// Separate browser contexts with fictional Amplify sessions. The local GraphQL adapter
// authenticates by exact token membership, never by trusting the submitted claims.
const sessions = new Map()
const writes = []
const checks = []
async function serve(route, device) {
  const request = route.request()
  const sub = sessions.get(request.headers().authorization)
  if (!sub) return route.fulfill({ status: 401 })
  const { query, variables } = request.postDataJSON()
  if (device.unreachable?.has(variables.id) && query.includes('decisionStatus')) {
    return route.fulfill({ json: { errors: [{ message: 'Disconnected' }] } })
  }
  const run = (args) => resolve({ identity: { sub, claims: { sub } }, arguments: args })
  const rootValue = {
    listDecisions: async () => ({ items: await list() }),
    decisionStatus(args) {
      checks.push(args.id)
      return run(args)
    },
    async respondToDecision(args) {
      writes.push(args.id)
      await device.beforeWrite?.()
      return run(args)
    },
  }
  const result = await graphql({ schema, source: query, variableValues: variables, rootValue })
  assert.deepEqual(
    result.errors?.map((e) => e.message),
    undefined,
  )
  if (result.data.respondToDecision && device.loseResponse) {
    device.loseResponse = false
    return route.fulfill({ status: 503, json: {} })
  }
  return route.fulfill({ json: result })
}

async function signedIn(open, width) {
  const device = {}
  const payload = {
    sub: 'owner',
    username: 'example',
    'cognito:username': 'example',
    jti: randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  }
  const token = 'fake.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.unsigned'
  sessions.set(token, payload.sub)
  const { page } = await open({
    width,
    before: async (tab) => {
      await tab.clock.setFixedTime(new Date())
      await tab.addInitScript((sessionToken) => {
        // Loopback-only namespaces may appear offline even with a reachable local server.
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
        const prefix = 'CognitoIdentityServiceProvider.fixture.'
        localStorage.setItem(prefix + 'LastAuthUser', 'example')
        for (const name of ['accessToken', 'idToken']) localStorage.setItem(prefix + 'example.' + name, sessionToken)
      }, token)
      await tab.route('**/graphql', (route) => serve(route, device))
      // Use synthesized model metadata and the real Amplify client for decisions.
      // Other screens use their normal demo data, without any service connections.
      await tab.route('**/src/lib/backend.ts', async (route) => {
        const response = await route.fetch()
        const config = {
          version: '1.4',
          auth: { aws_region: 'us-east-1', user_pool_id: 'us-east-1_example', user_pool_client_id: 'fixture' },
          data: {
            aws_region: 'us-east-1',
            url: new URL('/graphql', route.request().url()).href,
            default_authorization_type: 'AMAZON_COGNITO_USER_POOLS',
            model_introspection: model,
          },
        }
        const body = (await response.text())
          .replace(/const config = .*?;/, 'const config = ' + JSON.stringify(config) + ';')
          .replace(/const backendConfigured = .*?;/, 'const backendConfigured = false;')
        await route.fulfill({ response, body })
      })
      await tab.route(
        /\/src\/(main\.tsx|lib\/use(Summaries|Decisions)\.ts|components\/SignOutButton\.tsx)$/,
        async (route) => {
          const response = await route.fetch()
          const body = (await response.text()).replace('/src/lib/backend.ts', '/fixture.js')
          await route.fulfill({ response, body })
        },
      )
      await tab.route('**/fixture.js', (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `
      export { submitDecision } from '/src/lib/backend.ts'
      import { client as real } from '/src/lib/backend.ts'
      import { splashLoaded } from '/src/lib/splash.ts'
      for (const part of ['tasks', 'events']) splashLoaded(part, true)
      export const backendConfigured = true
      const Summary = { observeQuery: () => ({ subscribe({ next }) {
        next({ items: [], isSynced: true })
        return { unsubscribe() {} }
      } }) }
      export const client = { models: { Decision: real.models.Decision, Summary }, queries: real.queries, mutations: real.mutations }
    `,
        }),
      )
    },
  })
  const brief = page.getByRole('region', { name: 'Your brief' })
  const question = (name) => brief.getByRole('article', { name })
  const tap = async (name, choice) => {
    await openInBrief(question(name))
    await question(name).getByRole('button', { name: choice, exact: true }).click()
  }
  const refresh = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  return Object.assign(device, { page, brief, question, tap, refresh })
}

await withDemo('current', async (open) => {
  const phone = await signedIn(open, 375)
  const desktop = await signedIn(open, 1216)
  const both = async (fn) => Promise.all([phone, desktop].map(fn))
  const text = 'Which visit?'
  const id = await post(text)
  await both((d) => d.question(text).waitFor({ timeout: 20000 }))
  console.log('Both signed-in sessions received the post without reload')
  phone.loseResponse = true
  await phone.tap(text, 'Morning')
  await phone.brief.getByRole('status').filter({ hasText: 'Answer saved · Morning' }).waitFor({ timeout: 10000 })
  assert.deepEqual(writes, [id])
  assert.ok(checks.includes(id))
  const answer = await read(id)
  assert.equal(answer.choiceId, 'am')
  await both((d) => d.brief.getByText(/1 done/).waitFor({ timeout: 20000 }))
  await both((d) => d.page.reload())
  await both((d) => d.brief.getByText(/1 done/).waitFor())
  assert.deepEqual(await read(id), answer)
  console.log(
    'Dropped 503 after commit, one POST, confirmed via status, both reloaded, private MCP readback',
    answer.answeredAt,
  )

  async function show(name) {
    const postedId = await post(name)
    await both((d) => d.refresh())
    await both((d) => d.question(name).waitFor({ timeout: 5000 }))
    return postedId
  }
  const races = []
  for (const second of ['Afternoon', 'Dismiss']) {
    const name = 'Morning or ' + second + '?'
    const shownId = await show(name)
    const barrier = Promise.withResolvers()
    let waiting = 0
    phone.beforeWrite = desktop.beforeWrite = () => {
      if (++waiting === 2) barrier.resolve()
      return barrier.promise
    }
    await Promise.all([phone.tap(name, 'Morning'), desktop.tap(name, second)])
    await both((d) => d.question(name).waitFor({ state: 'detached', timeout: 6000 }))
    delete phone.beforeWrite
    delete desktop.beforeWrite
    assert.equal(waiting, 2)
    const winner = await read(shownId)
    assert.ok(winner.status === 'answered' || (second === 'Dismiss' && winner.status === 'dismissed'))
    const state = await resolve({
      identity: { sub: 'owner', claims: { sub: 'owner' } },
      arguments: { id: shownId, createdAt: (await list()).find((q) => q.id === shownId).createdAt },
    })
    assert.equal(state.revision, 1)
    races.push(state)
    if (state.answeredAt) assert.equal(winner.answeredAt, state.answeredAt)
    const label = winner.choiceLabel ?? 'dismissed'
    await both((d) => d.brief.getByRole('status').filter({ hasText: label }).waitFor())
    assert.deepEqual(await read(shownId), winner)
    console.log(name, label, state.answeredAt ?? state.dismissedAt)
  }
  await both((d) => d.page.reload())
  await both((d) => d.brief.getByText(/3 done/).waitFor())
  for (const winner of races) {
    const { id: winnerId, createdAt } = winner
    const reloaded = await decisionHandler(
      db,
      TableName,
    )({
      identity: { sub: 'owner', claims: { sub: 'owner' } },
      arguments: { id: winnerId, createdAt },
    })
    assert.deepEqual(reloaded, winner)
  }
  console.log('Fresh reads after both reloads preserved each winner and server timestamp')
  const snooze = 'When should I return?'
  const snoozedId = await show(snooze)
  const held = Promise.withResolvers()
  const started = Promise.withResolvers()
  desktop.beforeWrite = () => {
    started.resolve()
    return held.promise
  }
  await desktop
    .question(snooze)
    .getByRole('button', { name: 'Morning' })
    .evaluate((button) => {
      button.click()
      button.click()
    })
  await started.promise
  await phone.tap(snooze, 'Snooze question')
  await phone.tap(snooze, 'For an hour')
  await phone.question(snooze).waitFor({ state: 'detached' })
  held.resolve()
  await desktop.brief.getByRole('status').filter({ hasText: 'Already snoozed' }).waitFor()
  delete desktop.beforeWrite
  assert.equal(writes.filter((w) => w === snoozedId).length, 2)
  const asleep = await read(snoozedId)
  assert.equal(asleep.status, 'snoozed')
  assert.equal(asleep.choiceId, undefined)
  console.log('Double tap, snooze and stale answer', asleep.snoozedUntil)

  const offline = 'Leave at the door?'
  const offlineId = await show(offline)
  const network = (online) =>
    phone.page.evaluate((isOnline) => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: isOnline })
      window.dispatchEvent(new Event(isOnline ? 'online' : 'offline'))
    }, online)
  await network(false)
  await phone
    .question(offline)
    .getByText(/Read-only/)
    .waitFor()
  for (const button of await phone.question(offline).locator('button:not(.brief-row)').all())
    assert.ok(await button.isDisabled())
  await desktop.tap(offline, 'Dismiss')
  await desktop.question(offline).waitFor({ state: 'detached' })
  await network(true)
  await both((d) => d.brief.getByText(/4 done/).waitFor())
  assert.equal(writes.filter((w) => w === offlineId).length, 1)
  assert.equal((await read(offlineId)).status, 'dismissed')
  console.log('Offline read-only, no replay, counts matched on reconnect')

  const lost = 'Hold the delivery?'
  const lostId = await show(lost)
  const second = 'Which window?'
  const secondId = await show(second)
  const urgent = 'Which pickup?'
  const urgentId = await show(urgent)
  phone.unreachable = new Set([lostId, secondId])
  const hold = Promise.withResolvers()
  const saving = Promise.withResolvers()
  phone.beforeWrite = () => {
    saving.resolve()
    return hold.promise
  }
  phone.loseResponse = true
  await phone.tap(lost, 'Dismiss')
  await saving.promise
  await openInBrief(phone.question(second))
  assert.ok(await phone.question(second).getByRole('button', { name: 'Morning', exact: true }).isEnabled())
  hold.resolve()
  delete phone.beforeWrite
  await phone.brief.getByRole('alert').filter({ hasText: 'Dismissal unconfirmed' }).waitFor()
  phone.loseResponse = true
  await phone.tap(second, 'Afternoon')
  const uncertain = (action) => phone.brief.getByRole('alert').filter({ hasText: action + ' unconfirmed' })
  await uncertain('Answer').waitFor()
  await phone.page.reload()
  await uncertain('Dismissal').waitFor()
  await uncertain('Answer').waitFor()
  await phone.tap(urgent, 'Morning')
  await phone.brief.getByRole('status').filter({ hasText: 'Answer saved · Morning' }).waitFor()
  assert.equal((await read(urgentId)).choiceId, 'am')
  phone.unreachable.delete(secondId)
  await phone.refresh()
  await phone.brief.getByRole('status').filter({ hasText: 'Answer saved · Afternoon' }).waitFor()
  assert.equal((await read(secondId)).choiceId, 'pm')
  await phone.page.reload()
  await uncertain('Dismissal').waitFor()
  assert.equal(await uncertain('Answer').count(), 0)
  for (const questionId of [secondId, urgentId]) assert.equal(writes.filter((w) => w === questionId).length, 1)
  console.log('Independent saving, two unconfirmed results across reload, urgent answer and selective recovery')
  phone.unreachable.clear()
  await phone.refresh()
  await phone.brief
    .getByRole('status')
    .filter({ hasText: /dismissed/ })
    .waitFor()
  assert.equal(writes.filter((w) => w === lostId).length, 1)
  assert.equal((await read(lostId)).status, 'dismissed')
  console.log('Unconfirmed dismissal survived reload and recovered with a read only')

  const last = 'Collect tomorrow?'
  await show(last)
  await both(async (d) => {
    const holdWrite = Promise.withResolvers()
    const writeStarted = Promise.withResolvers()
    d.beforeWrite = () => {
      writeStarted.resolve()
      return holdWrite.promise
    }
    await d.tap(last, 'Morning')
    await writeStarted.promise
    if (d === phone) {
      await d.page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /^More/ }).click()
      await d.page.getByRole('button', { name: /^Notifications & Settings/ }).click()
      await d.page.getByRole('button', { name: 'Sign out', exact: true }).click()
    } else {
      await d.page.evaluate(() => {
        for (const k of Object.keys(localStorage))
          if (k.startsWith('CognitoIdentityServiceProvider.')) localStorage.removeItem(k)
        document.dispatchEvent(new Event('visibilitychange'))
      })
    }
    await d.brief.waitFor({ state: 'detached' })
    holdWrite.resolve()
    await d.page.waitForTimeout(900)
    assert.deepEqual(
      await d.page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cc-data-decision'))),
      [],
    )
  })
  console.log('Sign-out and confirmed session loss cleared copies and ignored late responses')
})
