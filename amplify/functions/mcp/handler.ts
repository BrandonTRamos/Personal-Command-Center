import { createHash } from 'node:crypto'
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { DynamoDBClient, GetItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/mcp'
import type { Schema } from '../../data/resource'
import { briefDayFilter, onBriefDay } from '../../../src/lib/briefDay'
import { ruleLabel } from '../../../src/lib/repeat'
import { taskCategories } from '../../../src/lib/tasks'
import { reminderLabel } from '../../../src/lib/taskTime'
import { isWaiting } from '../../../src/lib/waiting'
import { handleRequest, type Store, type TodaySnapshot } from './server'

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

const store: Store = {
  async authenticate(token) {
    if (!KEYS_TABLE) throw new Error('AGENT_KEYS_TABLE is not set')
    const keyHash = createHash('sha256').update(token).digest('hex')
    const { Item } = await dynamo.send(new GetItemCommand({ TableName: KEYS_TABLE, Key: { keyHash: { S: keyHash } } }))
    if (!Item || Item.revokedAt || !Item.agent?.S) return null
    // Shown as "last used" under Settings > Agent keys. Written at most hourly to keep requests fast.
    const lastUsed = Item.lastUsedAt?.S ? Date.parse(Item.lastUsedAt.S) : 0
    if (Date.now() - lastUsed > 60 * 60_000) {
      await dynamo
        .send(
          new UpdateItemCommand({
            TableName: KEYS_TABLE,
            Key: { keyHash: { S: keyHash } },
            UpdateExpression: 'SET lastUsedAt = :t',
            ExpressionAttributeValues: { ':t': { S: new Date().toISOString() } },
          }),
        )
        .catch((err) => console.error('Could not record key use', err))
    }
    return { name: Item.agent.S }
  },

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

  async taskCategories() {
    return taskCategories(await listAll((nextToken) => client.models.Task.list({ nextToken })))
  },

  async getToday(date): Promise<TodaySnapshot> {
    const localDate = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date(iso))
    const [listed, open, categories] = await Promise.all([
      listAll((nextToken) => client.models.Summary.list({ filter: briefDayFilter(date), nextToken })),
      listAll((nextToken) => client.models.Task.list({ filter: { done: { eq: false } }, nextToken })),
      store.taskCategories(),
    ])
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
      taskCategories: categories,
    }
  },

  async publishBriefing({ title, html, source, category, key }) {
    const publishedAt = new Date().toISOString()
    const existing = key
      ? await listAll((nextToken) =>
          client.models.Briefing.list({ filter: { source: { eq: source }, replaceKey: { eq: key } }, nextToken }),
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
