import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/task-repeat'
import type { Task } from '../../../src/data/types'
import { nextOf, occurrenceAfter } from '../../../src/lib/tasks'
import type { Schema } from '../../data/resource'
import { decide, taskFromImage, type Image } from './decide'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
// Writes go through the data API (not straight to DynamoDB) so open apps get them as live updates.
const client = generateClient<Schema>({ authMode: 'iam' })

const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'

type StreamEvent = { Records: { eventName?: string; dynamodb?: { OldImage?: Image; NewImage?: Image } }[] }

async function occurrencesOf(id: string) {
  const items = []
  let nextToken: string | undefined
  do {
    const res = await client.models.Task.list({ filter: { repeatOf: { eq: id } }, nextToken })
    if (res.errors) throw new Error(`List failed: ${JSON.stringify(res.errors)}`)
    items.push(...res.data)
    nextToken = res.nextToken ?? undefined
  } while (nextToken)
  return items
}

async function createNext(task: Task) {
  // Older app versions create the next occurrence themselves; adopt theirs rather than add a second.
  let nextId = (await occurrencesOf(task.id))[0]?.id
  if (!nextId) {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())
    const next = nextOf(task, task.doneAt ?? today)
    // The series has ended (its count or end date).
    if (!next) return
    const res = await client.models.Task.create(occurrenceAfter(task, next))
    // Throwing makes the stream retry the record.
    if (!res.data) throw new Error(`Create failed: ${JSON.stringify(res.errors)}`)
    nextId = res.data.id
    console.log(`Next "${task.title}" on ${next.due}`)
  }
  await client.models.Task.update({ id: task.id, nextId })
}

async function undoNext(task: Task) {
  const candidates = task.nextId
    ? [(await client.models.Task.get({ id: task.nextId })).data]
    : await occurrencesOf(task.id)
  for (const t of candidates) {
    // Only if it hasn't been touched since it was made: an edited or completed occurrence stays.
    if (t && !t.done && t.createdAt === t.updatedAt) await client.models.Task.delete({ id: t.id })
  }
  if (task.nextId) await client.models.Task.update({ id: task.id, nextId: null })
}

export const handler = async (event: StreamEvent) => {
  for (const record of event.Records) {
    const action = decide(taskFromImage(record.dynamodb?.OldImage), taskFromImage(record.dynamodb?.NewImage))
    if (action?.kind === 'next') await createNext(action.task)
    if (action?.kind === 'undo') await undoNext(action.task)
  }
}
