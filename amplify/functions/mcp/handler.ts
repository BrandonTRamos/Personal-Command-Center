import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { env } from '$amplify/env/mcp'
import { toDecision, toFollowUp, toHomeFact, toNote, toOrder, toVendor } from '../../../src/lib/modelRows'
import { listAll, PAGE_SIZE } from '../../../src/lib/pageSize'
import { briefDayFilter, onBriefDay } from '../../../src/lib/briefDay'
import { ruleLabel } from '../../../src/lib/repeat'
import { taskCategories } from '../../../src/lib/tasks'
import { reminderLabel } from '../../../src/lib/taskTime'
import { isWaiting } from '../../../src/lib/waiting'
import { handleRequest, type Store, type TodaySnapshot } from './server'
import { createKeyAuthenticator } from './access'
import type { HomeFactStore, VendorStore } from './homeProfile'
import type { NetWorthStore } from './netWorth'
import { accountsFromRows, balanceFromRow, holdingsFromRow, saveBalanceRow } from '../../../src/lib/netWorthRows'
import { NET_WORTH_SETTINGS_ID, startDateFromRow } from '../../../src/lib/netWorthSettings'
import { checked, checkedGet, iamMaintenanceStore, initDataClient } from '../../runtime/dataClient'

const client = await initDataClient(env)
const dynamo = new DynamoDBClient({})
const KEYS_TABLE = process.env.AGENT_KEYS_TABLE
const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'
const list = <T>(
  fn: (nextToken?: string | null) => Promise<{ data: T[]; nextToken?: string | null; errors?: unknown }>,
) => listAll(fn)

const homeFacts: HomeFactStore = {
  list: async () =>
    (await list((nextToken) => client.models.HomeFact.list({ limit: PAGE_SIZE, nextToken }))).map(toHomeFact),
  create: async (input) => toHomeFact(checked(await client.models.HomeFact.create(input))),
  update: async (id, { label, value, area }) =>
    toHomeFact(checked(await client.models.HomeFact.update({ id, label, value, area }))),
  remove: async (id) => {
    checked(await client.models.HomeFact.delete({ id }))
  },
}

const vendors: VendorStore = {
  list: async () =>
    (await list((nextToken) => client.models.Vendor.list({ limit: PAGE_SIZE, nextToken }))).map(toVendor),
  create: async (input) => toVendor(checked(await client.models.Vendor.create(input))),
  update: async (id, { name, phone, email, services, notes }) =>
    toVendor(
      checked(
        await client.models.Vendor.update({
          id,
          name,
          phone: phone ?? null,
          email: email ?? null,
          services: services ?? null,
          notes: notes ?? null,
        }),
      ),
    ),
  remove: async (id) => {
    checked(await client.models.Vendor.delete({ id }))
  },
}

const netWorth: NetWorthStore = {
  accounts: async () =>
    accountsFromRows(await list((nextToken) => client.models.NetWorthAccount.list({ limit: PAGE_SIZE, nextToken }))),
  balances: async () =>
    (await list((nextToken) => client.models.NetWorthBalance.list({ limit: PAGE_SIZE, nextToken }))).map(
      balanceFromRow,
    ),
  saveBalance: async (balance, replaces) => {
    checked(
      await saveBalanceRow(balance, replaces, {
        create: (r) => client.models.NetWorthBalance.create(r),
        update: (r) => client.models.NetWorthBalance.update(r),
      }),
    )
  },
  deleteHoldings: async (id) => {
    const res = await client.models.NetWorthHoldings.delete({ id })
    if (res.errors) throw new Error(`Delete failed: ${JSON.stringify(res.errors)}`)
  },
  holdings: async () =>
    (await list((nextToken) => client.models.NetWorthHoldings.list({ limit: PAGE_SIZE, nextToken }))).map(
      holdingsFromRow,
    ),
  startDate: async () =>
    startDateFromRow(checkedGet(await client.models.NetWorthSettings.get({ id: NET_WORTH_SETTINGS_ID }))),
}

const maintenance = iamMaintenanceStore(client)

