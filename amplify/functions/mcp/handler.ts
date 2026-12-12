import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/mcp'
import type { Schema } from '../../data/resource'
import type { Task } from '../../../src/data/types'
import { toDecision, toFollowUp, toHomeFact, toNote, toOrder, toVendor } from '../../../src/lib/modelRows'
import { listAll, PAGE_SIZE } from '../../../src/lib/pageSize'
import { briefDayFilter, onBriefDay } from '../../../src/lib/briefDay'
import { ruleLabel } from '../../../src/lib/repeat'
import { taskCategories } from '../../../src/lib/tasks'
import { reminderLabel } from '../../../src/lib/taskTime'
import { isWaiting } from '../../../src/lib/waiting'
import { handleRequest, type Store, type TodaySnapshot } from './server'
import { maintenanceDataStore } from '../../../src/lib/maintenanceDataStore'
import { maintenanceMutation } from '../../../src/lib/maintenanceMutation'
import { taskUpdateFields } from '../../../src/lib/taskRecord'
import type { GraphQLQuery } from 'aws-amplify/api'
import { createKeyAuthenticator } from './access'
import type { HomeFactStore, VendorStore } from './homeProfile'
import type { NetWorthStore } from './netWorth'
import { accountsFromRows, balanceFromRow, holdingsFromRow, saveBalanceRow } from '../../../src/lib/netWorthRows'
import { NET_WORTH_SETTINGS_ID, startDateFromRow } from '../../../src/lib/netWorthSettings'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
const client = generateClient<Schema>({ authMode: 'iam' })
const dynamo = new DynamoDBClient({})

const KEYS_TABLE = process.env.AGENT_KEYS_TABLE
const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'

function checked<T>(res: { data: T | null; errors?: unknown }): T {
  if (res.errors || !res.data) throw new Error(`Write failed: ${JSON.stringify(res.errors)}`)
  return res.data
}

const homeFacts: HomeFactStore = {
  async list() {
    return (await listAll((nextToken) => client.models.HomeFact.list({ limit: PAGE_SIZE, nextToken }))).map(toHomeFact)
  },
  async create(input) {
    return toHomeFact(checked(await client.models.HomeFact.create(input)))
  },
  async update(id, { label, value, area }) {
    return toHomeFact(checked(await client.models.HomeFact.update({ id, label, value, area })))
  },
  async remove(id) {
    checked(await client.models.HomeFact.delete({ id }))
  },
}

const vendors: VendorStore = {
  async list() {
    return (await listAll((nextToken) => client.models.Vendor.list({ limit: PAGE_SIZE, nextToken }))).map(toVendor)
  },
  async create(input) {
    return toVendor(checked(await client.models.Vendor.create(input)))
  },
  async update(id, { name, phone, email, services, notes }) {
    // A field left out was cleared: write null so it goes, as the app does.
    return toVendor(checked(await client.models.Vendor.update({ id, name, phone: phone ?? null, email: email ?? null, services: services ?? null, notes: notes ?? null })))
  },
  async remove(id) {
    checked(await client.models.Vendor.delete({ id }))
  },
}

const netWorth: NetWorthStore = {
  async accounts() {
    // An Account with an unknown Kind is left out, as the app does.
    return accountsFromRows(await listAll((nextToken) => client.models.NetWorthAccount.list({ limit: PAGE_SIZE, nextToken })))
  },
  async balances() {
    return (await listAll((nextToken) => client.models.NetWorthBalance.list({ limit: PAGE_SIZE, nextToken }))).map(balanceFromRow)
  },
  async saveBalance(balance, replaces) {
    // One per Account per day, the same id from every device: like the app, try the other write if this one was refused.
    checked(await saveBalanceRow(balance, replaces, { create: (row) => client.models.NetWorthBalance.create(row), update: (row) => client.models.NetWorthBalance.update(row) }))
  },
  async deleteHoldings(id) {
    const res = await client.models.NetWorthHoldings.delete({ id })
    if (res.errors) throw new Error(`Delete failed: ${JSON.stringify(res.errors)}`)
  },
  async holdings() {
    return (await listAll((nextToken) => client.models.NetWorthHoldings.list({ limit: PAGE_SIZE, nextToken }))).map(holdingsFromRow)
  },
  async startDate() {
    const { data, errors } = await client.models.NetWorthSettings.get({ id: NET_WORTH_SETTINGS_ID })
    if (errors?.length) throw new Error(`Get failed: ${JSON.stringify(errors)}`)
    return startDateFromRow(data)
  },
}

