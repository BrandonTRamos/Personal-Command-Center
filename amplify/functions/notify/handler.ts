import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import webpush from 'web-push'
import { env } from '$amplify/env/notify'
import type { Schema } from '../../data/resource'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import { briefDayFilter, onBriefDay, showingNow } from '../../../src/lib/briefDay'
import { isWaiting } from '../../../src/lib/waiting'
import { badgeCount, DEFAULT_SETTINGS, localNow, ORDER_WINDOW, plan, RESEARCH_WINDOW, type PlanAnswer } from './plan'
import { VAPID_PUBLIC_KEY } from './vapid-public-key'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
const client = generateClient<Schema>({ authMode: 'iam' })

const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'
const APP_URL = process.env.APP_URL ?? ''

async function listAll<T>(page: (nextToken?: string) => Promise<{ data: T[]; nextToken?: string | null; errors?: unknown }>) {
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

export const handler = async () => {
  if (!VAPID_PUBLIC_KEY) return { skipped: 'push is not set up (run scripts/setup-push.mjs)' }
  const devices = await listAll((nextToken) => client.models.PushDevice.list({ limit: PAGE_SIZE, nextToken }))
  if (devices.length === 0) return { skipped: 'no devices have notifications turned on' }
  webpush.setVapidDetails(APP_URL, VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)

  const now = new Date()
  const { date } = localNow(now, TIMEZONE)
  const orderSince = new Date(now.getTime() - ORDER_WINDOW * 60_000).toISOString()
  const researchSince = new Date(now.getTime() - RESEARCH_WINDOW * 60_000).toISOString()
  const [stored, logs, summaries, allTasks, events, briefings, orders, researched, answered, vendors] = await Promise.all([
    client.models.NotificationSettings.get({ id: 'default' }),
    listAll((nextToken) => client.models.NotificationLog.list({ limit: PAGE_SIZE, nextToken })),
    listAll((nextToken) => client.models.Summary.list({ filter: briefDayFilter(date), limit: PAGE_SIZE, nextToken })),
    listAll((nextToken) => client.models.Task.list({ filter: { done: { eq: false } }, limit: PAGE_SIZE, nextToken })),
    // Timed events for reminders, and birthdays for the morning brief.
    listAll((nextToken) =>
      client.models.Event.list({
        filter: { or: [{ allDay: { eq: false } }, { calendar: { eq: 'Birthdays' } }] },
        limit: PAGE_SIZE,
        nextToken,
      }),
    ),
    // A few days' worth at most (the cleanup function deletes older ones).
    listAll((nextToken) => client.models.Briefing.list({ limit: PAGE_SIZE, nextToken })),
    // Only orders whose status changed recently can be pushed.
    listAll((nextToken) => client.models.Order.list({ filter: { statusAt: { gt: orderSince } }, limit: PAGE_SIZE, nextToken })),
    // Likewise research findings and follow-up answers posted recently.
    listAll((nextToken) => client.models.Note.list({ filter: { researchedAt: { gt: researchSince } }, limit: PAGE_SIZE, nextToken })),
    listAll((nextToken) => client.models.NoteFollowUp.list({ filter: { answeredAt: { gt: researchSince } }, limit: PAGE_SIZE, nextToken })),
    // House's Vendors, to name a booked Job's Vendor (a handful of rows).
    listAll((nextToken) => client.models.Vendor.list({ limit: PAGE_SIZE, nextToken })),
  ])
  // The notes answered questions are about (usually none or one).
  const answers = (
    await Promise.all(
      answered.map(async (f): Promise<PlanAnswer | null> => {
        const { data: note } = await client.models.Note.get({ id: f.noteId })
        if (!note || !f.answer || !f.answeredAt) return null
        return {
          id: f.id,
          note: { id: note.id, title: note.title ?? undefined, text: note.text, taskId: note.taskId ?? undefined },
          answer: f.answer,
          answeredBy: f.answeredBy ?? undefined,
          answeredAt: f.answeredAt,
        }
      }),
    )
  ).filter((a): a is PlanAnswer => a !== null)
  const tasks = allTasks.filter(t => !t.maintenanceArchived)
  // What the brief shows right now: today's items and ones snoozed into today, minus checked-off and still-snoozed.
  const localDate = (iso: string) => localNow(new Date(iso), TIMEZONE).date
  const brief = summaries
    .filter((s) => onBriefDay(s, date, localDate) && showingNow(s, now.toISOString()))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const notes = plan({
    now,
    timeZone: TIMEZONE,
    settings: stored.data
      ? {
          briefEnabled: stored.data.briefEnabled,
          briefTime: stored.data.briefTime,
          remindersEnabled: stored.data.remindersEnabled,
          reminderMinutes: stored.data.reminderMinutes,
          briefingsEnabled: stored.data.briefingsEnabled ?? DEFAULT_SETTINGS.briefingsEnabled,
          ordersEnabled: stored.data.ordersEnabled ?? DEFAULT_SETTINGS.ordersEnabled,
          researchEnabled: stored.data.researchEnabled ?? DEFAULT_SETTINGS.researchEnabled,
          bookingsEnabled: stored.data.bookingsEnabled ?? DEFAULT_SETTINGS.bookingsEnabled,
        }
      : DEFAULT_SETTINGS,
    appUrl: APP_URL,
    sent: new Set(logs.map((l) => l.id)),
    brief: { count: brief.length, first: brief[0]?.text },
    tasksDueToday: tasks.filter((t) => t.due === date && !isWaiting(t)).length,
    events,
    briefings,
    tasks,
    vendors: vendors.map((v) => ({ id: v.id, name: v.name })),
    orders: orders.map((o) => ({
      id: o.id,
      item: o.item,
      store: o.store ?? undefined,
      status: o.status ?? 'ordered',
      eta: o.eta ?? undefined,
      etaLatest: o.etaLatest ?? undefined,
      statusAt: o.statusAt ?? undefined,
      statusBy: o.statusBy ?? undefined,
      createdAt: o.createdAt,
    })),
    research: {
      findings: researched.flatMap((n) =>
        n.findings && n.researchedAt
          ? [
              {
                id: n.id,
                title: n.title ?? undefined,
                text: n.text,
                taskId: n.taskId ?? undefined,
                findings: n.findings,
                researchSource: n.researchSource ?? undefined,
                researchedAt: n.researchedAt,
              },
            ]
          : [],
      ),
      answers,
    },
  })

  // Each device's icon badge counts what's new since the app was last open there. A closed app's badge only changes
  // when a notification arrives, so every notification carries it.
  const badgeItems = { brief, tasks, briefings }

  let sent = 0
  for (const note of notes) {
    const delivered = await Promise.all(
      devices.map((d) => {
        const badge = badgeCount(d.seenAt ?? d.createdAt, badgeItems)
        const payload = JSON.stringify({ title: note.title, body: note.body, url: note.url, tag: note.tag, badge })
        return webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, { TTL: 900 }).then(
          () => true,
          async (err: { statusCode?: number; body?: string }) => {
            // 404/410: the browser dropped this subscription (app removed, permission revoked); forget it.
            if (err.statusCode === 404 || err.statusCode === 410) await client.models.PushDevice.delete({ id: d.id })
            else console.error('Push failed', d.id, err.statusCode, err.body)
            return false
          },
        )
      }),
    )
    // Only mark it sent if at least one device got it; otherwise the next run tries again.
    if (delivered.some(Boolean)) {
      await client.models.NotificationLog.create({ id: note.key, sentAt: now.toISOString() })
      sent++
    }
  }
  console.log(`Notifications: ${sent} of ${notes.length} sent to ${devices.length} device(s)`)
  return { sent, planned: notes.length, devices: devices.length }
}
