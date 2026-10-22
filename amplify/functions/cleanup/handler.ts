import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/cleanup'
import type { Schema } from '../../data/resource'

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
  const keepBrief = Number(process.env.KEEP_BRIEF_DAYS ?? 90)
  const keepLog = Number(process.env.KEEP_NOTIFICATION_LOG_DAYS ?? 14)

  // Brief items are dated YYYY-MM-DD, which sorts as text.
  const briefCutoff = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(now - keepBrief * DAY_MS))
  const oldBrief = await listAll((nextToken) => client.models.Summary.list({ filter: { date: { lt: briefCutoff } }, nextToken }))
  for (const s of oldBrief) await client.models.Summary.delete({ id: s.id })

  const logCutoff = new Date(now - keepLog * DAY_MS).toISOString()
  const oldLogs = await listAll((nextToken) =>
    client.models.NotificationLog.list({ filter: { sentAt: { lt: logCutoff } }, nextToken }),
  )
  for (const l of oldLogs) await client.models.NotificationLog.delete({ id: l.id })

  console.log(`Removed ${oldBrief.length} brief items before ${briefCutoff} and ${oldLogs.length} notification records`)
  return { briefItems: oldBrief.length, notificationLogs: oldLogs.length }
}
