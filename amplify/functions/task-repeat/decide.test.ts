import { describe, expect, it } from 'vitest'
import { decide, taskFromImage, type Image } from './decide'

/** A Task row as the table's stream sends it. */
const image = (o: Record<string, string | number | boolean | null>): Image =>
  Object.fromEntries(
    Object.entries({ id: 't1', title: 'Medication', __typename: 'Task', ...o }).map(([k, v]) => [
      k,
      v === null
        ? { NULL: true }
        : typeof v === 'boolean'
          ? { BOOL: v }
          : typeof v === 'number'
            ? { N: String(v) }
            : { S: v },
    ]),
  )
const repeating = { due: '2026-10-22', repeat: 'FREQ=DAILY', repeatFrom: 'due' }
const task = (o: Record<string, string | number | boolean | null>) => taskFromImage(image(o))

describe('taskFromImage', () => {
  it('reads a maintenance tag list from the stream', () => {
    const row = { ...image({ maintenanceId: 't1' }), maintenanceTags: { L: [{ S: 'Annual' }, { S: 'Outdoor' }] } }
    expect(taskFromImage(row)?.maintenanceTags).toEqual(['Annual', 'Outdoor'])
  })

  it('reads the fields the next occurrence needs', () => {
    expect(
      task({
        ...repeating,
        done: true,
        doneAt: '2026-10-22',
        note: null,
        priority: 'high',
        category: 'Health',
        dueTime: '08:00',
        remindBefore: 15,
      }),
    ).toMatchObject({
      id: 't1',
      title: 'Medication',
      due: '2026-10-22',
      done: true,
      doneAt: '2026-10-22',
      note: undefined,
      priority: 'high',
      category: 'Health',
      dueTime: '08:00',
      remindBefore: 15,
      remindAt: undefined,
      repeat: 'FREQ=DAILY',
      repeatFrom: 'due',
    })
    expect(taskFromImage(undefined)).toBeNull()
  })
})

describe('decide', () => {
  it('retains maintenance metadata and creates an undated successor even without an interval', () => {
    const before = task({
      done: false,
      maintenanceId: 'root',
      maintenanceArea: 'Roof',
      maintenanceWho: 'Pro',
      maintenanceFrequency: 'Every few years',
      maintenanceArchived: false,
    })
    const after = task({ done: true, doneAt: '2026-11-08', maintenanceId: 'root' })
    expect(before).toMatchObject({
      maintenanceId: 'root',
      maintenanceArea: 'Roof',
      maintenanceWho: 'Pro',
      maintenanceFrequency: 'Every few years',
      maintenanceArchived: false,
    })
    expect(decide(before, after)).toEqual({ kind: 'next', task: after })
  })
  it('makes the next occurrence when a repeating task is completed', () => {
    const before = task({ ...repeating, done: false })
    const after = task({ ...repeating, done: true, doneAt: '2026-10-22' })
    expect(decide(before, after)).toEqual({ kind: 'next', task: after })
  })

  it('takes it back when the task is unchecked', () => {
    const before = task({ ...repeating, done: true, nextId: 'n1' })
    const after = task({ ...repeating, done: false, nextId: 'n1' })
    expect(decide(before, after)).toEqual({ kind: 'undo', task: after })
  })

  it('passes on a completion that still records a next occurrence, for createNext to check it exists', () => {
    const after = task({ ...repeating, done: true, nextId: 'n1' })
    expect(decide(task({ ...repeating, done: false, nextId: 'n1' }), after)).toEqual({ kind: 'next', task: after })
    // Maintenance keeps its own path: a recorded successor is left to it.
    expect(
      decide(
        task({ done: false, maintenanceId: 'root', nextId: 'n1' }),
        task({ done: true, maintenanceId: 'root', nextId: 'n1' }),
      ),
    ).toBeNull()
  })

  it('ignores one-off tasks, other edits, and its own writes', () => {
    expect(decide(task({ done: false }), task({ done: true }))).toBeNull() // not repeating
    expect(decide(task({ ...repeating, done: false }), task({ ...repeating, done: false, title: 'Meds' }))).toBeNull()
    // Recording nextId on the completed task.
    expect(decide(task({ ...repeating, done: true }), task({ ...repeating, done: true, nextId: 'n1' }))).toBeNull()
    // Inserts have only the new image.
    expect(decide(null, task({ ...repeating, done: true }))).toBeNull()
  })

  it('ignores deletions: deleting an open repeating task moves it to its next date instead (afterDelete)', () => {
    expect(decide(task({ ...repeating, done: false }), null)).toBeNull()
    expect(decide(task({ ...repeating, done: true }), null)).toBeNull()
  })
})
