// Shows the user's changes straight away instead of after the server echoes them back through the live query.
// Pure (no React or AWS imports) so it can be tested; useTasks and useSummaries keep a `Synced` in state.
import { DROPPED, rowQueue } from './writeOrder'

type Row = { id: string; updatedAt?: string }

/** A change the server hasn't reflected yet. */
type Change<T> = {
  /** Which local change this is, so a late reply to an earlier change can't settle a newer one. */
  seq: number
  /** The row as it should look, or null when it was deleted. */
  item: T | null
  /** The saved row's updatedAt, once the server has replied; the change is kept until the live list catches up. */
  savedAt?: string
}

export type Synced<T extends Row> = {
  /** The latest list from the live query. */
  server: T[]
  pending: Record<string, Change<T>>
}

let lastSeq = 0

/** A number for the next local change, made outside React's state updaters (which may run twice). */
export const nextSeq = () => ++lastSeq

export const synced = <T extends Row>(server: T[] = []): Synced<T> => ({ server, pending: {} })

/** True when the live list already shows the change (or something newer), so it can be dropped. */
function reflected<T extends Row>(server: T[], id: string, change: Change<T>): boolean {
  const row = server.find((r) => r.id === id)
  if (!change.item) return !row
  if (change.savedAt === undefined || !row) return false
  return (row.updatedAt ?? '') >= change.savedAt
}

function settle<T extends Row>(server: T[], pending: Record<string, Change<T>>): Synced<T> {
  const left = Object.fromEntries(Object.entries(pending).filter(([id, c]) => !reflected(server, id, c)))
  return { server, pending: left }
}

/** A new list from the live query. */
export const received = <T extends Row>(s: Synced<T>, server: T[]): Synced<T> => settle(server, s.pending)

/** Records local change `seq` (from `nextSeq`); null deletes the row. */
export const change = <T extends Row>(s: Synced<T>, id: string, item: T | null, seq: number): Synced<T> => ({
  server: s.server,
  pending: { ...s.pending, [id]: { seq, item } },
})

/** The server accepted change `seq`; `updatedAt` is from the row it returned. */
export function saved<T extends Row>(s: Synced<T>, id: string, seq: number, updatedAt: string | undefined): Synced<T> {
  const c = s.pending[id]
  if (!c || c.seq !== seq) return s
  // Without a timestamp there's nothing to wait for; the live list will carry the row.
  if (updatedAt === undefined && c.item) return settle(s.server, omit(s.pending, id))
  return settle(s.server, { ...s.pending, [id]: { ...c, savedAt: updatedAt } })
}

/** The server rejected change `seq`: show the server's version again. */
export function failed<T extends Row>(s: Synced<T>, id: string, seq: number): Synced<T> {
  const c = s.pending[id]
  return c && c.seq === seq ? { server: s.server, pending: omit(s.pending, id) } : s
}

/** The list to show: the server's rows with pending changes applied, new rows at the end. */
export function view<T extends Row>(s: Synced<T>): T[] {
  const ids = new Set(s.server.map((r) => r.id))
  const rows = s.server.flatMap((r) => {
    const c = s.pending[r.id]
    if (!c) return [r]
    return c.item ? [c.item] : []
  })
  const added = Object.entries(s.pending).flatMap(([id, c]) => (c.item && !ids.has(id) ? [c.item] : []))
  return [...rows, ...added]
}

function omit<V>(record: Record<string, V>, key: string): Record<string, V> {
  const rest = { ...record }
  delete rest[key]
  return rest
}

/** What an Amplify data call resolves to. */
export type SaveResult = { data?: { updatedAt?: string } | null; errors?: readonly { message: string }[] }

/** Applies a state change (React's setState updater form). */
export type Update<T extends Row> = (fn: (s: Synced<T>) => Synced<T>) => void

/**
 * `write(id, item, what, save)` shows `item` (null: gone) at once through `update`, runs `save`, and if it fails goes back
 * to the server's version and calls `onError(what, err)`. Resolves to whether it saved. Saves to one row go out in the
 * order they were made (`rowQueue`): a save waits for earlier saves to that row to settle, though the screen changes at
 * once. Pass `creates` when the write makes the row, so a delete queued behind a failed create is dropped quietly, and
 * `quiet` for tidying the user didn't ask for (a failure puts the row back with no message).
 */
export function optimisticWriter<T extends Row>(update: Update<T>, onError: (what: string, err: unknown) => void) {
  const queue = rowQueue()
  return async (
    id: string,
    item: T | null,
    what: string,
    save: () => Promise<SaveResult>,
    { creates = false, quiet = false }: { creates?: boolean; quiet?: boolean } = {},
  ): Promise<boolean> => {
    const seq = nextSeq()
    update((s) => change(s, id, item, seq))
    try {
      const result = await queue.run(
        id,
        async () => {
          const res = await save()
          if (res.errors?.length || (item && !res.data)) throw new Error(res.errors?.[0]?.message ?? 'Nothing was saved')
          return res
        },
        item === null ? 'delete' : creates ? 'create' : 'update',
      )
      // A dropped delete: the row never reached the server, so there's nothing to wait for.
      update((s) => saved(s, id, seq, result === DROPPED ? undefined : result.data?.updatedAt))
      return true
    } catch (err) {
      if (!quiet) onError(what, err)
      update((s) => failed(s, id, seq))
      return false
    }
  }
}
