// What to do when a Task row changes, from its before and after images in the table's stream. No AWS imports, so
// it's tested on its own (decide.test.ts).
import type { Priority, Task } from '../../../src/data/types'
import type { RepeatFrom } from '../../../src/lib/repeat'
import { continuesWhenDeleted } from '../../../src/lib/tasks'

/** A stream image's attributes. Task rows only hold strings, booleans and nulls. */
export type Image = Record<string, { S?: string; BOOL?: boolean; NULL?: boolean; N?: string }>

const str = (image: Image, key: string) => image[key]?.S
const num = (image: Image, key: string) => (image[key]?.N === undefined ? undefined : Number(image[key].N))

/** The task in a stream image, or null when there isn't one (an insert has no old image, a delete no new one). */
export function taskFromImage(image: Image | undefined): Task | null {
  if (!image?.id?.S) return null
  return {
    id: image.id.S,
    title: str(image, 'title') ?? '',
    due: str(image, 'due') ?? null,
    dueTime: str(image, 'dueTime'),
    remindBefore: num(image, 'remindBefore'),
    remindAt: str(image, 'remindAt'),
    done: image.done?.BOOL ?? false,
    doneAt: str(image, 'doneAt'),
    note: str(image, 'note'),
    source: str(image, 'source'),
    description: str(image, 'description'),
    category: str(image, 'category'),
    sortOrder: num(image, 'sortOrder'),
    priority: str(image, 'priority') as Priority | undefined,
    createdAt: str(image, 'createdAt'),
    updatedAt: str(image, 'updatedAt'),
    repeat: str(image, 'repeat'),
    repeatFrom: str(image, 'repeatFrom') as RepeatFrom | undefined,
    repeatOf: str(image, 'repeatOf'),
    nextId: str(image, 'nextId'),
    notes: str(image, 'notes'),
    maintenanceId: str(image, 'maintenanceId'),
    maintenanceArea: str(image, 'maintenanceArea'),
    maintenanceWho: str(image, 'maintenanceWho'),
    maintenanceFrequency: str(image, 'maintenanceFrequency'),
    maintenanceArchived: image.maintenanceArchived?.BOOL,
    maintenanceError: str(image, 'maintenanceError'),
  }
}

export type Action = { kind: 'next'; task: Task } | { kind: 'undo'; task: Task } | { kind: 'deleted'; task: Task } | null

/**
 * A repeating task just completed gets its next occurrence ("next"); one just unchecked has that occurrence taken
 * back ("undo"); an open occurrence just deleted is replaced by the one after it ("deleted"; `continueAfterDelete`
 * tells your deletion from an Undo's). Anything else, including this function's own writes, needs nothing. A
 * completed repeating task that still records a next occurrence is passed on too: `createNext` checks that occurrence
 * still exists.
 */
export function decide(before: Task | null, after: Task | null): Action {
  if (before && !after) return continuesWhenDeleted(before) ? { kind: 'deleted', task: before } : null
  if (!before || !after || (!after.repeat && !after.maintenanceId)) return null
  // Maintenance keeps its own rule: a completion that already records its successor needs nothing.
  const completed = !before.done && after.done && !(after.maintenanceId && after.nextId)
  if (completed) return { kind: 'next', task: after }
  if (before.done && !after.done) return { kind: 'undo', task: after }
  return null
}
