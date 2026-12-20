import type { Task } from '../data/types'

const fields = [
  'id',
  'title',
  'due',
  'dueTime',
  'remindBefore',
  'remindAt',
  'done',
  'doneAt',
  'note',
  'source',
  'description',
  'notes',
  'priority',
  'category',
  'sortOrder',
  'createdAt',
  'updatedAt',
  'repeat',
  'repeatFrom',
  'repeatOf',
  'nextId',
  'waitingSince',
  'waitingOn',
  'followUp',
  'maintenanceId',
  'maintenanceArea',
  'maintenanceWho',
  'maintenanceTags',
  'maintenanceFrequency',
  'maintenanceArchived',
  'maintenanceError',
  'usualVendorId',
  'serviceBy',
  'serviceVendorId',
  'serviceCost',
  'serviceNotes',
  'bookingState',
  'booker',
  'bookingVendorId',
  'bookingBy',
  'bookingAt',
] as const satisfies readonly (keyof Task)[]

/** Amplify nullable optionals become ordinary Task optionals; due alone uses null. */
export function taskRecord(value: unknown): Task {
  const raw = value as Record<string, unknown>
  if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string' || typeof raw.done !== 'boolean')
    throw new Error('Invalid task record.')
  const task: Record<string, unknown> = {}
  for (const key of fields) task[key] = raw[key] ?? undefined
  task.due = raw.due ?? null
  return task as Task
}

/** Undefined explicitly clears a field in a partial update, rather than leaving the stored value. */
export function taskUpdateFields(patch: Partial<Task>): Record<string, string | string[] | number | boolean | null> {
  return Object.fromEntries(
    Object.entries(patch)
      .filter(([k]) => fields.includes(k as keyof Task) && !['id', 'createdAt', 'updatedAt'].includes(k))
      .map(([k, v]) => [k, v === undefined ? null : v]),
  )
}
