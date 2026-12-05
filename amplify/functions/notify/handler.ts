import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import webpush from 'web-push'
import { env } from '$amplify/env/notify'
import type { Schema } from '../../data/resource'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import { briefDayFilter, onBriefDay, showingNow } from '../../../src/lib/briefDay'
import { isWaiting } from '../../../src/lib/waiting'
import { settingsForRun } from '../../../src/lib/notificationSettings'
import { fromStoredApp } from '../aws-monitor/amplify'
import { badgeCount, localNow, ORDER_WINDOW, plan, RESEARCH_WINDOW, type PlanAnswer } from './plan'
import { VAPID_PUBLIC_KEY } from './vapid-public-key'
import { deliver, deviceFromRecord, type Device, type Senders } from './deliver'
import { postToApple } from './appleHttp'
import { appleConfig, appleSender, createTokenCache } from './appleSender'
import { webPushSender } from './webPush'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
const client = generateClient<Schema>({ authMode: 'iam' })

const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'
const APP_URL = process.env.APP_URL ?? ''
const APPLE_PUSH_TOPIC = process.env.APPLE_PUSH_TOPIC ?? 'com.brandontramos.commandcenter'

/** Reused across warm Lambda invocations so Apple never sees too-frequent provider token updates. */
const appleTokenCache = createTokenCache()

function skipMessage(kind: Device['kind'], count: number): string {
  const label = kind === 'apple' ? 'Apple push' : 'Web push'
  const noun = kind === 'apple' ? 'iPhone-app' : 'browser'
  return `Notifications: ${label} is not configured; skipping ${count} ${noun} device(s)`
}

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
  const rawDevices = await listAll((nextToken) => client.models.PushDevice.list({ limit: PAGE_SIZE, nextToken }))
  if (rawDevices.length === 0) return { skipped: 'no devices have notifications turned on' }

  let webReady = false
  if (VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    try {
      webpush.setVapidDetails(APP_URL, VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)
      webReady = true
    } catch {
      // Unset or placeholder VAPID_PRIVATE_KEY: skip web push without blocking Apple push.
    }
  }
  const apple = appleConfig({
    key: env.APPLE_PUSH_KEY,
    keyId: env.APPLE_PUSH_KEY_ID,
    teamId: env.APPLE_PUSH_TEAM_ID,
    topic: APPLE_PUSH_TOPIC,
  })
  const senders: Senders = {
    ...(webReady ? { web: webPushSender((subscription, payload, options) => webpush.sendNotification(subscription, payload, options)) } : {}),
    ...(apple ? { apple: appleSender(apple, postToApple, { cache: appleTokenCache }) } : {}),
  }

  const parsed = rawDevices.flatMap((row) => {
    const device = deviceFromRecord(row, 0)
    return device ? [{ row, device }] : []
  })
  const deliverable = parsed.filter(({ device }) => Boolean(senders[device.kind]))
  if (deliverable.length === 0) {
    const skipped = new Map<Device['kind'], number>()
    for (const { device } of parsed) skipped.set(device.kind, (skipped.get(device.kind) ?? 0) + 1)
    for (const [kind, count] of skipped) console.log(skipMessage(kind, count))
    return { skipped: !webReady && !apple ? 'push is not set up (see docs/push-notifications.txt)' : 'no configured push service for registered devices' }
  }

  const now = new Date()
  const { date } = localNow(now, TIMEZONE)
  const orderSince = new Date(now.getTime() - ORDER_WINDOW * 60_000).toISOString()
  const researchSince = new Date(now.getTime() - RESEARCH_WINDOW * 60_000).toISOString()
  const [stored, logs, summaries, allTasks, events, briefings, orders, researched, answered, vendors, apps] = await Promise.all([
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
    // The AWS page's Amplify apps (a handful of rows, kept current by aws-monitor), for failed builds.
    listAll((nextToken) => client.models.AmplifyApp.list({ limit: PAGE_SIZE, nextToken })),
  ])
  // Never guess the settings: a failed read ends the run here, before anything is planned or sent.
  const settings = settingsForRun(stored)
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
    settings,
    appUrl: APP_URL,
    sent: new Set(logs.map((l) => l.id)),
    brief: { count: brief.length, first: brief[0]?.text },
    tasksDueToday: tasks.filter((t) => t.due === date && !isWaiting(t)).length,
    events,
    briefings,
    tasks,
    vendors: vendors.map((v) => ({ id: v.id, name: v.name })),
    apps: apps.map(fromStoredApp),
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

  const devices = parsed.map(({ row, device }) => ({
    ...device,
    badge: badgeCount(row.seenAt ?? row.createdAt, badgeItems),
  }))

  const { sent } = await deliver({
    notes,
    devices,
    senders,
    markSent: async (note) => {
      await client.models.NotificationLog.create({ id: note.key, sentAt: now.toISOString() })
    },
    forget: async (d) => {
      await client.models.PushDevice.delete({ id: d.id })
    },
    report: (d, reason) => console.error('Push failed', d.id, reason),
    skip: (kind, count) => console.log(skipMessage(kind, count)),
  })
  console.log(`Notifications: ${sent} of ${notes.length} sent to ${deliverable.length} device(s)`)
  return { sent, planned: notes.length, devices: deliverable.length }
}
