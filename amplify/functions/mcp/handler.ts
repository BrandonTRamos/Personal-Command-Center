import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/mcp'
import type { Schema } from '../../data/resource'
import type { Account, AccountKind, Balance, HomeFact, Note, NoteFollowUp, Order, Task, Vendor } from '../../../src/data/types'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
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
import { isKind, isRhythm } from '../../../src/lib/netWorth'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
const client = generateClient<Schema>({ authMode: 'iam' })
const dynamo = new DynamoDBClient({})

const KEYS_TABLE = process.env.AGENT_KEYS_TABLE
const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'

/** Follows `nextToken` until a list query is exhausted. */
async function listAll<T>(
  page: (nextToken?: string) => Promise<{ data: T[]; nextToken?: string | null; errors?: unknown }>,
): Promise<T[]> {
  const items: T[] = []
  let nextToken: string | undefined
  do {
    const res = await page(nextToken)
    if (res.errors) throw new Error(`List failed: ${JSON.stringify(res.errors)}`)
    items.push(...res.data)
    nextToken = res.nextToken ?? undefined
  } while (nextToken)
  return items
}

function checked<T>(res: { data: T | null; errors?: unknown }): T {
  if (res.errors || !res.data) throw new Error(`Write failed: ${JSON.stringify(res.errors)}`)
  return res.data
}

type NoteRow = Schema['Note']['type']

function toNote(n: NoteRow): Note {
  return {
    id: n.id,
    title: n.title ?? undefined,
    text: n.text,
    source: n.source ?? undefined,
    taskId: n.taskId ?? undefined,
    research: n.research ?? undefined,
    findings: n.findings ?? undefined,
    researchSource: n.researchSource ?? undefined,
    researchedAt: n.researchedAt ?? undefined,
    researchSeenAt: n.researchSeenAt ?? undefined,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  }
}

type FollowUpRow = Schema['NoteFollowUp']['type']

function toFollowUp(f: FollowUpRow): NoteFollowUp {
  return {
    id: f.id,
    noteId: f.noteId,
    question: f.question,
    answer: f.answer ?? undefined,
    answeredBy: f.answeredBy ?? undefined,
    answeredAt: f.answeredAt ?? undefined,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }
}

type OrderRow = Schema['Order']['type']

function toOrder(o: OrderRow): Order {
  return {
    id: o.id,
    item: o.item,
    store: o.store ?? undefined,
    status: o.status ?? 'ordered',
    eta: o.eta ?? undefined,
    etaLatest: o.etaLatest ?? undefined,
    carrier: o.carrier ?? undefined,
    tracking: o.tracking ?? undefined,
    trackingUrl: o.trackingUrl ?? undefined,
    orderNumber: o.orderNumber ?? undefined,
    orderUrl: o.orderUrl ?? undefined,
    notes: o.notes ?? undefined,
    source: o.source ?? undefined,
    statusAt: o.statusAt ?? undefined,
    statusBy: o.statusBy ?? undefined,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  }
}

type HomeFactRow = Schema['HomeFact']['type']

function toHomeFact(f: HomeFactRow): HomeFact {
  return {
    id: f.id,
    label: f.label,
    value: f.value,
    area: f.area,
    source: f.source ?? undefined,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }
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

type VendorRow = Schema['Vendor']['type']

function toVendor(v: VendorRow): Vendor {
  return {
    id: v.id,
    name: v.name,
    phone: v.phone ?? undefined,
    email: v.email ?? undefined,
    services: v.services ?? undefined,
    notes: v.notes ?? undefined,
    source: v.source ?? undefined,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }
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

type AccountRow = Schema['NetWorthAccount']['type']
type BalanceRow = Schema['NetWorthBalance']['type']

const toAccount = (a: AccountRow): Account => ({
  id: a.id,
  name: a.name,
  kind: a.kind as AccountKind,
  heldAt: a.heldAt ?? undefined,
  updateEvery: isRhythm(a.updateEvery) ? a.updateEvery : undefined,
  closedOn: a.closedOn ?? undefined,
  createdAt: a.createdAt,
  updatedAt: a.updatedAt,
})
const toBalance = (b: BalanceRow): Balance => ({ id: b.id, accountId: b.accountId, date: b.date, amount: b.amount, source: b.source ?? undefined })

/** A write refused because the row's existence changed since it was read (another device created or deleted it). */
const existenceChanged = (errors: unknown) =>
  Array.isArray(errors) && errors.some((e: { errorType?: string; message?: string }) => /ConditionalCheckFailed/i.test(e.errorType ?? '') || /conditional request failed/i.test(e.message ?? ''))

const netWorth: NetWorthStore = {
  async accounts() {
    // An Account with an unknown Kind is left out, as the app does.
    return (await listAll((nextToken) => client.models.NetWorthAccount.list({ limit: PAGE_SIZE, nextToken }))).filter((a) => isKind(a.kind)).map(toAccount)
  },
  async balances() {
    return (await listAll((nextToken) => client.models.NetWorthBalance.list({ limit: PAGE_SIZE, nextToken }))).map(toBalance)
  },
  async saveBalance(balance, replaces) {
    const row = { id: balance.id, accountId: balance.accountId, date: balance.date, amount: balance.amount, source: balance.source ?? null }
    const run = (kind: 'create' | 'update') => (kind === 'create' ? client.models.NetWorthBalance.create(row) : client.models.NetWorthBalance.update(row))
    // One per Account per day, the same id from every device: like the app, try the other write if this one was refused.
    const [first, second] = replaces ? (['update', 'create'] as const) : (['create', 'update'] as const)
    const res = await run(first)
    checked(existenceChanged(res.errors) ? await run(second) : res)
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
    return taskCategories(await listAll((nextToken) => client.models.Task.list({ limit: PAGE_SIZE, nextToken })))
  },

  async getToday(date): Promise<TodaySnapshot> {
    const localDate = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date(iso))
    const [listed, open, categories] = await Promise.all([
      listAll((nextToken) => client.models.Summary.list({ filter: briefDayFilter(date), limit: PAGE_SIZE, nextToken })),
      listAll((nextToken) => client.models.Task.list({ filter: { done: { eq: false } }, limit: PAGE_SIZE, nextToken })),
      store.taskCategories(),
    ])
    // Waiting tasks are listed on their own, not as overdue or due today.
    const due = open.filter((t) => !t.maintenanceArchived && !isWaiting(t) && t.due && t.due <= date)
    const waiting = open
      .filter(t => !t.maintenanceArchived && isWaiting(t))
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
      taskCategories: categories,
    }
  },

  async publishBriefing({ title, html, source, category, key }) {
    const publishedAt = new Date().toISOString()
    const existing = key
      ? await listAll((nextToken) =>
          client.models.Briefing.list({ filter: { source: { eq: source }, replaceKey: { eq: key } }, limit: PAGE_SIZE, nextToken }),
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
