import { indexById } from './lists'
import { DROPPED, rowQueue } from './writeOrder'

type Row = { id: string; updatedAt?: string }
type Change<T> = { seq: number; item: T | null; savedAt?: string }
export type Synced<T extends Row> = { server: T[]; pending: Record<string, Change<T>> }

let lastSeq = 0
export const nextSeq = () => ++lastSeq
export const synced = <T extends Row>(server: T[] = []): Synced<T> => ({ server, pending: {} })

function omit<V>(record: Record<string, V>, key: string): Record<string, V> {
  const rest = { ...record }
  delete rest[key]
  return rest
}

function settle<T extends Row>(server: T[], pending: Record<string, Change<T>>): Synced<T> {
  const changes = Object.entries(pending)
  if (!changes.length) return { server, pending }
  const byId = changes.length > 1 ? indexById(server) : null
  const left = changes.filter(([id, c]) => {
    const row = byId ? byId.get(id) : server.find((r) => r.id === id)
    return !c.item ? !!row : !row || c.savedAt === undefined || (row.updatedAt ?? '') < c.savedAt
  })
  return { server, pending: Object.fromEntries(left) }
}

export const received = <T extends Row>(s: Synced<T>, server: T[]) => settle(server, s.pending)
export const change = <T extends Row>(s: Synced<T>, id: string, item: T | null, seq: number): Synced<T> => ({
  server: s.server,
  pending: { ...s.pending, [id]: { seq, item } },
})

export function saved<T extends Row>(s: Synced<T>, id: string, seq: number, updatedAt: string | undefined): Synced<T> {
  const c = s.pending[id]
  if (!c || c.seq !== seq) return s
  if (updatedAt === undefined && c.item) return settle(s.server, omit(s.pending, id))
  return settle(s.server, { ...s.pending, [id]: { ...c, savedAt: updatedAt } })
}

export function failed<T extends Row>(s: Synced<T>, id: string, seq: number): Synced<T> {
  const c = s.pending[id]
  return c && c.seq === seq ? { server: s.server, pending: omit(s.pending, id) } : s
}

export function view<T extends Row>(s: Synced<T>): T[] {
  if (!Object.keys(s.pending).length) return s.server
  const added = new Map(Object.entries(s.pending))
  const rows: T[] = []
  for (const row of s.server) {
    const item = Object.hasOwn(s.pending, row.id) ? s.pending[row.id].item : row
    if (item) rows.push(item)
    added.delete(row.id)
  }
  for (const { item } of added.values()) if (item) rows.push(item)
  return rows
}

export type SaveResult = { data?: { updatedAt?: string } | null; errors?: readonly { message: string }[] }
export type Update<T extends Row> = (fn: (s: Synced<T>) => Synced<T>) => void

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
          if (res.errors?.length || (item && !res.data))
            throw new Error(res.errors?.[0]?.message ?? 'Nothing was saved')
          return res
        },
        item === null ? 'delete' : creates ? 'create' : 'update',
      )
      update((s) => saved(s, id, seq, result === DROPPED ? undefined : result.data?.updatedAt))
      return true
    } catch (err) {
      if (!quiet) onError(what, err)
      update((s) => failed(s, id, seq))
      return false
    }
  }
}
