import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import type { GraphQLQuery } from 'aws-amplify/api'
import { generateClient } from 'aws-amplify/data'
import type { Task } from '../../src/data/types'
import { maintenanceDataStore } from '../../src/lib/maintenanceDataStore'
import { maintenanceMutation } from '../../src/lib/maintenanceMutation'
import { PAGE_SIZE } from '../../src/lib/pageSize'
import { taskUpdateFields } from '../../src/lib/taskRecord'
import type { Schema } from '../data/resource'

export type DataClient = ReturnType<typeof generateClient<Schema>>

export async function initDataClient(env: Parameters<typeof getAmplifyDataClientConfig>[0]): Promise<DataClient> {
  const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
  Amplify.configure(resourceConfig, libraryOptions)
  return generateClient<Schema>({ authMode: 'iam' })
}

export function checked<T>(res: { data: T | null; errors?: unknown }): T {
  if (res.errors || !res.data) throw new Error(`Write failed: ${JSON.stringify(res.errors)}`)
  return res.data
}

export function checkedGet<T>(res: { data: T | null; errors?: unknown }): T | null {
  if (res.errors) throw new Error(`Get failed: ${JSON.stringify(res.errors)}`)
  return res.data
}

export function iamMaintenanceStore(client: DataClient) {
  const mutate = (query: string, variables: Record<string, unknown>) =>
    client.graphql<GraphQLQuery<Record<string, Task | null>>>({ query, variables, authMode: 'iam' })
  return maintenanceDataStore({
    get: (id) => client.models.Task.get({ id }),
    list: (nextToken) => client.models.Task.list({ limit: PAGE_SIZE, nextToken }),
    create: ({ createdAt: _c, updatedAt: _u, ...fields }) => client.models.Task.create(fields),
    update: (id, patch, expected) =>
      expected
        ? maintenanceMutation(mutate, 'update', id, patch, expected)
        : client.models.Task.update({ ...taskUpdateFields(patch), id }),
    remove: (id, expected) =>
      expected ? maintenanceMutation(mutate, 'delete', id, {}, expected) : client.models.Task.delete({ id }),
  })
}
