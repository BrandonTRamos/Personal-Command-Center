import { env } from '$amplify/env/cleanup'
import { decisionCleanupFilter } from '../../../src/lib/briefDay'
import { listAll, PAGE_SIZE } from '../../../src/lib/pageSize'
import { expiredRepeat } from './tasks'
import { repairSeries } from '../task-repeat/repair'
import { dataSeriesStore } from '../task-repeat/store'
import type { Task } from '../../../src/data/types'
import { initDataClient } from '../../runtime/dataClient'

const client = await initDataClient(env)
const DAY_MS = 86_400_000

async function sweepIds(
  list: (nextToken?: string | null) => Promise<{ data: { id: string }[]; nextToken?: string | null; errors?: unknown }>,
  del: (id: string) => Promise<unknown>,
) {
  const rows = await listAll(list)
  for (const { id } of rows) await del(id)
  return rows.length
}

export const handler = async () => {
  const now = Date.now()
  const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: process.env.APP_TIMEZONE ?? 'America/New_York' }).format
  const today = localDay(now)

  // Safety net first so a failing tidy-up step cannot skip repeating-series repair.
  const repaired = { created: 0, adopted: 0, failed: 0 }
  try {
    const done = await listAll((nextToken) =>
      client.models.Task.list({
        filter: { done: { eq: true }, repeat: { attributeExists: true } },
        limit: PAGE_SIZE,
        nextToken,
      }),
    )
    Object.assign(repaired, await repairSeries(dataSeriesStore(client), done as Task[], today))
  } catch (error) {
    repaired.failed++
    console.error('Repairing repeating series failed', error)
  }

  const keepBrief = Number(process.env.KEEP_BRIEF_DAYS ?? 90)
  const briefCutoff = localDay(now - keepBrief * DAY_MS)
  const logCutoff = new Date(now - Number(process.env.KEEP_NOTIFICATION_LOG_DAYS ?? 14) * DAY_MS).toISOString()
  const briefingCutoff = new Date(now - Number(process.env.KEEP_BRIEFING_DAYS ?? 3) * DAY_MS).toISOString()
  const repeatCutoff = localDay(now - Number(process.env.KEEP_DONE_REPEATS_DAYS ?? 90) * DAY_MS)

  const briefItems = await sweepIds(
    (nextToken) =>
      client.models.Summary.list({
        filter: { date: { lt: briefCutoff } },
        selectionSet: ['id'],
        limit: PAGE_SIZE,
        nextToken,
      }),
    (id) => client.models.Summary.delete({ id }),
  )
  const decisions = await sweepIds(
    (nextToken) =>
      client.models.Decision.list({
        filter: decisionCleanupFilter(now, keepBrief),
        selectionSet: ['id'],
        limit: PAGE_SIZE,
        nextToken,
      }),
    (id) => client.models.Decision.delete({ id }),
  )
  const notificationLogs = await sweepIds(
    (nextToken) =>
      client.models.NotificationLog.list({
        filter: { sentAt: { lt: logCutoff } },
        selectionSet: ['id'],
        limit: PAGE_SIZE,
        nextToken,
      }),
    (id) => client.models.NotificationLog.delete({ id }),
  )
  const briefings = await sweepIds(
    (nextToken) =>
      client.models.Briefing.list({
        filter: { publishedAt: { lt: briefingCutoff } },
        selectionSet: ['id'],
        limit: PAGE_SIZE,
        nextToken,
      }),
    (id) => client.models.Briefing.delete({ id }),
  )
  await sweepIds(
    (nextToken) =>
      client.models.BriefingBody.list({
        filter: { updatedAt: { lt: briefingCutoff } },
        selectionSet: ['id'],
        limit: PAGE_SIZE,
        nextToken,
      }),
    (id) => client.models.BriefingBody.delete({ id }),
  )

  const oldDone = await listAll((nextToken) =>
    client.models.Task.list({
      filter: { done: { eq: true }, doneAt: { lt: repeatCutoff } },
      selectionSet: ['id', 'done', 'doneAt', 'repeat', 'maintenanceId'],
      limit: PAGE_SIZE,
      nextToken,
    }),
  )
  const oldRepeats = oldDone.filter((t) => expiredRepeat(t, repeatCutoff))
  for (const t of oldRepeats) await client.models.Task.delete({ id: t.id })

  console.log(
    `Removed ${briefItems} brief items before ${briefCutoff}, ${decisions} decisions, ${notificationLogs} notification records, ` +
      `${briefings} briefings and ${oldRepeats.length} completed repeating tasks; ` +
      `repaired ${repaired.created + repaired.adopted} repeating series (${repaired.failed} failed)`,
  )
  return {
    briefItems,
    decisions,
    notificationLogs,
    briefings,
    completedRepeats: oldRepeats.length,
    repairedSeries: repaired,
  }
}