const maintenance = maintenanceDataStore({
  get: id => client.models.Task.get({ id }),
  list: nextToken => client.models.Task.list({ limit: PAGE_SIZE, nextToken }),
  create: task => { const { createdAt, updatedAt, ...fields } = task; void createdAt; void updatedAt; return client.models.Task.create(fields) },
  update: (id, patch, expected) => expected
    ? maintenanceMutation((query, variables) => client.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables, authMode: 'iam' }), 'update', id, patch, expected)
    : client.models.Task.update({ ...taskUpdateFields(patch), id }),
  remove: (id, expected) => expected
    ? maintenanceMutation((query, variables) => client.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables, authMode: 'iam' }), 'delete', id, {}, expected)
    : client.models.Task.delete({ id }),
})

const store: Store = {
  maintenance,
  homeFacts,
  vendors,
  netWorth,
  decisions: {
    async create(input) {
      // AppSync create uses a conditional PutItem (id must be absent), stamps
      // createdAt and publishes the full row to signed-in subscribers.
      const { data, errors } = await client.models.Decision.create(input)
      if (errors?.some(e => 'errorType' in e && e.errorType === 'DynamoDB:ConditionalCheckFailedException')) return false
      if (errors?.length || !data) throw new Error('Could not save the question')
      return true
    },
    async get(id) {
      const { data, errors } = await client.models.Decision.get({ id })
      if (errors?.length) throw new Error('Could not read the question')
      return data ? { ...toDecision(data), requestKey: data.requestKey, requestDate: data.requestDate ?? undefined } : undefined
    },
    async list() {
      const rows = await listAll(nextToken => client.models.Decision.list({ limit: PAGE_SIZE, nextToken }))
      return rows.map(row => ({ ...toDecision(row), requestKey: row.requestKey }))
    },
  },
  authenticate: createKeyAuthenticator(dynamo, KEYS_TABLE),

  today() {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())
  },

  async addSummary({ date, source, text, links }) {
    const { id } = checked(await client.models.Summary.create({ date, source, text, links }))
    return { id }
  },

  async addTask({ title, due, dueTime, remindBefore, remindAt, note, description, priority, category, source, repeat, repeatFrom, waitingOn, followUp }) {
    const { id } = checked(
      await client.models.Task.create({
        title,
        due,
        dueTime,
        remindBefore,
        remindAt,
        note,
        description,
        priority: priority ?? 'normal',
        category,
        source,
        repeat,
        repeatFrom,
        ...(waitingOn ? { waitingSince: new Date().toISOString(), waitingOn, followUp } : {}),
        done: false,
      }),
    )
    return { id }
  },

  async addNote({ title, text, source }) {
    const { id } = checked(await client.models.Note.create({ title, text, source }))
    return { id }
  },

  async researchNotes() {
    const rows = await listAll((nextToken) => client.models.Note.list({ filter: { research: { eq: true } }, limit: PAGE_SIZE, nextToken }))
    return rows.map(toNote)
  },

  async getNote(id) {
    const { data, errors } = await client.models.Note.get({ id })
    if (errors) throw new Error(`Get failed: ${JSON.stringify(errors)}`)
    return data ? toNote(data) : null
  },

  async postResearch({ id, findings, source }) {
    checked(await client.models.Note.update({ id, findings, researchSource: source, researchedAt: new Date().toISOString() }))
  },

  async followUps() {
    const rows = await listAll((nextToken) => client.models.NoteFollowUp.list({ limit: PAGE_SIZE, nextToken }))
    return rows.map(toFollowUp)
  },

  async getFollowUp(id) {
    const { data, errors } = await client.models.NoteFollowUp.get({ id })
    if (errors) throw new Error(`Get failed: ${JSON.stringify(errors)}`)
    return data ? toFollowUp(data) : null
  },

  async answerFollowUp({ id, answer, source }) {
    checked(await client.models.NoteFollowUp.update({ id, answer, answeredBy: source, answeredAt: new Date().toISOString() }))
  },

  async listOrders() {
    return (await listAll((nextToken) => client.models.Order.list({ limit: PAGE_SIZE, nextToken }))).map(toOrder)
  },

  async getOrder(id) {
    const { data, errors } = await client.models.Order.get({ id })
    if (errors) throw new Error(`Get failed: ${JSON.stringify(errors)}`)
    return data ? toOrder(data) : null
  },

  async addOrder(input) {
    const { id } = checked(await client.models.Order.create(input))
    return { id }
  },

  async updateOrder(id, fields, status) {
    // Every field is written, so ones left out of `fields` are cleared (null).
    const row = checked(
      await client.models.Order.update({
        id,
        item: fields.item,
        status: fields.status,
        store: fields.store ?? null,
        eta: fields.eta ?? null,
        etaLatest: fields.etaLatest ?? null,
        carrier: fields.carrier ?? null,
        tracking: fields.tracking ?? null,
        trackingUrl: fields.trackingUrl ?? null,
        orderNumber: fields.orderNumber ?? null,
        orderUrl: fields.orderUrl ?? null,
        notes: fields.notes ?? null,
        statusAt: status.at ?? null,
        statusBy: status.by ?? null,
      }),
    )
    return toOrder(row)
  },

  async taskCategories() {
    return taskCategories(await listAll((nextToken) => client.models.Task.list({ selectionSet: ['category'], limit: PAGE_SIZE, nextToken })))
  },

  async getToday(date): Promise<TodaySnapshot> {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE })
    const localDate = (iso: string) => day.format(new Date(iso))
    // Categories include completed tasks. The same pages supply the open list, without a second Task scan.
    const [listed, tasks] = await Promise.all([
      listAll(nextToken => client.models.Summary.list({
        filter: briefDayFilter(date), limit: PAGE_SIZE, nextToken,
        selectionSet: ['id', 'date', 'source', 'text', 'completedAt', 'snoozedUntil', 'taskId'],
      })),
      listAll(nextToken => client.models.Task.list({
        limit: PAGE_SIZE, nextToken,
        selectionSet: [
          'id', 'title', 'done', 'due', 'dueTime', 'remindAt', 'remindBefore', 'priority', 'source', 'note',
          'category', 'repeat', 'repeatFrom', 'maintenanceArchived', 'waitingSince', 'waitingOn', 'followUp',
        ],
      })),
    ])
    const open = tasks.filter(t => t.done === false && !t.maintenanceArchived)
    // Waiting tasks are listed on their own, not as overdue or due today.
    const due = open.filter((t) => !isWaiting(t) && t.due && t.due <= date)
    const waiting = open
      .filter(isWaiting)
      .sort((a, b) => (a.waitingSince ?? '').localeCompare(b.waitingSince ?? ''))
    const view = (t: (typeof open)[number]) => ({
      id: t.id,
      title: t.title,
      due: t.due ?? null,
      dueTime: t.dueTime ?? null,
      reminder: (t.dueTime && reminderLabel(t)) || null,
      priority: t.priority ?? 'normal',
      source: t.source ?? null,
      note: t.note ?? null,
      category: t.category ?? null,
      repeat: t.repeat ? ruleLabel(t.repeat, t.repeatFrom ?? 'due') : null,
    })
    const summaries = listed.filter((s) => onBriefDay(s, date, localDate))
    const now = new Date().toISOString()
    return {
      date,
      summaries: summaries
        .filter((s) => !s.completedAt)
        .map((s) => ({
          id: s.id,
          text: s.text,
          source: s.source,
          ...(s.snoozedUntil && s.snoozedUntil > now ? { snoozedUntil: s.snoozedUntil } : {}),
        })),
      completedSummaries: summaries
        .filter((s) => s.completedAt)
        .map((s) => ({
          id: s.id,
          text: s.text,
          source: s.source,
          completedAt: s.completedAt!,
          ...(s.taskId ? { movedToTask: true } : {}),
        })),
      overdue: due.filter((t) => (t.due ?? '') < date).map(view),
      today: due.filter((t) => t.due === date).map(view),
      waiting: waiting.map((t) => ({
        ...view(t),
        waitingOn: t.waitingOn ?? null,
        waitingSince: t.waitingSince!,
        followUp: t.followUp ?? null,
      })),
      taskCategories: taskCategories(tasks),
    }
  },

  async publishBriefing({ title, html, source, category, key }) {
    const publishedAt = new Date().toISOString()
    const existing = key
      ? await listAll((nextToken) =>
          client.models.Briefing.list({ filter: { source: { eq: source }, replaceKey: { eq: key } }, selectionSet: ['id', 'publishedAt'], limit: PAGE_SIZE, nextToken }),
        )
      : []
    const match = existing.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0]
    if (match) {
      const body = await client.models.BriefingBody.update({ id: match.id, html })
      if (!body.data) checked(await client.models.BriefingBody.create({ id: match.id, html }))
      // Cleared so the new version shows as unread.
      checked(await client.models.Briefing.update({ id: match.id, title, category, publishedAt, readAt: null }))
      return { id: match.id, replaced: true }
    }
    // Body first: the app lists Briefing rows, so one never appears before its page exists.
    const id = crypto.randomUUID()
    checked(await client.models.BriefingBody.create({ id, html }))
    checked(await client.models.Briefing.create({ id, title, source, category, publishedAt, replaceKey: key }))
    return { id, replaced: false }
  },
}

type FunctionUrlEvent = {
  requestContext: { http: { method: string } }
  headers: Record<string, string | undefined>
  body?: string
  isBase64Encoded?: boolean
}

export const handler = async (event: FunctionUrlEvent) => {
  const raw = event.body ?? ''
  const body = event.isBase64Encoded ? Buffer.from(raw, 'base64').toString('utf8') : raw
  return handleRequest(store, { method: event.requestContext.http.method, headers: event.headers, body })
}
