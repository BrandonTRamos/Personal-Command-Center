// The Task table through the data API (so open apps get the writes as live updates), as the `SeriesStore` that
// task-repeat's stream handler and cleanup's daily repair both use.
import type { generateClient } from 'aws-amplify/data'
import type { Task } from '../../../src/data/types'
import type { Schema } from '../../data/resource'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import type { SeriesStore } from './series'

type Client = ReturnType<typeof generateClient<Schema>>

export function dataSeriesStore(client: Client): SeriesStore {
  return {
    get: async (id) => {
      const res = await client.models.Task.get({ id })
      if (res.errors) throw new Error(`Get failed: ${JSON.stringify(res.errors)}`)
      return (res.data as Task | null) ?? null
    },
    occurrencesOf: async (id) => {
      const items = []
      let nextToken: string | undefined
      do {
        const res = await client.models.Task.list({ filter: { repeatOf: { eq: id } }, limit: PAGE_SIZE, nextToken })
        if (res.errors) throw new Error(`List failed: ${JSON.stringify(res.errors)}`)
        items.push(...res.data)
        nextToken = res.nextToken ?? undefined
      } while (nextToken)
      return items as Task[]
    },
    create: async (task) => {
      const res = await client.models.Task.create(task)
      // Also refused when the id is taken (createNext then adopts that one). Throwing makes the stream retry the
      // record and the daily repair count it as failed.
      if (!res.data) throw new Error(`Create failed: ${JSON.stringify(res.errors)}`)
      return res.data.id
    },
    update: async (id, patch) => {
      const res = await client.models.Task.update({ id, ...patch })
      // A nextId that silently failed to save would look like a series never repaired, so a deleted next
      // occurrence could come back. Throw instead, so it's retried.
      if (res.errors) throw new Error(`Update failed: ${JSON.stringify(res.errors)}`)
    },
    remove: async (id) => {
      await client.models.Task.delete({ id })
    },
  }
}
