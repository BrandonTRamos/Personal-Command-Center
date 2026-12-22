import { useCallback, useEffect, useState } from 'react'
import type { CachedPart } from './dataCache'
import { useResumeCount } from './resume'
import { splashLoaded } from './splash'
import type { SaveResult } from './optimistic'
import { useOptimisticList } from './useOptimistic'
import { useSavedCopy } from './useSavedCopy'

type Item = { id: string; updatedAt?: string }
type Query<Row> = {
  subscribe(observer: { next: (page: { items: Row[]; isSynced: boolean }) => void; error: (err: unknown) => void }): {
    unsubscribe(): void
  }
}
type Source<Row, T> = [
  part: CachedPart,
  label: string,
  query: (scope: string) => Query<Row>,
  convert: (rows: Row[]) => T[],
]
export type ListWrite<T extends Item> = ReturnType<typeof useOptimisticList<T>>['write']

export const mapRows =
  <Row, T>(read: (row: Row) => T) =>
  (rows: Row[]) =>
    rows.map(read)

function useSubscription<Row, T>(
  [part, label, query, convert]: Source<Row, T>,
  accept: ReturnType<typeof useSavedCopy<T>>['accept'],
  receive: (items: T[]) => void,
  setReady?: (ready: boolean) => void,
  scope?: string,
) {
  const resumed = useResumeCount()
  useEffect(() => {
    let closed = false
    const loaded = () => {
      if (part === 'brief' || part === 'events') splashLoaded(part)
    }
    const sub = query(scope ?? '').subscribe({
      next(page) {
        if (closed) return
        loaded()
        const list = accept(() => convert(page.items), page.isSynced, scope)
        if (!list) return
        receive(list)
        setReady?.(true)
      },
      error(err) {
        if (closed) return
        loaded()
        setReady?.(true)
        // A failed Fidelity query can include the account numbers in its rows.
        console.error(
          `${label} subscription failed`,
          part === 'fidelityLinks' ? (err instanceof Error ? err.message : String(err)) : err,
        )
      },
    })
    return () => {
      closed = true
      sub.unsubscribe()
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed restarts the subscription to recover list changes missed while disconnected
  }, [accept, convert, label, part, query, receive, resumed, scope, setReady])
}

export function liveList<Row, T extends Item>(...source: Source<Row, T>) {
  return function useLiveList(scope?: string) {
    const { saved, accept } = useSavedCopy<T>(source[0], scope)
    const { items, write, receive } = useOptimisticList(() => saved.list ?? [])
    const [ready, setReady] = useState(saved.list !== null)
    useSubscription(source, accept, receive, setReady, scope)
    return { items, ready, write }
  }
}

export function localList<T extends Item>(defaultSeed: () => T[]) {
  return function useLocalList(_scope?: string, seed?: () => T[]) {
    const [items, setItems] = useState<T[]>(seed ?? defaultSeed)
    const write: ListWrite<T> = useCallback((id, next) => {
      setItems((prev) =>
        next === null
          ? prev.filter((r) => r.id !== id)
          : prev.some((r) => r.id === id)
            ? prev.map((r) => (r.id === id ? next : r))
            : [...prev, next],
      )
      return Promise.resolve(true)
    }, [])
    return { items, ready: true, write }
  }
}

export function readList<Row, T>(...source: Source<Row, T>) {
  return function useReadList(restore?: (items: T[]) => T[]) {
    const { saved, accept } = useSavedCopy<T>(source[0])
    const [items, receive] = useState(() => (saved.list && restore ? restore(saved.list) : saved.list))
    useSubscription(source, accept, receive)
    return items
  }
}

export function listEdits<T extends Item, Fields>(model: {
  label: (item: T) => string
  newItem: (fields: Fields, id: string, now: string) => T
  edit: (item: T, fields: Fields, now: string) => T
  create: (item: T) => Promise<SaveResult>
  update: (item: T) => Promise<SaveResult>
  remove: (id: string) => Promise<SaveResult>
}) {
  return function useListEdits({ items, write }: Pick<ReturnType<typeof useOptimisticList<T>>, 'items' | 'write'>) {
    const add = useCallback(
      (fields: Fields) => {
        const item = model.newItem(fields, crypto.randomUUID(), new Date().toISOString())
        void write(item.id, item, `add “${model.label(item)}”`, () => model.create(item), { creates: true })
      },
      [write],
    )
    const update = useCallback(
      (id: string, fields: Fields) => {
        const item = items.find((r) => r.id === id)
        if (!item) return
        const shown = model.edit(item, fields, new Date().toISOString())
        void write(id, shown, `save “${model.label(shown)}”`, () => model.update(shown))
      },
      [items, write],
    )
    const remove = useCallback(
      (id: string) => {
        const item = items.find((r) => r.id === id)
        if (!item) return Promise.resolve(false)
        return write(id, null, `delete “${model.label(item)}”`, () => model.remove(id))
      },
      [items, write],
    )
    return { add, update, remove }
  }
}
