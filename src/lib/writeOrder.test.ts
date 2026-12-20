import { describe, expect, it } from 'vitest'
import type { Summary } from '../data/types'
import { undoFields, undoneItem } from './briefActions'
import { optimisticWriter, synced, view, type SaveResult, type Synced } from './optimistic'
import { DROPPED, rowQueue } from './writeOrder'

type Row = { id: string; updatedAt?: string }
type Note = Row & { text: string; taskId?: string | null }
type Task = Row & { title: string }

const T0 = '2026-11-23T10:00:00.000Z'
let clock = 0
const stamp = () => new Date(Date.parse(T0) + ++clock * 1000).toISOString()

/** Lets every queued promise callback run. */
const flush = () => new Promise((r) => setTimeout(r, 0))

/** A promise settled from outside, standing in for a slow connection. */
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

/** A table on the "server": rows by id, answering like the data API (a missing row is an error). */
function table<T extends Row>(rows: T[] = []) {
  const db = new Map(rows.map((r) => [r.id, r]))
  return {
    db,
    create: (row: T): SaveResult => {
      const saved = { ...row, updatedAt: stamp() }
      db.set(row.id, saved)
      return { data: saved }
    },
    update: (id: string, fields: Partial<T>): SaveResult => {
      const row = db.get(id)
      if (!row) return { errors: [{ message: 'The conditional request failed' }] }
      const saved = { ...row, ...fields, updatedAt: stamp() }
      db.set(id, saved)
      return { data: saved }
    },
    delete: (id: string): SaveResult => {
      if (!db.has(id)) return { errors: [{ message: 'The conditional request failed' }] }
      db.delete(id)
      return { data: {} }
    },
  }
}

/** One live list as the hook keeps it: its state and its `write`. */
function list<T extends Row>(server: T[], errors: string[]) {
  let state: Synced<T> = synced(server)
  const write = optimisticWriter<T>(
    (fn) => (state = fn(state)),
    (what) => errors.push(what),
  )
  return { write, shown: () => view(state) }
}

describe('Make it a task, then Undo before the task has saved', () => {
  it('leaves the note on screen and on the server, with no task', async () => {
    const note: Note = { id: 'n1', text: 'Call the plumber', updatedAt: T0 }
    const notesDb = table([note])
    const tasksDb = table<Task>()
    const errors: string[] = []
    const notes = list([note], errors)
    const tasks = list<Task>([], errors)
    const slow = deferred()

    // Notes' addTask: the task is added, and the note is marked once the task has saved.
    const task: Task = { id: 't1', title: note.text }
    const saved = tasks.write('t1', task, 'add', async () => (await slow.promise, tasksDb.create(task)), {
      creates: true,
    })
    void notes.write('n1', { ...note, taskId: 't1' }, 'move', async () => {
      if (!(await saved)) throw new Error('The task was not saved')
      return notesDb.update('n1', { taskId: 't1' })
    })
    const onScreen = () =>
      notes
        .shown()
        .filter((n) => !n.taskId)
        .map((n) => n.id)
    expect(onScreen()).toEqual([])

    // Undo, while the task is still on its way.
    void tasks.write('t1', null, 'delete', async () => tasksDb.delete('t1'))
    void notes.write('n1', { ...note, taskId: undefined }, 'put back', async () =>
      notesDb.update('n1', { taskId: null }),
    )
    // Back at once, without waiting on the network.
    expect(onScreen()).toEqual(['n1'])
    expect(tasks.shown()).toEqual([])

    slow.resolve()
    for (let i = 0; i < 10; i++) await flush()

    expect(notesDb.db.get('n1')?.taskId).toBeNull()
    expect(tasksDb.db.size).toBe(0)
    expect(errors).toEqual([])
    expect(onScreen()).toEqual(['n1'])
  })

  it('puts a brief item back, not checked off, with its earlier snooze time and no task', async () => {
    const item: Summary = {
      id: 's1',
      date: '2026-11-23',
      source: 'Inbox agent',
      text: 'Reply to Mike',
      snoozedUntil: '2026-11-23T13:00:00.000Z',
      updatedAt: T0,
    } as Summary
    const briefDb = table([item])
    const tasksDb = table<Task>()
    const errors: string[] = []
    const brief = list<Summary>([item], errors)
    const tasks = list<Task>([], errors)
    const slow = deferred()

    const task: Task = { id: 't2', title: item.text }
    const saved = tasks.write('t2', task, 'add', async () => (await slow.promise, tasksDb.create(task)), {
      creates: true,
    })
    const completedAt = '2026-11-23T14:00:00.000Z'
    void brief.write('s1', { ...item, completedAt, taskId: 't2' }, 'move', async () => {
      if (!(await saved)) throw new Error('The task was not saved')
      return briefDb.update('s1', { completedAt, taskId: 't2' })
    })

    const cleared = { kind: 'task' as const, item, taskId: 't2' }
    void brief.write('s1', undoneItem(cleared), 'put back', async () =>
      briefDb.update('s1', undoFields(cleared) as Partial<Summary>),
    )
    void tasks.write('t2', null, 'delete', async () => tasksDb.delete('t2'))
    expect(brief.shown()[0].completedAt).toBeUndefined()

    slow.resolve()
    for (let i = 0; i < 10; i++) await flush()

    const row = briefDb.db.get('s1')!
    expect(row.completedAt).toBeNull()
    expect(row.taskId).toBeNull()
    expect(row.snoozedUntil).toBe('2026-11-23T13:00:00.000Z')
    expect(tasksDb.db.size).toBe(0)
    expect(errors).toEqual([])
  })

  it('brings the note back with the red message when the task can’t be saved', async () => {
    const note: Note = { id: 'n2', text: 'Book the dentist', updatedAt: T0 }
    const notesDb = table([note])
    const errors: string[] = []
    const notes = list([note], errors)
    const tasks = list<Task>([], errors)

    const saved = tasks.write(
      't3',
      { id: 't3', title: note.text },
      'add',
      async () => ({ errors: [{ message: 'Network error' }] }),
      {
        creates: true,
      },
    )
    void notes.write('n2', { ...note, taskId: 't3' }, 'move', async () => {
      if (!(await saved)) throw new Error('The task was not saved')
      return notesDb.update('n2', { taskId: 't3' })
    })
    for (let i = 0; i < 10; i++) await flush()

    expect(notes.shown().map((n) => n.id)).toEqual(['n2'])
    expect(notesDb.db.get('n2')?.taskId).toBeUndefined()
    expect(errors).toEqual(['add', 'move'])
  })
})

