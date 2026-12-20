import type { Task } from '../data/types'
import type { MaintenanceStore } from '../lib/maintenanceStore'

/**
 * The House store kept in memory, for the House store's, the House agent tools' and the MCP server's tests. It behaves
 * like the real table: a create refuses an id already there, an update or remove made with `expected` fields refuses a
 * row that no longer matches them, every write moves `updatedAt` on, and nothing handed out shares a row with the table.
 * `rows` is the table itself, for a test to read or change behind the store's back. `fail(id)` makes every later
 * create or update of that row fail (it stays failing; a remove is unaffected). `onRemove` and `onUpdate` run a step
 * just before the next remove or update only, to stand in for another device.
 */
export function memoryMaintenanceStore(initial: Task[] = []) {
  const rows = new Map(initial.map((t) => [t.id, structuredClone(t)]))
  let tick = 0
  let failId = ''
  let beforeRemove: (() => Promise<void>) | undefined
  let beforeUpdate: ((id: string, patch: Partial<Task>) => Promise<void>) | undefined
  const store: MaintenanceStore = {
    get: async (id) => structuredClone(rows.get(id) ?? null),
    list: async () => structuredClone([...rows.values()]),
    create: async (task) => {
      if (task.id === failId) throw new Error('Offline')
      if (rows.has(task.id)) throw new Error('Already exists')
      const timestamp = String(++tick)
      const saved = { ...task, createdAt: timestamp, updatedAt: timestamp }
      rows.set(task.id, saved)
      return structuredClone(saved)
    },
    update: async (id, patch, expected) => {
      const hook = beforeUpdate
      beforeUpdate = undefined
      await hook?.(id, patch)
      if (id === failId) throw new Error('Offline')
      const task = rows.get(id)
      if (!task) throw new Error('Not found')
      if (expected && Object.entries(expected).some(([k, v]) => task[k as keyof Task] !== v))
        throw new Error('Record changed')
      const saved = { ...task, ...patch, id, updatedAt: String(++tick) }
      rows.set(id, saved)
      return structuredClone(saved)
    },
    remove: async (id, expected) => {
      const hook = beforeRemove
      beforeRemove = undefined
      await hook?.()
      const task = rows.get(id)
      if (task && expected && Object.entries(expected).some(([k, v]) => task[k as keyof Task] !== v))
        throw new Error('Record changed')
      rows.delete(id)
    },
  }
  return {
    store,
    rows,
    fail: (id: string) => {
      failId = id
    },
    onRemove: (hook: () => Promise<void>) => {
      beforeRemove = hook
    },
    onUpdate: (hook: (id: string, patch: Partial<Task>) => Promise<void>) => {
      beforeUpdate = hook
    },
  }
}
