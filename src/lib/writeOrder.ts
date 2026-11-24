// Sends writes to one row in the order they were made: each waits for any earlier write to that row to settle before
// its own save runs, so a quick Undo can't reach the server before the change it undoes. Writes to different rows don't
// wait on each other. Pure (no React or AWS imports); used by `optimisticWriter` in optimistic.ts.

/** What a write does to its row. */
export type WriteKind = 'create' | 'update' | 'delete'

/** What `run` resolves to for a delete it didn't send: the row's create had failed, so there was nothing to delete. */
export const DROPPED = Symbol('dropped')

type RowState = {
  /** Settles once the latest write queued for the row has. */
  tail: Promise<unknown>
  /** The row's last create failed and nothing has saved since: it isn't on the server. */
  unsaved: boolean
}

export function rowQueue() {
  const rows = new Map<string, RowState>()

  /** Runs `save` once every earlier write to `id` has settled; resolves or rejects as `save` does. */
  function run<R>(id: string, save: () => Promise<R>, kind: WriteKind): Promise<R | typeof DROPPED> {
    const row = rows.get(id) ?? { tail: Promise.resolve(), unsaved: false }
    rows.set(id, row)
    const result = row.tail.then(async () => {
      if (kind === 'delete' && row.unsaved) {
        row.unsaved = false
        return DROPPED
      }
      try {
        const value = await save()
        row.unsaved = false
        return value
      } catch (err) {
        if (kind === 'create') row.unsaved = true
        throw err
      }
    })
    const tail = result.then(
      () => undefined,
      () => undefined,
    )
    row.tail = tail
    // Forget the row once nothing is queued, unless a later delete must still know its create failed.
    void tail.then(() => {
      if (row.tail === tail && !row.unsaved) rows.delete(id)
    })
    return result
  }

  return { run }
}

export type RowQueue = ReturnType<typeof rowQueue>