describe('rowQueue', () => {
  it('runs two writes to one row in order, even when the first is slow', async () => {
    const queue = rowQueue()
    const slow = deferred()
    const log: string[] = []
    const first = queue.run('a', async () => (await slow.promise, log.push('first')), 'update')
    const second = queue.run('a', async () => log.push('second'), 'update')
    await flush()
    expect(log).toEqual([])
    slow.resolve()
    await Promise.all([first, second])
    expect(log).toEqual(['first', 'second'])
  })

  it("doesn't hold back writes to a different row", async () => {
    const queue = rowQueue()
    const slow = deferred()
    const log: string[] = []
    void queue.run('a', async () => (await slow.promise, log.push('a')), 'update')
    await queue.run('b', async () => log.push('b'), 'update')
    expect(log).toEqual(['b'])
    slow.resolve()
  })

  it('runs the next write after a failed one', async () => {
    const queue = rowQueue()
    const first = queue.run('a', async () => Promise.reject(new Error('offline')), 'update')
    const second = queue.run('a', async () => 'saved', 'update')
    await expect(first).rejects.toThrow('offline')
    await expect(second).resolves.toBe('saved')
  })

  it('drops a delete queued behind a failed create of the same row', async () => {
    const queue = rowQueue()
    let deleted = false
    const create = queue.run('a', async () => Promise.reject(new Error('offline')), 'create')
    const remove = queue.run('a', async () => (deleted = true), 'delete')
    await expect(create).rejects.toThrow('offline')
    await expect(remove).resolves.toBe(DROPPED)
    expect(deleted).toBe(false)
  })

  it('still deletes a row whose create saved', async () => {
    const queue = rowQueue()
    let deleted = false
    await queue.run('a', async () => 'made', 'create')
    await expect(queue.run('a', async () => (deleted = true), 'delete')).resolves.toBe(true)
    expect(deleted).toBe(true)
  })
})

describe('optimisticWriter', () => {
  it('drops a delete queued behind a failed create without a message, and the row stays gone', async () => {
    const errors: string[] = []
    const tasks = list<Task>([], errors)
    const slow = deferred()
    const added = tasks.write(
      't9',
      { id: 't9', title: 'x' },
      'add',
      async () => {
        await slow.promise
        return { errors: [{ message: 'offline' }] }
      },
      { creates: true },
    )
    const removed = tasks.write('t9', null, 'delete', async () => ({ errors: [{ message: 'not found' }] }))
    slow.resolve()
    expect(await added).toBe(false)
    expect(await removed).toBe(true)
    expect(errors).toEqual(['add'])
    expect(tasks.shown()).toEqual([])
  })

  it('keeps a quiet write quiet: a failure shows no message and puts the row back', async () => {
    const errors: string[] = []
    const rows = list<Task>([{ id: 'h1', title: 'Holdings' }], errors)
    const ok = await rows.write('h1', null, 'tidy', async () => ({ errors: [{ message: 'offline' }] }), { quiet: true })
    expect(ok).toBe(false)
    expect(errors).toEqual([])
    expect(rows.shown().map((r) => r.id)).toEqual(['h1'])
  })
})

describe('tidying Holdings, then a second file for the same day', () => {
  it('deletes the old record before the new one is written, so the new one stays', async () => {
    type Record = Row & { total: number }
    const old: Record = { id: 'a1:2026-11-26', total: 100, updatedAt: T0 }
    const db = table([old])
    const errors: string[] = []
    const holdings = list([old], errors)
    const balanceSaving = deferred()
    // A Balance typed over the file's: its Holdings are tidied once that Balance has saved, queued now.
    const balanceSaved = balanceSaving.promise.then(() => true)
    void holdings.write(
      old.id,
      null,
      'tidy',
      async () => {
        if (!(await balanceSaved)) throw new Error('The balance was not saved')
        return db.delete(old.id)
      },
      { quiet: true },
    )
    // Then a second file for that day writes its Holdings with the same id.
    const next: Record = { id: old.id, total: 120 }
    const written = holdings.write(next.id, next, 'save', async () => db.create(next), { creates: true })
    balanceSaving.resolve()
    expect(await written).toBe(true)
    expect(db.db.get(old.id)?.total).toBe(120)
    expect(errors).toEqual([])
  })

  it('leaves the record when the Balance didn’t save, quietly', async () => {
    const old = { id: 'a1:2026-11-26', updatedAt: T0 }
    const db = table([old])
    const errors: string[] = []
    const holdings = list([old], errors)
    const ok = await holdings.write(
      old.id,
      null,
      'tidy',
      async () => {
        if (!(await Promise.resolve(false))) throw new Error('The balance was not saved')
        return db.delete(old.id)
      },
      { quiet: true },
    )
    expect(ok).toBe(false)
    expect(db.db.has(old.id)).toBe(true)
    expect(holdings.shown()).toEqual([old])
    expect(errors).toEqual([])
  })
})