const store: Store = {
  maintenance,
  homeFacts,
  vendors,
  netWorth,
  decisions: {
    async create(input) {
      const { data, errors } = await client.models.Decision.create(input)
      if (errors?.some((e) => 'errorType' in e && e.errorType === 'DynamoDB:ConditionalCheckFailedException'))
        return false
      if (errors?.length || !data) throw new Error('Could not save the question')
      return true
    },
    async get(id) {
      const { data, errors } = await client.models.Decision.get({ id })
      if (errors?.length) throw new Error('Could not read the question')
      return data
        ? { ...toDecision(data), requestKey: data.requestKey, requestDate: data.requestDate ?? undefined }
        : undefined
    },
    list: async () =>
      (await list((nextToken) => client.models.Decision.list({ limit: PAGE_SIZE, nextToken }))).map((row) => ({
        ...toDecision(row),
        requestKey: row.requestKey,
      })),
  },
  authenticate: createKeyAuthenticator(dynamo, KEYS_TABLE),
  today: () => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date()),
  addSummary: async (input) => ({ id: checked(await client.models.Summary.create(input)).id }),
  addTask: async ({ priority, waitingOn, followUp, ...rest }) => ({
    id: checked(
      await client.models.Task.create({
        ...rest,
        priority: priority ?? 'normal',
        done: false,
        ...(waitingOn ? { waitingSince: new Date().toISOString(), waitingOn, followUp } : {}),
      }),
    ).id,
  }),
  addNote: async (input) => ({ id: checked(await client.models.Note.create(input)).id }),
  researchNotes: async () =>
    (
      await list((nextToken) =>
        client.models.Note.list({ filter: { research: { eq: true } }, limit: PAGE_SIZE, nextToken }),
      )
    ).map(toNote),
  getNote: async (id) => {
    const d = checkedGet(await client.models.Note.get({ id }))
    return d ? toNote(d) : null
  },
  postResearch: async ({ id, findings, source }) => {
    checked(
      await client.models.Note.update({ id, findings, researchSource: source, researchedAt: new Date().toISOString() }),
    )
  },
  followUps: async () =>
    (await list((nextToken) => client.models.NoteFollowUp.list({ limit: PAGE_SIZE, nextToken }))).map(toFollowUp),
  getFollowUp: async (id) => {
    const d = checkedGet(await client.models.NoteFollowUp.get({ id }))
    return d ? toFollowUp(d) : null
  },
  answerFollowUp: async ({ id, answer, source }) => {
    checked(
      await client.models.NoteFollowUp.update({ id, answer, answeredBy: source, answeredAt: new Date().toISOString() }),
    )
  },
  listOrders: async () =>
    (await list((nextToken) => client.models.Order.list({ limit: PAGE_SIZE, nextToken }))).map(toOrder),
  getOrder: async (id) => {
    const d = checkedGet(await client.models.Order.get({ id }))
    return d ? toOrder(d) : null
  },
  addOrder: async (input) => ({ id: checked(await client.models.Order.create(input)).id }),
  updateOrder: async (id, f, status) =>
    toOrder(
      checked(
        await client.models.Order.update({
          id,
          item: f.item,
          status: f.status,
          store: f.store ?? null,
          eta: f.eta ?? null,
          etaLatest: f.etaLatest ?? null,
          carrier: f.carrier ?? null,
          tracking: f.tracking ?? null,
          trackingUrl: f.trackingUrl ?? null,
          orderNumber: f.orderNumber ?? null,
          orderUrl: f.orderUrl ?? null,
          notes: f.notes ?? null,
          statusAt: status.at ?? null,
          statusBy: status.by ?? null,
        }),
      ),
    ),
  taskCategories: async () =>
    taskCategories(
      await list((nextToken) => client.models.Task.list({ selectionSet: ['category'], limit: PAGE_SIZE, nextToken })),
    ),

  async getToday(date): Promise<TodaySnapshot> {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE })
    const localDate = (iso: string) => day.format(new Date(iso))
    const [listed, tasks] = await Promise.all([
      list((nextToken) =>
        client.models.Summary.list({
          filter: briefDayFilter(date),
          limit: PAGE_SIZE,
          nextToken,
          selectionSet: ['id', 'date', 'source', 'text', 'kind', 'completedAt', 'snoozedUntil', 'taskId'],
        }),
      ),
      list((nextToken) =>
        client.models.Task.list({
          limit: PAGE_SIZE,
          nextToken,
          selectionSet: [
            'id',
            'title',
            'done',
            'due',
            'dueTime',
            'remindAt',
            'remindBefore',
            'priority',
            'source',
            'note',
            'category',
            'repeat',
            'repeatFrom',
            'maintenanceArchived',
            'waitingSince',
            'waitingOn',
            'followUp',
          ],
        }),
      ),
    ])
    const open = tasks.filter((t) => t.done === false && !t.maintenanceArchived)
    const due = open.filter((t) => !isWaiting(t) && t.due && t.due <= date)
    const waiting = open.filter(isWaiting).sort((a, b) => (a.waitingSince ?? '').localeCompare(b.waitingSince ?? ''))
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
          ...(s.kind && { kind: s.kind }),
          ...(s.snoozedUntil && s.snoozedUntil > now ? { snoozedUntil: s.snoozedUntil } : {}),
        })),
      completedSummaries: summaries
        .filter((s) => s.completedAt)
        .map((s) => ({
          id: s.id,
          text: s.text,
          source: s.source,
          ...(s.kind && { kind: s.kind }),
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
      ? await list((nextToken) =>
          client.models.Briefing.list({
            filter: { source: { eq: source }, replaceKey: { eq: key } },
            selectionSet: ['id', 'publishedAt'],
            limit: PAGE_SIZE,
            nextToken,
          }),
        )
      : []
    const match = existing.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0]
    if (match) {
      const body = await client.models.BriefingBody.update({ id: match.id, html })
      if (!body.data) checked(await client.models.BriefingBody.create({ id: match.id, html }))
      checked(await client.models.Briefing.update({ id: match.id, title, category, publishedAt, readAt: null }))
      return { id: match.id, replaced: true }
    }
    // Body first so a Briefing row never appears before its page exists.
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
