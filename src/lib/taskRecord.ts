import type { Task } from '../data/types'

/** Amplify nullable optionals become ordinary Task optionals; due alone uses null. */
export function taskRecord(value: unknown): Task {
  const raw = value as Record<string, unknown>
  if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string' || typeof raw.done !== 'boolean')
    throw new Error('Invalid task record.')
  return { ...Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v === null ? undefined : v])), due: raw.due ?? null } as Task
}

/** Undefined explicitly clears a field in a partial update, rather than leaving the stored value. */
export function taskUpdateFields(patch: Partial<Task>) {
  return Object.fromEntries(Object.entries(patch).filter(([k]) => !['id', 'createdAt', 'updatedAt'].includes(k)).map(([k, v]) => [k, v === undefined ? null : v]))
}
