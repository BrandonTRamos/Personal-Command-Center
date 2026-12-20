import type { Task } from '../data/types'
import type { MaintenanceStore, TaskExpectation } from './maintenanceStore'
import { taskRecord } from './taskRecord'

type Result = { data?: unknown; errors?: readonly { message: string }[] }
type Page = { data: unknown[]; nextToken?: string | null; errors?: readonly { message: string }[] }
export type TaskPersistence = {
  get: (id: string) => Promise<Result>
  list: (nextToken?: string) => Promise<Page>
  create: (task: Task) => Promise<Result>
  update: (id: string, patch: Partial<Task>, expected?: TaskExpectation) => Promise<Result>
  remove: (id: string, expected?: TaskExpectation) => Promise<Result>
}
type Writer = (
  id: string,
  task: Task | null,
  what: string,
  save: () => Promise<{ data?: { updatedAt?: string } | null; errors?: readonly { message: string }[] }>,
) => Promise<boolean>

export function maintenanceDataStore(
  provider: TaskPersistence,
  current: () => Task[] = () => [],
  write?: Writer,
): MaintenanceStore {
  const checked = (res: Result): Task => {
    if (res.errors?.length || !res.data) throw new Error(res.errors?.[0]?.message ?? 'The change could not be saved.')
    return taskRecord(res.data)
  }
  const get = async (id: string) => {
    const res = await provider.get(id)
    if (res.errors?.length) throw new Error(res.errors[0].message)
    return res.data ? taskRecord(res.data) : null
  }
  const save = async (id: string, item: Task | null, what: string, action: () => Promise<Result>) => {
    if (!write) return checked(await action())
    let saved: Task | undefined
    let failure: unknown
    const ok = await write(id, item, what, async () => {
      try {
        saved = checked(await action())
        return { data: saved }
      } catch (error) {
        failure = error
        throw error
      }
    })
    if (!ok || !saved) throw failure ?? new Error('The change could not be saved.')
    return saved
  }
  return {
    get,
    list: async () => {
      const all: Task[] = []
      let token: string | undefined
      do {
        const res = await provider.list(token)
        if (res.errors?.length) throw new Error(res.errors[0].message)
        all.push(...res.data.map(taskRecord))
        token = res.nextToken ?? undefined
      } while (token)
      return all
    },
    create: async (task) =>
      save(task.id, task, `save “${task.title}”`, async () => {
        const res = await provider.create(task)
        if (!res.data && res.errors?.length) {
          const adopted = await get(task.id)
          if (adopted?.maintenanceId === task.maintenanceId) return { data: adopted }
        }
        return res
      }),
    update: async (id, patch, expected) => {
      const base = current().find((t) => t.id === id) ?? (await get(id))
      if (!base) throw new Error('This maintenance item is no longer available.')
      return save(id, { ...base, ...patch }, `save “${base.title}”`, async () => {
        const res = await provider.update(id, patch, expected)
        if (expected?.done === false && patch.done === true && res.errors?.length) {
          const winner = await get(id)
          if (winner?.done) return { data: winner }
        }
        return res
      })
    },
    remove: async (id, expected) => {
      if (!write) {
        const res = await provider.remove(id, expected)
        if (res.errors?.length) throw new Error(res.errors[0].message)
        return
      }
      const ok = await write(id, null, 'undo maintenance', async () => {
        const res = await provider.remove(id, expected)
        return { errors: res.errors }
      })
      if (!ok) throw new Error('Undo could not be saved.')
    },
  }
}
