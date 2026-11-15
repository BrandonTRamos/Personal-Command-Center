import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/cleanup'
import type { Schema } from '../../data/resource'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import { expiredRepeat } from './tasks'
import { repairSeries, REPAIR_WINDOW_DAYS } from '../task-repeat/repair'
import { dataSeriesStore } from '../task-repeat/store'
import type { Task } from '../../../src/data/types'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
const client = generateClient<Schema>({ authMode: 'iam' })

const DAY_MS = 86_400_000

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
  const now = Date.now()
  const timeZone = process.env.APP_TIMEZONE ?? 'America/New_York'

  // Safety net for repeating tasks, first so a failing tidy-up step can't skip it: a completion whose next occurrence
  // the task-repeat function couldn't make (its stream retries ran out) gets it now. repairSeries picks which ones.
  const repaired = { created: 0, adopted: 0, failed: 0 }
  try {
    const repairFrom = new Date(now - REPAIR_WINDOW_DAYS * DAY_MS).toISOString()
    const recentDone = await listAll((nextToken) =>
      client.models.Task.list({ filter: { done: { eq: true }, updatedAt: { ge: repairFrom } }, limit: PAGE_SIZE, nextToken }),
    )
    const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(now))
    Object.assign(repaired, await repairSeries(dataSeriesStore(client), recentDone as Task[], new Date(now), today))
  } catch (error) {
    // Couldn't even list the tasks: tomorrow's run tries again (a week of completions is checked).
    repaired.failed++
    console.error('Repairing repeating series failed', error)
  }
  const keepBrief = Number(process.env.KEEP_BRIEF_DAYS ?? 90)
  const keepLog = Number(process.env.KEEP_NOTIFICATION_LOG_DAYS ?? 14)
  const keepBriefings = Number(process.env.KEEP_BRIEFING_DAYS ?? 3)
  const keepRepeats = Number(process.env.KEEP_DONE_REPEATS_DAYS ?? 90)

  // Brief items are dated YYYY-MM-DD, which sorts as text.
  const briefCutoff = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(now - keepBrief * DAY_MS))
  const oldBrief = await listAll((nextToken) => client.models.Summary.list({ filter: { date: { lt: briefCutoff } }, limit: PAGE_SIZE, nextToken }))
  for (const s of oldBrief) await client.models.Summary.delete({ id: s.id })

  const logCutoff = new Date(now - keepLog * DAY_MS).toISOString()
  const oldLogs = await listAll((nextToken) =>
    client.models.NotificationLog.list({ filter: { sentAt: { lt: logCutoff } }, limit: PAGE_SIZE, nextToken }),
  )
  for (const l of oldLogs) await client.models.NotificationLog.delete({ id: l.id })

  // Briefing and its page are swept separately so a page left behind by a failed publish goes too. Replacing a
  // briefing moves both timestamps forward together.
  const briefingCutoff = new Date(now - keepBriefings * DAY_MS).toISOString()
  const oldBriefings = await listAll((nextToken) =>
    client.models.Briefing.list({ filter: { publishedAt: { lt: briefingCutoff } }, limit: PAGE_SIZE, nextToken }),
  )
  for (const b of oldBriefings) await client.models.Briefing.delete({ id: b.id })
  const oldPages = await listAll((nextToken) =>
    client.models.BriefingBody.list({ filter: { updatedAt: { lt: briefingCutoff } }, selectionSet: ['id'], limit: PAGE_SIZE, nextToken }),
  )
  for (const p of oldPages) await client.models.BriefingBody.delete({ id: p.id })

  // Each completion of a repeating task leaves a done copy (a daily task, one a day); one-off tasks are kept.
  const repeatCutoff = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(now - keepRepeats * DAY_MS))
  const oldDone = await listAll((nextToken) =>
    client.models.Task.list({ filter: { done: { eq: true }, doneAt: { lt: repeatCutoff } }, limit: PAGE_SIZE, nextToken }),
  )
  const oldRepeats = oldDone.filter((t) => expiredRepeat(t, repeatCutoff))
  for (const t of oldRepeats) await client.models.Task.delete({ id: t.id })


  console.log(
    `Removed ${oldBrief.length} brief items before ${briefCutoff}, ${oldLogs.length} notification records, ` +
      `${oldBriefings.length} briefings and ${oldRepeats.length} completed repeating tasks; ` +
      `repaired ${repaired.created + repaired.adopted} repeating series (${repaired.failed} failed)`,
  )
  return {
    briefItems: oldBrief.length,
    notificationLogs: oldLogs.length,
    briefings: oldBriefings.length,
    completedRepeats: oldRepeats.length,
    repairedSeries: repaired,
  }
}
