import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import { env } from '$amplify/env/task-repeat'
import type { Task } from '../../../src/data/types'
import type { Schema } from '../../data/resource'
import { decide, taskFromImage, type Image } from './decide'
import { continueAfterDelete, createNext, undoNext } from './series'
import { dataSeriesStore } from './store'
import { maintenanceDataStore } from '../../../src/lib/maintenanceDataStore'
import { taskUpdateFields } from '../../../src/lib/taskRecord'
import { ensureMaintenanceNext, settleMaintenanceUndo, syncMaintenanceArchive } from '../../../src/lib/maintenanceStore'
import { maintenanceMutation } from '../../../src/lib/maintenanceMutation'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import type { GraphQLQuery } from 'aws-amplify/api'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
// Writes go through the data API (not straight to DynamoDB) so open apps get them as live updates.
const client = generateClient<Schema>({ authMode: 'iam' })
const maintenanceStore = maintenanceDataStore({
  get: id => client.models.Task.get({ id }),
  list: nextToken => client.models.Task.list({ limit: PAGE_SIZE, nextToken }),
  create: task => {
    const { createdAt, updatedAt, ...fields } = task
    void createdAt; void updatedAt
    return client.models.Task.create(fields)
  },
  update: (id, patch, expected) => expected
    ? maintenanceMutation((query, variables) => client.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables, authMode: 'iam' }), 'update', id, patch, expected)
    : client.models.Task.update({ ...taskUpdateFields(patch), id }),
  remove: (id, expected) => expected
    ? maintenanceMutation((query, variables) => client.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables, authMode: 'iam' }), 'delete', id, {}, expected)
    : client.models.Task.delete({ id }),
})

const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'

type StreamEvent = { Records: { eventName?: string; dynamodb?: { OldImage?: Image; NewImage?: Image } }[] }

const series = dataSeriesStore(client)

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())

export const handler = async (event: StreamEvent) => {
  for (const record of event.Records) {
    const before = taskFromImage(record.dynamodb?.OldImage)
    const after = taskFromImage(record.dynamodb?.NewImage)
    const action = decide(before, after)
    if (after?.maintenanceId && before) {
      if (after.id === after.maintenanceId && before.maintenanceArchived !== after.maintenanceArchived)
        await syncMaintenanceArchive(maintenanceStore, after.maintenanceId)
      if (action?.kind === 'next') await ensureMaintenanceNext(maintenanceStore, after.id)
      if (action?.kind === 'undo') await settleMaintenanceUndo(maintenanceStore, after.id, before.doneAt)
      continue
    }
    if (action?.kind === 'next') await createNext(series, action.task, today())
    if (action?.kind === 'undo') await undoNext(series, action.task)
    if (action?.kind === 'deleted') await continueAfterDelete(series, action.task, today())
  }
}
